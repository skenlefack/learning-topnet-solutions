// ============================================================================
// Payment Provider Routes — Admin CRUD (mounted under /admin/providers)
// Secrets (config.secrets) are encrypted at rest and never sent back: reads
// return the secret names with empty values, and an empty value on update
// keeps the stored secret.
// ============================================================================
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  query, queryOne, validateBody, multiLangTextSchema, encryptProviderConfig,
  BearerSecurity,
} from '@topnet-academy/shared';

const ADMIN_ROLES = ['admin_country', 'admin_rec', 'admin_continental'] as const;

const PUBLIC_COLUMNS = `id, tenant_id, adapter_name, integration_type, display_name, description,
  logo_url, supported_currencies, is_active, sort_order, created_at, updated_at`;

// {} clears an optional text
const optionalText = z.union([z.object({}).strict(), multiLangTextSchema]).optional();

const providerFields = {
  integrationType: z.enum(['api', 'redirect', 'manual', 'wallet']),
  displayName: multiLangTextSchema,
  description: optionalText,
  logoUrl: z.string().url().max(500).nullable().optional(),
  config: z.record(z.unknown()).optional(),
  supportedCurrencies: z.array(z.string().regex(/^[A-Z]{3}$/)).min(1).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
};

const createProviderSchema = z.object({
  // Provider code within the tenant, also used in the webhook URL
  adapterName: z.string().regex(/^[a-z0-9_]{2,50}$/, 'Lowercase letters, digits and _ only'),
  ...providerFields,
});

const updateProviderSchema = z.object(providerFields).partial();

/** Built-in adapters only work with their own integration type */
const FIXED_TYPES: Record<string, string> = { manual_transfer: 'manual', wallet: 'wallet' };

function typeMismatch(adapterName: string, integrationType: string): boolean {
  const fixed = FIXED_TYPES[adapterName];
  return (!!fixed && fixed !== integrationType) || (integrationType === 'wallet' && adapterName !== 'wallet');
}

/** Replace secret values by '' so they never leave the server */
function maskConfig(config: Record<string, unknown> | null): Record<string, unknown> {
  const result = { ...(config || {}) };
  if (result.secrets && typeof result.secrets === 'object') {
    result.secrets = Object.fromEntries(Object.keys(result.secrets).map((k) => [k, '']));
  }
  return result;
}

/** Keep the stored (encrypted) value of every secret sent back empty */
function mergeSecrets(next: Record<string, unknown>, stored: Record<string, unknown> | null) {
  const secrets = next.secrets as Record<string, unknown> | undefined;
  if (!secrets || typeof secrets !== 'object') return next;
  const previous = (stored?.secrets || {}) as Record<string, unknown>;
  const merged: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(secrets)) {
    if (typeof v === 'string' && v === '') {
      if (typeof previous[k] === 'string') merged[k] = previous[k];
    } else {
      merged[k] = v;
    }
  }
  return { ...next, secrets: merged };
}

export async function providerRoutes(app: FastifyInstance) {
  const guard = [app.authenticate, app.requireRole(...ADMIN_ROLES)];

  // GET /admin/providers — list payment providers
  app.get('/', {
    schema: { summary: 'List payment providers', tags: ['Admin'], security: BearerSecurity },
    preHandler: guard,
  }, async (req: any, reply) => {
    const { clause, params } = req.tenantFilter();
    const rows = await query(
      `SELECT ${PUBLIC_COLUMNS} FROM academy_core.payment_providers
       WHERE ${clause} ORDER BY sort_order, created_at`,
      params,
    );
    return reply.send({ success: true, data: rows });
  });

  // GET /admin/providers/:id — one provider with its config (secrets masked)
  app.get('/:id', {
    schema: { summary: 'Get payment provider', tags: ['Admin'], security: BearerSecurity },
    preHandler: guard,
  }, async (req: any, reply: FastifyReply) => {
    const { clause, params } = req.tenantFilter(2);
    const row = await queryOne<any>(
      `SELECT ${PUBLIC_COLUMNS}, config FROM academy_core.payment_providers
       WHERE id = $1 AND ${clause}`,
      [req.params.id, ...params],
    );
    if (!row) return reply.code(404).send({ success: false, error: 'Provider not found' });
    return reply.send({ success: true, data: { ...row, config: maskConfig(row.config) } });
  });

  // POST /admin/providers — create payment provider
  app.post('/', {
    schema: { summary: 'Create payment provider', tags: ['Admin'], security: BearerSecurity },
    preHandler: guard,
  }, async (req: any, reply: FastifyReply) => {
    const data = validateBody(createProviderSchema, req.body);
    if (typeMismatch(data.adapterName, data.integrationType)) {
      return reply.code(400).send({ success: false, error: 'Integration type does not match this adapter' });
    }

    try {
      const provider = await queryOne<any>(`
        INSERT INTO academy_core.payment_providers
          (tenant_id, adapter_name, integration_type, display_name, description,
           logo_url, config, supported_currencies, is_active, sort_order)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        RETURNING ${PUBLIC_COLUMNS}`,
        [
          req.user.tenantId, data.adapterName, data.integrationType,
          JSON.stringify(data.displayName), JSON.stringify(data.description ?? {}),
          data.logoUrl ?? null, JSON.stringify(encryptProviderConfig(data.config ?? {})),
          data.supportedCurrencies ?? ['XAF'], data.isActive ?? true, data.sortOrder ?? 0,
        ],
      );
      return reply.code(201).send({ success: true, data: provider });
    } catch (err: any) {
      if (err.code === '23505') {
        return reply.code(409).send({ success: false, code: 'PROVIDER_EXISTS', error: 'A provider with this code already exists' });
      }
      throw err;
    }
  });

  // PUT /admin/providers/:id — update payment provider
  app.put('/:id', {
    schema: { summary: 'Update payment provider', tags: ['Admin'], security: BearerSecurity },
    preHandler: guard,
  }, async (req: any, reply: FastifyReply) => {
    const data = validateBody(updateProviderSchema, req.body);
    const { clause, params: scope } = req.tenantFilter(2);
    const current = await queryOne<any>(
      `SELECT adapter_name, integration_type, config FROM academy_core.payment_providers
       WHERE id = $1 AND ${clause}`,
      [req.params.id, ...scope],
    );
    if (!current) return reply.code(404).send({ success: false, error: 'Provider not found' });
    if (data.integrationType && typeMismatch(current.adapter_name, data.integrationType)) {
      return reply.code(400).send({ success: false, error: 'Integration type does not match this adapter' });
    }

    const sets: string[] = [];
    const params: any[] = [];
    const set = (col: string, value: unknown) => {
      params.push(value);
      sets.push(`${col} = $${params.length}`);
    };

    if (data.integrationType !== undefined) set('integration_type', data.integrationType);
    if (data.displayName !== undefined) set('display_name', JSON.stringify(data.displayName));
    if (data.description !== undefined) set('description', JSON.stringify(data.description));
    if (data.logoUrl !== undefined) set('logo_url', data.logoUrl);
    if (data.supportedCurrencies !== undefined) set('supported_currencies', data.supportedCurrencies);
    if (data.isActive !== undefined) set('is_active', data.isActive);
    if (data.sortOrder !== undefined) set('sort_order', data.sortOrder);
    if (data.config !== undefined) {
      set('config', JSON.stringify(encryptProviderConfig(mergeSecrets(data.config, current.config))));
    }

    if (sets.length === 0) {
      return reply.code(400).send({ success: false, error: 'No fields to update' });
    }

    params.push(req.params.id);
    const provider = await queryOne<any>(
      `UPDATE academy_core.payment_providers
       SET ${sets.join(', ')}, updated_at = NOW()
       WHERE id = $${params.length}
       RETURNING ${PUBLIC_COLUMNS}`,
      params,
    );
    return reply.send({ success: true, data: provider });
  });

  // DELETE /admin/providers/:id — deactivate (payments and orders keep referencing it)
  app.delete('/:id', {
    schema: { summary: 'Deactivate payment provider', tags: ['Admin'], security: BearerSecurity },
    preHandler: guard,
  }, async (req: any, reply: FastifyReply) => {
    const { clause, params } = req.tenantFilter(2);
    const row = await queryOne<any>(
      `UPDATE academy_core.payment_providers SET is_active = false, updated_at = NOW()
       WHERE id = $1 AND ${clause} RETURNING id`,
      [req.params.id, ...params],
    );
    if (!row) return reply.code(404).send({ success: false, error: 'Provider not found' });
    return reply.status(204).send();
  });
}

// ============================================================================
// NOKASH Adapter — Mobile money (MTN MoMo, Orange Money) and card (I_CARD)
// payins through the NOKASH API v407 (Integration Guide v6, Card Payment v2).
//
// One provider row per payment method, all handled here (registry: every
// adapter_name starting with "nokash"). Config (payment_providers.config):
//   {
//     "paymentMethod": "MTN_MOMO" | "ORANGE_MONEY" | "I_CARD",
//     "country": "CM",                        // optional, CM by default
//     "baseUrl": "https://api.nokash.app/lapas-on-trans",   // optional
//     "secrets": { "iSpaceKey": "…", "appSpaceKey": "…",
//                  "integrationKey": "…" }    // X-NK-Integration, integration mode only
//   }
//
// - Mobile money: the payer confirms a prompt on the phone; NOKASH then posts
//   the final status to the webhook. Card: the payer is redirected to the
//   NOKASH payment page (data.payment_url).
// - NOKASH wants a new order_id for each attempt: we send <order ref>-<suffix>
//   and keep the NOKASH transaction id as providerRef.
// - Callbacks are signed with HMAC-SHA256(i_space_key) over
//   id:amount:orderId:status:phone (mobile money) or …:user_name (card).
// - Check Status 611 is the server-to-server verification.
// ============================================================================
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { decryptProviderConfig } from '@topnet-academy/shared';
import type {
  PaymentAdapter,
  InitPaymentParams,
  PaymentInitResult,
  VerifyPaymentParams,
  PaymentVerifyResult,
  ParseWebhookParams,
  WebhookParseResult,
} from './types';

const DEFAULT_BASE_URL = 'https://api.nokash.app/lapas-on-trans';
const TIMEOUT_MS = 30_000;
const MIN_AMOUNT = 200;

export type NokashMethod = 'MTN_MOMO' | 'ORANGE_MONEY' | 'I_CARD';

interface NokashConfig {
  paymentMethod: NokashMethod;
  country: string;
  baseUrl: string;
  iSpaceKey: string;
  appSpaceKey: string;
  integrationKey?: string;
}

// ---------------------------------------------------------------------------
// Helpers (exported for tests)
// ---------------------------------------------------------------------------

/** Payment method from config, or guessed from the provider code (nokash_mtn, nokash_orange, nokash_card) */
export function resolveMethod(adapterName: string, configured?: unknown): NokashMethod {
  if (configured === 'MTN_MOMO' || configured === 'ORANGE_MONEY' || configured === 'I_CARD') return configured;
  if (/orange/.test(adapterName)) return 'ORANGE_MONEY';
  if (/card|carte|visa/.test(adapterName)) return 'I_CARD';
  return 'MTN_MOMO';
}

/** Country code + national number, digits only: "+237 6 70 00 00 00" → "237670000000" */
export function normalizePhone(raw: string, country = 'CM'): string {
  let digits = (raw || '').replace(/\D/g, '').replace(/^00/, '');
  if (country === 'CM' && /^6\d{8}$/.test(digits)) digits = `237${digits}`;
  return digits;
}

/**
 * Operator of a Cameroonian mobile number, when the prefix tells it for sure:
 * MTN 67x, 650-654, 680-683; Orange 69x, 655-659, 686-689.
 */
export function cameroonOperator(phone: string): 'MTN_MOMO' | 'ORANGE_MONEY' | null {
  const m = /^2376(\d)(\d)/.exec(phone);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (a === 7) return 'MTN_MOMO';
  if (a === 9) return 'ORANGE_MONEY';
  if (a === 5) return b <= 4 ? 'MTN_MOMO' : 'ORANGE_MONEY';
  if (a === 8 && b <= 3) return 'MTN_MOMO';
  if (a === 8 && b >= 6) return 'ORANGE_MONEY';
  return null;
}

/** Card payer name: letters, digits and spaces only */
export function cardHolderName(name: string): string {
  const clean = (name || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .slice(0, 100);
  return clean || 'Client';
}

/** NOKASH order_id for one attempt: unique, and still carries our order ref */
export function attemptOrderId(orderRef: string): string {
  return `${orderRef}-${randomBytes(3).toString('hex')}`;
}

/** Our order ref back from a NOKASH orderId (strips the attempt suffix) */
export function orderRefFromAttempt(orderId: string): string {
  return orderId.replace(/-[0-9a-f]{6}$/, '');
}

function hmacHex(secret: string, value: string): string {
  return createHmac('sha256', secret).update(value, 'utf8').digest('hex');
}

/** hmac-signature header of a payin: order_id:amount:user_phone:app_space_key */
export function signPayin(
  iSpaceKey: string,
  p: { orderId: string; amount: string; phone: string; appSpaceKey: string },
  now = Date.now(),
): string {
  const s = hmacHex(iSpaceKey, `${p.orderId}:${p.amount}:${p.phone}:${p.appSpaceKey}`);
  return `t=${Math.floor(now / 1000)},s=${s}`;
}

/** Checks the hmac-signature header of a callback (values exactly as received, missing → "null") */
export function isValidCallback(
  body: Record<string, unknown>,
  header: string | undefined,
  iSpaceKey: string,
  method: NokashMethod,
): boolean {
  if (!header || !iSpaceKey) return false;
  const parts = Object.fromEntries(
    header.split(',').map((x) => x.trim().split('=')).filter((x) => x.length === 2),
  );
  const v = (x: unknown) => (x === null || x === undefined ? 'null' : String(x));
  const last = method === 'I_CARD' ? body.user_name : body.phone;
  const signed = [body.id, body.amount, body.orderId, body.status, last].map(v).join(':');
  const expected = Buffer.from(hmacHex(iSpaceKey, signed));
  const received = Buffer.from(String(parts.s || ''));
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/** NOKASH transaction status → our status */
export function mapStatus(status: unknown): PaymentVerifyResult['status'] {
  switch (status) {
    case 'SUCCESS': return 'completed';
    case 'FAILED':
    case 'CANCELED': return 'failed';
    case 'TIMEOUT': return 'expired';
    default: return 'pending';
  }
}

// ---------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------

export class NokashAdapter implements PaymentAdapter {
  readonly adapterName = 'nokash';
  readonly integrationType = 'api' as const;

  private config(adapterName: string, raw: Record<string, unknown>): NokashConfig {
    const cfg = decryptProviderConfig(raw) as Record<string, any>;
    const secrets = (cfg.secrets || {}) as Record<string, string>;
    if (!secrets.iSpaceKey || !secrets.appSpaceKey) {
      throw new Error('NOKASH is not configured (iSpaceKey / appSpaceKey missing)');
    }
    return {
      paymentMethod: resolveMethod(adapterName, cfg.paymentMethod),
      country: typeof cfg.country === 'string' ? cfg.country : 'CM',
      baseUrl: (typeof cfg.baseUrl === 'string' ? cfg.baseUrl : DEFAULT_BASE_URL).replace(/\/+$/, ''),
      iSpaceKey: secrets.iSpaceKey,
      appSpaceKey: secrets.appSpaceKey,
      integrationKey: secrets.integrationKey || undefined,
    };
  }

  private headers(cfg: NokashConfig, extra: Record<string, string> = {}): Record<string, string> {
    return cfg.integrationKey ? { 'X-NK-Integration': cfg.integrationKey, ...extra } : extra;
  }

  private async call(url: string, init: RequestInit): Promise<{ httpStatus: number; body: any }> {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = await res.text();
    let body: any = null;
    try { body = JSON.parse(text); } catch { body = { message: text }; }
    return { httpStatus: res.status, body };
  }

  async initPayment(params: InitPaymentParams): Promise<PaymentInitResult> {
    const cfg = this.config(params.provider.adapterName, params.provider.config);
    const { order, payer } = params;

    if (order.currency !== 'XAF') throw new Error('NOKASH only accepts payments in XAF');
    const amount = String(Math.round(order.amount));
    if (Number(amount) < MIN_AMOUNT) throw new Error(`The minimum amount is ${MIN_AMOUNT} XAF`);

    const isCard = cfg.paymentMethod === 'I_CARD';
    const orderId = attemptOrderId(order.ref);
    const phone = normalizePhone(payer.phone, cfg.country);
    const userData: Record<string, string> = {};

    if (isCard) {
      if (!payer.email) throw new Error('An e-mail address is required for card payment');
      userData.user_name = cardHolderName(payer.name);
      userData.user_email = payer.email;
      if (phone) userData.user_phone = phone;
    } else {
      if (!/^\d{11,15}$/.test(phone)) {
        throw new Error('Enter the mobile money number that will pay, e.g. 6XXXXXXXX');
      }
      const operator = cfg.country === 'CM' ? cameroonOperator(phone) : null;
      if (operator && operator !== cfg.paymentMethod) {
        throw new Error(operator === 'MTN_MOMO'
          ? 'This is an MTN number: choose MTN Mobile Money'
          : 'This is an Orange number: choose Orange Money');
      }
      userData.user_phone = phone;
    }

    const body = {
      i_space_key: cfg.iSpaceKey,
      app_space_key: cfg.appSpaceKey,
      payment_type: isCard ? `${cfg.country}_I_CARD` : `${cfg.country}_MOBILEMONEY`,
      country: cfg.country,
      payment_method: cfg.paymentMethod,
      order_id: orderId,
      amount,
      callback_url: params.webhookUrl,
      user_data: userData,
    };

    const headers = this.headers(cfg, { 'Content-Type': 'application/json' });
    if (userData.user_phone) {
      headers['hmac-signature'] = signPayin(cfg.iSpaceKey, {
        orderId, amount, phone: userData.user_phone, appSpaceKey: cfg.appSpaceKey,
      });
    }

    const { httpStatus, body: res } = await this.call(`${cfg.baseUrl}/trans/api-payin-request/407`, {
      method: 'POST', headers, body: JSON.stringify(body),
    });

    if (res?.status !== 'REQUEST_OK' || !res.data?.id) {
      const reason = res?.message || `HTTP ${httpStatus}`;
      throw new Error(`NOKASH refused the payment: ${reason}`);
    }

    const data = res.data;
    return {
      providerRef: String(data.id),
      redirectUrl: isCard ? data.payment_url : undefined,
      instructions: isCard ? undefined : 'Confirm the payment on your phone with your PIN code.',
      status: mapStatus(data.status) === 'completed' ? 'completed' : 'pending',
      rawResponse: { status: res.status, message: res.message, data: { ...data, orderId } },
    };
  }

  async verifyPayment(params: VerifyPaymentParams): Promise<PaymentVerifyResult> {
    const cfg = this.config(params.provider.adapterName, params.provider.config);
    const qs = new URLSearchParams({ i_space_key: cfg.iSpaceKey, transaction_id: params.providerRef });

    const { httpStatus, body: res } = await this.call(`${cfg.baseUrl}/trans/611/status-request?${qs}`, {
      method: 'POST', headers: this.headers(cfg),
    });

    if (res?.status !== 'REQUEST_OK' || !res.data) {
      // 403 = unknown transaction or not ours; anything else may be transient
      return { status: 'pending', providerRef: params.providerRef, rawResponse: { httpStatus, ...res } };
    }

    const data = res.data;
    let status = mapStatus(data.status);

    // The transaction must be the one of this order, for the expected amount
    const belongs = orderRefFromAttempt(String(data.orderId || '')) === params.orderRef;
    const amount = Number(data.amount);
    if (status === 'completed' && (!belongs || amount !== Math.round(params.expectedAmount))) {
      console.warn(`[NOKASH] ${params.providerRef} does not match order ${params.orderRef} (${data.orderId}, ${data.amount})`);
      status = 'failed';
    }

    return {
      status,
      amount: Number.isFinite(amount) ? amount : undefined,
      currency: 'XAF',
      providerRef: String(data.id || params.providerRef),
      reason: data.statusReason ? String(data.statusReason) : undefined,
      rawResponse: res,
    };
  }

  async parseWebhook(params: ParseWebhookParams): Promise<WebhookParseResult> {
    let cfg: NokashConfig;
    let body: Record<string, unknown>;
    try {
      cfg = this.config(params.provider.adapterName, params.provider.config);
      body = JSON.parse(params.rawBody);
    } catch {
      return { isValid: false, status: 'pending' };
    }

    if (!isValidCallback(body, params.headers['hmac-signature'], cfg.iSpaceKey, cfg.paymentMethod)) {
      console.warn('[NOKASH] Callback signature mismatch');
      return { isValid: false, status: 'pending' };
    }

    const status = mapStatus(body.status);
    return {
      isValid: true,
      orderRef: body.orderId ? orderRefFromAttempt(String(body.orderId)) : undefined,
      providerRef: body.id ? String(body.id) : undefined,
      status: status === 'completed' ? 'completed' : status === 'pending' ? 'pending' : 'failed',
      amount: body.amount !== undefined ? Number(body.amount) : undefined,
      reason: body.statusReason ? String(body.statusReason) : undefined,
      rawEvent: body,
    };
  }
}

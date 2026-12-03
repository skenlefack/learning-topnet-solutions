// ============================================================================
// Topnet Solutions Academy — Unit Tests: NOKASH payment adapter
// fetch is faked; signatures follow the NOKASH Integration Guide v6 (§5, §8)
// and the Card Payment guide v2 (§IV).
// ============================================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHmac } from 'crypto';

vi.mock('@fastify/rate-limit', () => ({ default: vi.fn() }));

import {
  NokashAdapter, normalizePhone, cameroonOperator, cardHolderName, resolveMethod,
  attemptOrderId, orderRefFromAttempt, signPayin, isValidCallback, mapStatus,
} from '../../../packages/academy-commerce/src/adapters/nokash.adapter';
import { getAdapter } from '../../../packages/academy-commerce/src/adapters/registry';

const I_KEY = 'test-i-space-key';
const APP_KEY = 'test-app-space-key';
const hmac = (s: string) => createHmac('sha256', I_KEY).update(s).digest('hex');

function provider(adapterName: string, extra: Record<string, unknown> = {}) {
  return {
    id: 'prov-1',
    adapterName,
    config: { secrets: { iSpaceKey: I_KEY, appSpaceKey: APP_KEY, integrationKey: 'nk-int' }, ...extra },
  };
}

function initParams(adapterName: string, payer: Partial<{ name: string; email: string; phone: string }> = {}) {
  return {
    order: { ref: 'TN261203-AB12C', amount: 500, currency: 'XAF', offerId: 'o1', offerName: 'Offer' },
    provider: provider(adapterName),
    payer: { name: 'Amina Ndiaye', email: 'amina@example.com', phone: '670000000', ...payer },
    callbackUrl: 'https://learning.example/orders/TN261203-AB12C?payment=return',
    webhookUrl: 'https://learning.example/api/commerce/webhooks/nokash_mtn/t1',
  };
}

const fetchMock = vi.fn();
function respond(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce({ status, text: async () => JSON.stringify(body) });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

describe('NOKASH helpers', () => {
  it('normalizes Cameroonian numbers to 237XXXXXXXXX', () => {
    expect(normalizePhone('+237 6 70 00 00 00')).toBe('237670000000');
    expect(normalizePhone('00237690000000')).toBe('237690000000');
    expect(normalizePhone('690-00-00-00')).toBe('237690000000');
  });

  it('recognises the operator from the prefix', () => {
    expect(cameroonOperator('237670000000')).toBe('MTN_MOMO');
    expect(cameroonOperator('237652000000')).toBe('MTN_MOMO');
    expect(cameroonOperator('237681000000')).toBe('MTN_MOMO');
    expect(cameroonOperator('237690000000')).toBe('ORANGE_MONEY');
    expect(cameroonOperator('237657000000')).toBe('ORANGE_MONEY');
    expect(cameroonOperator('237687000000')).toBe('ORANGE_MONEY');
    expect(cameroonOperator('237684000000')).toBeNull();
  });

  it('keeps letters, digits and spaces in the card holder name', () => {
    expect(cardHolderName("Hélène N'Diaye-Kamga")).toBe('Helene N Diaye Kamga');
    expect(cardHolderName('  ')).toBe('Client');
  });

  it('resolves the payment method from config or provider code', () => {
    expect(resolveMethod('nokash_mtn')).toBe('MTN_MOMO');
    expect(resolveMethod('nokash_orange')).toBe('ORANGE_MONEY');
    expect(resolveMethod('nokash_card')).toBe('I_CARD');
    expect(resolveMethod('nokash_x', 'ORANGE_MONEY')).toBe('ORANGE_MONEY');
  });

  it('builds a unique order_id per attempt that maps back to the order', () => {
    const a = attemptOrderId('TN261203-AB12C');
    const b = attemptOrderId('TN261203-AB12C');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^TN261203-AB12C-[0-9a-f]{6}$/);
    expect(orderRefFromAttempt(a)).toBe('TN261203-AB12C');
  });

  it('signs a payin as order_id:amount:user_phone:app_space_key', () => {
    const header = signPayin(I_KEY, { orderId: 'CMD-1', amount: '500', phone: '237670000000', appSpaceKey: APP_KEY }, 1763634000000);
    expect(header).toBe(`t=1763634000,s=${hmac(`CMD-1:500:237670000000:${APP_KEY}`)}`);
  });

  it('maps NOKASH statuses', () => {
    expect(mapStatus('SUCCESS')).toBe('completed');
    expect(mapStatus('FAILED')).toBe('failed');
    expect(mapStatus('CANCELED')).toBe('failed');
    expect(mapStatus('TIMEOUT')).toBe('expired');
    expect(mapStatus('PENDING')).toBe('pending');
  });
});

// ---------------------------------------------------------------------------
// Callback signature
// ---------------------------------------------------------------------------

describe('NOKASH callback signature', () => {
  const body = {
    id: '9fd1bfefb5e34c7eab5d0fa61edf7b1f2030', orderId: 'CMD-2026-000123', amount: '500',
    status: 'SUCCESS', statusReason: null, initiatedAt: '2026-11-20T10:15:02', phone: '237670000000',
  };
  const good = `t=1763634062,s=${hmac('9fd1bfefb5e34c7eab5d0fa61edf7b1f2030:500:CMD-2026-000123:SUCCESS:237670000000')}`;

  it('accepts a mobile money callback signed with the i_space_key', () => {
    expect(isValidCallback(body, good, I_KEY, 'MTN_MOMO')).toBe(true);
  });

  it('rejects a tampered body, a wrong key or a missing header', () => {
    expect(isValidCallback({ ...body, amount: '5000' }, good, I_KEY, 'MTN_MOMO')).toBe(false);
    expect(isValidCallback(body, good, 'other-key', 'MTN_MOMO')).toBe(false);
    expect(isValidCallback(body, undefined, I_KEY, 'MTN_MOMO')).toBe(false);
    expect(isValidCallback(body, 't=1', I_KEY, 'MTN_MOMO')).toBe(false);
  });

  it('signs card callbacks with user_name and a numeric amount as received', () => {
    const card = { id: 'c1', orderId: 'O-1', status: 'SUCCESS', amount: 5000, user_name: 'Jean Kamga' };
    const header = `t=1,s=${hmac('c1:5000:O-1:SUCCESS:Jean Kamga')}`;
    expect(isValidCallback(card, header, I_KEY, 'I_CARD')).toBe(true);
    expect(isValidCallback(card, header, I_KEY, 'MTN_MOMO')).toBe(false);
  });

  it('writes missing values as null', () => {
    const b = { id: 'x', amount: '500', orderId: 'O', status: 'FAILED' };
    expect(isValidCallback(b, `t=1,s=${hmac('x:500:O:FAILED:null')}`, I_KEY, 'ORANGE_MONEY')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------

describe('NokashAdapter', () => {
  const adapter = new NokashAdapter();

  it('is used for every provider code starting with nokash', () => {
    expect(getAdapter('nokash_mtn', 'api')).toBeInstanceOf(NokashAdapter);
    expect(getAdapter('nokash_card', 'redirect')).toBeInstanceOf(NokashAdapter);
    expect(getAdapter('nokash', 'api')).toBeInstanceOf(NokashAdapter);
    expect(getAdapter('nokash_cash', 'manual')).not.toBeInstanceOf(NokashAdapter);
  });

  it('sends a signed mobile money payin and keeps the NOKASH id', async () => {
    respond({ status: 'REQUEST_OK', message: 'ok', data: { id: 'nk-1', status: 'PENDING', amount: '500' } });

    const result = await adapter.initPayment(initParams('nokash_mtn'));

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.nokash.app/lapas-on-trans/trans/api-payin-request/407');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      i_space_key: I_KEY, app_space_key: APP_KEY, payment_type: 'CM_MOBILEMONEY', country: 'CM',
      payment_method: 'MTN_MOMO', amount: '500',
      callback_url: 'https://learning.example/api/commerce/webhooks/nokash_mtn/t1',
      user_data: { user_phone: '237670000000' },
    });
    expect(body.order_id).toMatch(/^TN261203-AB12C-[0-9a-f]{6}$/);
    expect(init.headers['X-NK-Integration']).toBe('nk-int');
    expect(init.headers['hmac-signature']).toMatch(
      new RegExp(`^t=\\d+,s=${hmac(`${body.order_id}:500:237670000000:${APP_KEY}`)}$`),
    );
    expect(result).toMatchObject({ providerRef: 'nk-1', status: 'pending' });
    expect(result.redirectUrl).toBeUndefined();
    expect(result.instructions).toBeTruthy();
  });

  it('refuses a number of the other operator before calling NOKASH', async () => {
    await expect(adapter.initPayment(initParams('nokash_mtn', { phone: '690000000' })))
      .rejects.toThrow(/Orange/);
    await expect(adapter.initPayment(initParams('nokash_orange', { phone: '670000000' })))
      .rejects.toThrow(/MTN/);
    await expect(adapter.initPayment(initParams('nokash_mtn', { phone: '' })))
      .rejects.toThrow(/number/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('starts a card payment and returns the NOKASH payment page', async () => {
    respond({ status: 'REQUEST_OK', data: { id: 'nk-2', status: 'PENDING', payment_url: 'https://checkout.nokash.co/pay?x' } });

    const result = await adapter.initPayment(initParams('nokash_card', { name: 'Hélène Kamga', phone: '' }));

    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      payment_method: 'I_CARD', payment_type: 'CM_I_CARD',
      user_data: { user_name: 'Helene Kamga', user_email: 'amina@example.com' },
    });
    expect(init.headers['hmac-signature']).toBeUndefined();
    expect(result).toMatchObject({ providerRef: 'nk-2', redirectUrl: 'https://checkout.nokash.co/pay?x' });
  });

  it('rejects other currencies, small amounts and NOKASH refusals', async () => {
    const xof = initParams('nokash_mtn');
    xof.order.currency = 'XOF';
    await expect(adapter.initPayment(xof)).rejects.toThrow(/XAF/);

    const small = initParams('nokash_mtn');
    small.order.amount = 100;
    await expect(adapter.initPayment(small)).rejects.toThrow(/200/);

    respond({ status: 'REQUEST_BAD_INFOS', message: 'Integration mode: amount limited to 1000 per transaction', data: null }, 400);
    await expect(adapter.initPayment(initParams('nokash_mtn'))).rejects.toThrow(/limited to 1000/);
  });

  it('fails clearly when the keys are not configured', async () => {
    const params = initParams('nokash_mtn');
    params.provider.config = {};
    await expect(adapter.initPayment(params)).rejects.toThrow(/not configured/);
  });

  describe('verifyPayment (Check Status 611)', () => {
    const verifyParams = {
      providerRef: 'nk-1', orderRef: 'TN261203-AB12C', expectedAmount: 500, expectedCurrency: 'XAF',
      provider: provider('nokash_mtn'),
    };

    it('reads the status with the i_space_key and transaction id', async () => {
      respond({ status: 'REQUEST_OK', data: { id: 'nk-1', orderId: 'TN261203-AB12C-0a1b2c', amount: '500', status: 'SUCCESS' } });

      const result = await adapter.verifyPayment(verifyParams);

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api.nokash.app/lapas-on-trans/trans/611/status-request?i_space_key=test-i-space-key&transaction_id=nk-1');
      expect(init.method).toBe('POST');
      expect(result).toMatchObject({ status: 'completed', amount: 500 });
    });

    it('never completes a transaction of another order or amount', async () => {
      respond({ status: 'REQUEST_OK', data: { id: 'nk-1', orderId: 'TN000000-ZZZZZ-0a1b2c', amount: '500', status: 'SUCCESS' } });
      expect((await adapter.verifyPayment(verifyParams)).status).toBe('failed');

      respond({ status: 'REQUEST_OK', data: { id: 'nk-1', orderId: 'TN261203-AB12C-0a1b2c', amount: '200', status: 'SUCCESS' } });
      expect((await adapter.verifyPayment(verifyParams)).status).toBe('failed');
    });

    it('stays pending when NOKASH refuses or is unsure', async () => {
      respond({ message: 'Unauthorized' }, 403);
      expect((await adapter.verifyPayment(verifyParams)).status).toBe('pending');
    });

    it('reports canceled and timed out payments', async () => {
      respond({ status: 'REQUEST_OK', data: { id: 'nk-1', orderId: 'TN261203-AB12C-0a1b2c', amount: '500', status: 'CANCELED' } });
      expect((await adapter.verifyPayment(verifyParams)).status).toBe('failed');
      respond({ status: 'REQUEST_OK', data: { id: 'nk-1', orderId: 'TN261203-AB12C-0a1b2c', amount: '500', status: 'TIMEOUT' } });
      expect((await adapter.verifyPayment(verifyParams)).status).toBe('expired');
    });
  });

  describe('parseWebhook', () => {
    const body = { id: 'nk-1', orderId: 'TN261203-AB12C-0a1b2c', amount: '500', status: 'SUCCESS', statusReason: null, phone: '237670000000' };
    const header = `t=1,s=${hmac('nk-1:500:TN261203-AB12C-0a1b2c:SUCCESS:237670000000')}`;

    it('returns the order ref and NOKASH id of a valid callback', async () => {
      const parsed = await adapter.parseWebhook({
        headers: { 'hmac-signature': header }, rawBody: JSON.stringify(body), provider: provider('nokash_mtn'),
      });
      expect(parsed).toMatchObject({ isValid: true, orderRef: 'TN261203-AB12C', providerRef: 'nk-1', status: 'completed', amount: 500 });
    });

    it('rejects an altered callback', async () => {
      const parsed = await adapter.parseWebhook({
        headers: { 'hmac-signature': header }, rawBody: JSON.stringify({ ...body, amount: '50000' }), provider: provider('nokash_mtn'),
      });
      expect(parsed.isValid).toBe(false);
    });

    it('maps final failures to failed', async () => {
      const failed = { ...body, status: 'FAILED', statusReason: 'TIMEOUT' };
      const h = `t=1,s=${hmac('nk-1:500:TN261203-AB12C-0a1b2c:FAILED:237670000000')}`;
      const parsed = await adapter.parseWebhook({
        headers: { 'hmac-signature': h }, rawBody: JSON.stringify(failed), provider: provider('nokash_mtn'),
      });
      expect(parsed).toMatchObject({ isValid: true, status: 'failed', reason: 'TIMEOUT' });
    });
  });
});

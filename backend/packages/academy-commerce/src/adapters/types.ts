// ============================================================================
// Payment Adapter Interfaces — Generic merchant integration layer
// ============================================================================

export interface InitPaymentParams {
  order: {
    ref: string;
    amount: number;
    currency: string;
    offerId: string;
    offerName: string;
  };
  provider: {
    id: string;
    adapterName: string;
    config: Record<string, unknown>;
  };
  payer: {
    name: string;
    email: string;
    phone: string;
  };
  callbackUrl: string;
  webhookUrl: string;
}

export interface PaymentInitResult {
  providerRef: string;
  redirectUrl?: string;
  instructions?: string;
  status: 'initiated' | 'pending' | 'completed';
  rawResponse?: unknown;
}

export interface VerifyPaymentParams {
  providerRef: string;
  orderRef: string;
  expectedAmount: number;
  expectedCurrency: string;
  provider: {
    id: string;
    adapterName: string;
    config: Record<string, unknown>;
  };
}

export interface PaymentVerifyResult {
  status: 'completed' | 'pending' | 'failed' | 'expired';
  amount?: number;
  currency?: string;
  providerRef: string;
  /** Provider's reason for a final status (e.g. NOKASH statusReason: TIMEOUT) */
  reason?: string;
  rawResponse?: unknown;
}

export interface ParseWebhookParams {
  headers: Record<string, string>;
  rawBody: string;
  provider: {
    id: string;
    adapterName: string;
    config: Record<string, unknown>;
  };
}

export interface WebhookParseResult {
  isValid: boolean;
  orderRef?: string;
  providerRef?: string;
  status: 'completed' | 'failed' | 'pending';
  amount?: number;
  /** Provider's reason for a final status (e.g. NOKASH statusReason: TIMEOUT) */
  reason?: string;
  rawEvent?: unknown;
}

export interface RefundPaymentParams {
  providerRef: string;
  orderRef: string;
  amount: number;
  currency: string;
  reason: string;
  provider: {
    id: string;
    adapterName: string;
    config: Record<string, unknown>;
  };
}

export interface RefundResult {
  /** completed: money returned; pending: provider accepted, settles later; manual: admin must refund outside the platform */
  status: 'completed' | 'pending' | 'failed' | 'manual';
  refundRef?: string;
  rawResponse?: unknown;
}

export interface PaymentAdapter {
  readonly adapterName: string;
  readonly integrationType: 'api' | 'redirect' | 'manual' | 'wallet';

  initPayment(params: InitPaymentParams): Promise<PaymentInitResult>;
  verifyPayment(params: VerifyPaymentParams): Promise<PaymentVerifyResult>;
  parseWebhook(params: ParseWebhookParams): Promise<WebhookParseResult>;
  /** Optional: adapters without it are refunded manually by an admin */
  refundPayment?(params: RefundPaymentParams): Promise<RefundResult>;
}

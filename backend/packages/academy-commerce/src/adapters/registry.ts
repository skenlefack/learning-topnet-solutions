// ============================================================================
// Payment Adapter Registry — Factory for adapter instances
// ============================================================================
import type { PaymentAdapter } from './types';
import { ManualTransferAdapter } from './manual-transfer.adapter';
import { WalletAdapter } from './wallet.adapter';
import { GenericApiAdapter } from './generic-api.adapter';

const adapters: Record<string, () => PaymentAdapter> = {
  manual_transfer: () => new ManualTransferAdapter(),
  wallet: () => new WalletAdapter(),
  generic_api: () => new GenericApiAdapter(),
};

/**
 * Get an adapter instance for a provider.
 * adapter_name is the provider's code within the tenant (unique), so several
 * providers can share an integration: an unknown name falls back on the
 * integration type — 'manual' providers (MoMo, Orange Money, bank wire...) use
 * the manual transfer adapter, every other unknown name (stripe, notchpay,
 * flutterwave...) the generic configurable API adapter, whose details live in
 * the provider's config JSONB.
 */
export function getAdapter(adapterName: string, integrationType?: string): PaymentAdapter {
  const factory = adapters[adapterName];
  if (factory) return factory();
  if (integrationType === 'manual') return new ManualTransferAdapter();
  return new GenericApiAdapter();
}

/** Register a custom adapter (for extensions) */
export function registerAdapter(name: string, factory: () => PaymentAdapter): void {
  adapters[name] = factory;
}

/** List all registered adapter names */
export function listAdapters(): string[] {
  return Object.keys(adapters);
}

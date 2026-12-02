import { Clock, CheckCircle, XCircle, AlertCircle, RotateCcw } from 'lucide-react';

export const ORDER_STATUS: Record<string, { color: string; icon: any }> = {
  pending: { color: 'text-yellow-600 bg-yellow-50', icon: Clock },
  awaiting: { color: 'text-orange-600 bg-orange-50', icon: AlertCircle },
  processing: { color: 'text-blue-600 bg-blue-50', icon: Clock },
  paid: { color: 'text-green-600 bg-green-50', icon: CheckCircle },
  rejected: { color: 'text-red-600 bg-red-50', icon: XCircle },
  canceled: { color: 'text-gray-500 bg-gray-50', icon: XCircle },
  refunded: { color: 'text-purple-600 bg-purple-50', icon: RotateCcw },
};

export function localText(t: any, lang: string): string {
  if (!t) return '';
  if (typeof t === 'string') return t;
  return t[lang] || t.fr || t.en || '';
}

export function orderTitle(order: any, lang: string): string {
  return localText(order.offer_name, lang)
    || order.items?.map((i: any) => localText(i.title, lang)).filter(Boolean).join(', ')
    || order.ref;
}

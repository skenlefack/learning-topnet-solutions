'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { commerceApi } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { formatPrice } from '@/lib/cart';
import { Package } from 'lucide-react';
import { ORDER_STATUS, orderTitle } from './status';

export default function OrdersPage() {
  const t = useTranslations('orders');
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const { token } = useAuthStore();
  const lang = useAuthStore((s) => s.language) || 'fr';

  useEffect(() => {
    if (!token) return;
    commerceApi.orders(token)
      .then((res) => setOrders(res.data || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">
        {t('title')}
      </h1>

      {orders.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p>{t('empty')}</p>
          <button
            onClick={() => router.push('/shop')}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            {t('viewOffers')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const status = ORDER_STATUS[order.status] ? order.status : 'pending';
            const cfg = ORDER_STATUS[status];
            const StatusIcon = cfg.icon;
            return (
              <div
                key={order.id}
                onClick={() => router.push(`/orders/${order.ref}`)}
                className="flex items-center justify-between p-4 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl hover:shadow-md transition-shadow cursor-pointer"
              >
                <div className="flex items-center gap-4">
                  <div>
                    <p className="font-semibold text-gray-900 dark:text-white">
                      {orderTitle(order, lang)}
                    </p>
                    <p className="text-sm text-gray-500">
                      {order.ref} &middot; {new Date(order.created_at).toLocaleDateString(lang)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {formatPrice(order.amount, order.currency || 'XAF', lang)}
                  </span>
                  <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${cfg.color}`}>
                    <StatusIcon className="w-3.5 h-3.5" />
                    {t(`status.${status}`)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

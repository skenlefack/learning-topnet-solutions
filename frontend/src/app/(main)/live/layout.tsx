import { redirect } from 'next/navigation';
import { LIVE_ENABLED } from '@/lib/features';

export default function LiveLayout({ children }: { children: React.ReactNode }) {
  if (!LIVE_ENABLED) redirect('/dashboard');
  return children;
}

'use client';
// ============================================================================
// Topnet Solutions Academy — Account menu of the public pages
// Visitor: "Connexion" and "S'inscrire". Signed in: the user's avatar and
// name, opening a menu with their details, their space and "Se déconnecter".
// ============================================================================
import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { LogIn, LogOut, UserPlus, LayoutDashboard, User as UserIcon, ChevronDown } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useCartStore } from '@/lib/cart';

const ROLE_LABELS: Record<string, string> = {
  learner: 'Apprenant',
  trainer: 'Formateur',
  admin_country: 'Admin Pays',
  admin_rec: 'Admin REC',
  admin_continental: 'Admin Continental',
};

export default function AuthMenu({ className }: { className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user, _hydrated } = useAuthStore();
  const resetCart = useCartStore((s) => s.reset);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  // Until the stored session is read, show nothing rather than the wrong buttons
  if (!_hydrated) return <div className={clsx('h-9 w-24', className)} />;

  if (!token || !user) {
    const redirect = encodeURIComponent(pathname || '/');
    return (
      <div className={clsx('flex items-center gap-2', className)}>
        <button
          onClick={() => router.push(`/login?redirect=${redirect}`)}
          className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold border border-[#1B0CB3] text-[#1B0CB3] hover:bg-[#1B0CB3]/5 transition-colors"
        >
          <LogIn className="w-4 h-4" /> Connexion
        </button>
        <button
          onClick={() => router.push(`/register?redirect=${redirect}`)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-[#1B0CB3] text-white hover:bg-[#0D0670] transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          <span className="hidden sm:inline">S'inscrire</span>
        </button>
      </div>
    );
  }

  const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() || 'TS';
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');

  const logout = () => {
    useAuthStore.getState().logout();
    resetCart();
    document.cookie = 'topnet-token=; path=/; max-age=0; samesite=lax';
    toast.success('Vous êtes déconnecté.');
    setOpen(false);
    // Stay on the public page, now as a visitor
    router.refresh();
  };

  return (
    <div ref={ref} className={clsx('relative', className)}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full border border-gray-200 dark:border-gray-700 hover:border-[#1B0CB3]/40 hover:bg-[#1B0CB3]/5 transition-colors"
      >
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
        ) : (
          <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#1B0CB3] to-[#00B341] text-white text-xs font-bold flex items-center justify-center">
            {initials}
          </span>
        )}
        <span className="hidden sm:block text-sm font-medium text-gray-800 dark:text-gray-100 max-w-[140px] truncate">
          {user.firstName || fullName}
        </span>
        <ChevronDown className={clsx('w-4 h-4 text-gray-500 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-[0_10px_40px_rgba(0,0,0,0.12)] overflow-hidden z-50"
        >
          <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800">
            <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{fullName}</p>
            <p className="text-xs text-gray-500 truncate">{user.email}</p>
            <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-[#1B0CB3]/10 text-[#1B0CB3] text-[11px] font-medium">
              {ROLE_LABELS[user.role] || user.role}
            </span>
          </div>
          <div className="py-1">
            <Link
              href="/dashboard"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <LayoutDashboard className="w-4 h-4" /> Mon espace
            </Link>
            <Link
              href="/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <UserIcon className="w-4 h-4" /> Mon profil
            </Link>
          </div>
          <div className="py-1 border-t border-gray-100 dark:border-gray-800">
            <button
              onClick={logout}
              role="menuitem"
              className="w-full flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
            >
              <LogOut className="w-4 h-4" /> Se déconnecter
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

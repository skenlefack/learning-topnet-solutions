'use client';
// ============================================================================
// Topnet Solutions Academy — "Install the app" banner (PWA)
// Android / desktop Chrome: offers the browser's install prompt. iPhone and
// iPad Safari have no prompt: the banner explains "Share > Add to Home Screen".
// Hidden once installed, while learning (lessons, tests, admin), and for 14
// days after "Later".
// ============================================================================
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, Share, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'topnet-install-dismissed';
const DISMISS_DAYS = 14;
const SHOW_DELAY_MS = 4000;
const HIDDEN_ON = ['/learn', '/test', '/admin', '/login', '/register', '/checkout'];

function recentlyDismissed(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return Date.now() - at < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

export default function InstallPrompt() {
  const t = useTranslations('pwa');
  const pathname = usePathname() || '/';
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<'prompt' | 'ios' | null>(null);

  useEffect(() => {
    if (isStandalone() || recentlyDismissed()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep it for our own button
      setDeferred(e as BeforeInstallPromptEvent);
      timer = setTimeout(() => setMode('prompt'), SHOW_DELAY_MS);
    };
    const onInstalled = () => setMode(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if (isIosSafari()) timer = setTimeout(() => setMode('ios'), SHOW_DELAY_MS);

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      if (timer) clearTimeout(timer);
    };
  }, []);

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* private mode */ }
    setMode(null);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === 'dismissed') dismiss();
    else setMode(null);
  };

  const visible = mode !== null && !HIDDEN_ON.some((p) => pathname.startsWith(p));

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-label={t('title')}
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          className="fixed z-[60] bottom-4 left-4 right-4 sm:right-auto sm:w-[380px] rounded-2xl bg-white dark:bg-[#15133a] border border-gray-100 dark:border-white/10 shadow-[0_20px_50px_-15px_rgba(13,6,112,0.45)] p-4"
        >
          <button
            type="button"
            onClick={dismiss}
            aria-label={t('later')}
            className="absolute top-3 right-3 p-1 rounded-lg text-[#adb5bd] hover:text-[#495057] hover:bg-gray-100 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex gap-3 pr-6">
            <Image src="/icon-192.png" alt="" width={48} height={48} className="w-12 h-12 rounded-xl shrink-0" />
            <div>
              <div className="font-extrabold text-[15px] text-[#212529] dark:text-white">{t('title')}</div>
              <p className="mt-0.5 text-[13px] leading-snug text-[#6c757d] dark:text-white/70">
                {mode === 'ios' ? t('iosHint') : t('desc')}
              </p>
            </div>
          </div>
          {mode === 'ios' ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#f1f3f9] dark:bg-white/5 px-3 py-2 text-[13px] font-semibold text-[#0D0670] dark:text-white">
              <Share className="w-4 h-4 shrink-0 text-[#1B0CB3] dark:text-[#b9b3ff]" />
              {t('iosSteps')}
            </div>
          ) : (
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={dismiss}
                className="px-3.5 py-2 rounded-xl text-sm font-semibold text-[#6c757d] hover:bg-gray-100 dark:text-white/70 dark:hover:bg-white/10"
              >
                {t('later')}
              </button>
              <button
                type="button"
                onClick={install}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-[#1B0CB3] to-[#0D0670] hover:opacity-90"
              >
                <Download className="w-4 h-4" />
                {t('install')}
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

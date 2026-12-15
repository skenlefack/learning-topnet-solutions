'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { skillsApi, commerceApi } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { ArrowLeft, Play, Clock, HelpCircle, Award, Lock, ShoppingBag, UserPlus, CreditCard, Ticket } from 'lucide-react';

interface Wallet {
  credits: number;
  freeTests: number;
  unlimitedUntil: string | null;
}

function money(amount: number, currency = 'XAF'): string {
  return `${Number(amount).toLocaleString('fr-FR')} ${currency === 'XAF' ? 'FCFA' : currency}`;
}

export default function SkillTrackDetailPage() {
  const { track: trackCode } = useParams<{ track: string }>();
  const searchParams = useSearchParams();
  const [track, setTrack] = useState<any>(null);
  const [formats, setFormats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFormat, setSelectedFormat] = useState('');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [testOffers, setTestOffers] = useState<any[]>([]);
  // Paid test: 'confirm' asks before using a credit, 'buy' shows the offers to pay first
  const [step, setStep] = useState<'choose' | 'confirm' | 'buy'>('choose');
  const router = useRouter();
  const { token } = useAuthStore();

  useEffect(() => {
    Promise.all([skillsApi.track(trackCode), skillsApi.formats()])
      .then(([t, f]) => {
        setTrack(t.data);
        const applicable = (f.data || []).filter((fmt: any) =>
          fmt.applicable_to?.includes(t.data?.kind),
        );
        setFormats(applicable);
        // Back from sign-up or payment: keep the format chosen before
        const wanted = searchParams.get('format');
        const initial = applicable.find((fmt: any) => fmt.code === wanted) || applicable[0];
        if (initial) setSelectedFormat(initial.code);
      })
      .catch(() => setError('Track not found'))
      .finally(() => setLoading(false));
    commerceApi.offers()
      .then((res) => setTestOffers((res.data || []).filter((o: any) => o.kind === 'credits' || o.kind === 'unlimited_pass')))
      .catch(() => {});
  }, [trackCode, searchParams]);

  useEffect(() => {
    if (!token) { setWallet(null); return; }
    commerceApi.wallet(token)
      .then((res) => setWallet(res.data))
      .catch(() => setWallet(null));
  }, [token]);

  const format = formats.find((f: any) => f.code === selectedFormat);
  const isPaid = !!format && !format.is_free;
  const unlimited = !!wallet?.unlimitedUntil && new Date(wallet.unlimitedUntil) > new Date();
  const hasAccess = unlimited || (wallet?.credits ?? 0) > 0;
  const backHere = `/skills/${trackCode}?format=${selectedFormat}`;

  const chooseFormat = (code: string) => {
    setSelectedFormat(code);
    setStep('choose');
    setError('');
  };

  const startTest = async () => {
    if (!token) return;
    setStarting(true);
    setError('');
    try {
      const res = await skillsApi.start(token, { trackCode, format: selectedFormat });
      if (res.success && res.data) {
        sessionStorage.setItem('skill-test', JSON.stringify(res.data));
        // Navigate to dedicated test environment (outside main layout)
        router.push(`/test/${trackCode}`);
      }
    } catch (err: any) {
      if (err.message?.includes('payment_required') || err.message?.includes('402') || /requires a paid offer/i.test(err.message || '')) {
        setStep('buy');
      } else {
        setError(err.message || 'Erreur lors du démarrage du test');
      }
    } finally {
      setStarting(false);
    }
  };

  const handleStart = () => {
    // Every test, free or paid, needs an account: sign up first, then come back here
    if (!token) {
      router.push(`/register?redirect=${encodeURIComponent(backHere)}`);
      return;
    }
    if (!isPaid) {
      void startTest();
      return;
    }
    // Paid test: never open it silently; pay first, or confirm the use of a credit
    setStep(hasAccess ? 'confirm' : 'buy');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!track) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center text-gray-500">
        Parcours introuvable
      </div>
    );
  }

  const domains = track.domains || {};
  const isCert = track.kind === 'cert';

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-8">
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {track.name?.fr || track.code}
            </h1>
            {track.exam_code && (
              <p className="text-sm text-blue-500 font-mono mt-1">{track.exam_code} — {track.vendor}</p>
            )}
          </div>
          {isCert && <Award className="w-8 h-8 text-yellow-500" />}
        </div>

        {track.description?.fr && (
          <p className="text-gray-600 dark:text-gray-400 mb-6">{track.description.fr}</p>
        )}

        {/* Domains */}
        <div className="mb-6">
          <h3 className="font-semibold text-sm text-gray-700 dark:text-gray-300 mb-3">
            Domaines couverts ({Object.keys(domains).length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {Object.entries(domains).map(([code, label]) => (
              <span key={code} className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 rounded-full text-xs text-gray-700 dark:text-gray-300">
                <strong>{code}</strong> — {label as string}
              </span>
            ))}
          </div>
        </div>

        {/* Format selection */}
        <div className="border-t border-gray-100 dark:border-gray-700 pt-6 mb-6">
          <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
            Choisir un format de test
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {formats.map((fmt: any) => (
              <button
                key={fmt.code}
                onClick={() => chooseFormat(fmt.code)}
                className={`p-4 rounded-lg border text-left transition-all ${
                  selectedFormat === fmt.code
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20'
                    : 'border-gray-200 dark:border-gray-600 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-sm text-gray-900 dark:text-white">
                    {fmt.label?.fr || fmt.code}
                  </span>
                  {fmt.is_free ? (
                    <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded-full">Gratuit</span>
                  ) : (
                    <span className="text-xs px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded-full flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Payant
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  {fmt.question_count > 0 && (
                    <span className="flex items-center gap-1">
                      <HelpCircle className="w-3 h-3" /> {fmt.question_count} questions
                    </span>
                  )}
                  {fmt.duration_sec > 0 && (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {Math.round(fmt.duration_sec / 60)} min
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {/* Paid test, credit available: explicit consent before using it */}
        {step === 'confirm' && (
          <div className="mb-4 p-4 rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-800">
            <p className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <Ticket className="w-4 h-4 text-blue-600" />
              {unlimited
                ? `Votre pass illimité est actif jusqu'au ${new Date(wallet!.unlimitedUntil!).toLocaleDateString('fr-FR')}.`
                : `Ce test utilise 1 crédit. Il vous en reste ${wallet?.credits ?? 0}.`}
            </p>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
              Une fois commencé, le test ne peut pas être mis en pause : prévoyez {format?.duration_sec ? `${Math.round(format.duration_sec / 60)} minutes` : 'le temps nécessaire'} au calme.
            </p>
            <div className="flex flex-col sm:flex-row gap-2 mt-3">
              <button
                onClick={startTest}
                disabled={starting}
                className="flex-1 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {starting ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <Play className="w-4 h-4" />}
                {unlimited ? 'Commencer le test' : 'Utiliser 1 crédit et commencer'}
              </button>
              <button onClick={() => setStep('choose')} className="py-2.5 px-4 rounded-lg text-sm font-medium text-gray-600 hover:bg-white dark:hover:bg-gray-700">
                Annuler
              </button>
            </div>
          </div>
        )}

        {/* Paid test without credit: pay first, then come back to this test */}
        {step === 'buy' && (
          <div className="mb-4 p-4 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800">
            <p className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" /> Ce test est payant
            </p>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
              Choisissez une formule et réglez-la (Mobile Money ou carte) : vous reviendrez ensuite ici pour commencer le test.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
              {testOffers.map((o: any) => (
                <Link
                  key={o.code}
                  href={`/shop/${o.code}?next=${encodeURIComponent(backHere)}`}
                  className={`p-3 rounded-lg border bg-white dark:bg-gray-800 hover:shadow-md transition-shadow ${o.is_highlighted || o.code === 'TEST-COMPLET' ? 'border-blue-500' : 'border-gray-200 dark:border-gray-700'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-gray-900 dark:text-white">{o.name?.fr || o.code}</span>
                    <span className="text-sm font-bold text-blue-600">{money(o.price, o.currency)}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {o.kind === 'unlimited_pass' ? `Tests illimités pendant ${o.days} jours` : `${o.credits} test${o.credits > 1 ? 's' : ''} complet${o.credits > 1 ? 's' : ''}`}
                  </p>
                </Link>
              ))}
              {testOffers.length === 0 && (
                <Link href="/shop" className="p-3 rounded-lg border border-gray-200 bg-white text-sm font-medium text-blue-600 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4" /> Voir les offres
                </Link>
              )}
            </div>
          </div>
        )}

        {step === 'choose' && (
          <button
            onClick={handleStart}
            disabled={starting || !selectedFormat}
            className="w-full py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {starting ? (
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
            ) : !token ? (
              <><UserPlus className="w-5 h-5" /> Créer mon compte pour commencer</>
            ) : isPaid && !hasAccess ? (
              <><CreditCard className="w-5 h-5" /> Payer et passer ce test</>
            ) : (
              <><Play className="w-5 h-5" /> Commencer le test</>
            )}
          </button>
        )}
        {!token && step === 'choose' && (
          <p className="mt-3 text-center text-sm text-gray-500">
            Déjà inscrit ?{' '}
            <Link href={`/login?redirect=${encodeURIComponent(backHere)}`} className="font-semibold text-blue-600 hover:underline">
              Se connecter
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

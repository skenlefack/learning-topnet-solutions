// ============================================================================
// Topnet Academy mobile — skills level tests and the orientation advisor
// Same API as the website (/assessment/skills). Free formats (express test,
// discovery exam) start from the app; the full formats use a credit or a pass
// the learner already holds: nothing is sold in the app. A test in progress is
// kept on the phone (answers included), so a call or a crash does not lose it:
// the clock is the server's start time, as on the website.
// ============================================================================
import { useQuery } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { apiData } from '@/lib/api';
import type { LocalText } from '@/lib/content';

export interface SkillTrack {
  id: string;
  code: string;
  kind: 'track' | 'cert';
  name: LocalText;
  short_name: LocalText | null;
  description: LocalText | null;
  domains: Record<string, string> | null;
  vendor: string | null;
  exam_code: string | null;
  question_count: number;
}

export interface SkillFormat {
  code: string;
  label: LocalText;
  is_free: boolean;
  question_count: number;
  duration_sec: number;
  applicable_to: string[];
}

export interface Wallet {
  credits: number;
  freeTests: number;
  unlimitedUntil: string | null;
}

export interface SkillQuestion {
  id: string;
  questionText: LocalText;
  options: { text: LocalText }[];
}

/** What POST /skills/start answers, plus what the phone keeps while it runs */
export interface SkillTest {
  attemptId: string;
  token: string;
  startedAt: string;
  durationSec: number;
  questionCount: number;
  questions: SkillQuestion[];
  trackName: LocalText;
  format: string;
  via: string;
  trackCode?: string;
  /** questionId → option index, -1 for "I don't know" */
  answers?: Record<string, number>;
  /** Times the learner left the app during the test */
  leaves?: number;
}

export interface DomainScore {
  pct: number;
  correct: number;
  total: number;
}

export interface SkillResult {
  id: string;
  trackName: LocalText;
  trackKind: 'track' | 'cert';
  format: string;
  submittedAt: string | null;
  timeTakenSeconds: number | null;
  score: number | string | null;
  skillLevel: string | null;
  readiness: number | string | null;
  domains: Record<string, DomainScore> | null;
  trackDomains: Record<string, string> | null;
  certCode: string | null;
  unlocked: boolean;
  key?: Record<string, { answer: number; explanation: LocalText | null }>;
  answers?: Record<string, number>;
  questionOrder?: string[];
}

export interface SkillHistoryItem {
  id: string;
  format: string;
  started_at: string;
  submitted_at: string | null;
  score: number | string | null;
  skill_level: string | null;
  track_code: string;
  track_name: LocalText;
  track_kind: 'track' | 'cert';
}

export type CourseStatus = 'priority' | 'reinforce' | 'mastered' | 'foundation' | 'capstone' | 'certprep' | 'next';

export interface PlanCourse {
  id: string;
  slug: string;
  title: LocalText;
  estimatedHours: number | null;
  isPaid: boolean;
  thumbnailUrl: string | null;
  status: CourseStatus;
  owned: boolean;
  score: number | null;
}

/** Training plan (GET /skills/result/:id/advice). Prices and offers are left to the website. */
export interface Advice {
  track: { code: string; kind: 'track' | 'cert'; name: LocalText; shortName: LocalText };
  firstName: string | null;
  score: { pct: number; level: string; readiness: number | null; readinessLevel: string | null };
  profile: 'beginner' | 'intermediate' | 'advanced';
  domains: { code: string; label: string; pct: number; status: 'strong' | 'average' | 'weak' }[];
  courses: PlanCourse[];
  path: { slug: string; title: LocalText; estimatedHours: number | null } | null;
  targetedCourseIds: string[];
  freeCourse: PlanCourse | null;
  hours: { complete: number; targeted: number };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function useSkillTracks() {
  return useQuery({
    queryKey: ['skill-tracks'],
    queryFn: () => apiData<SkillTrack[]>('/assessment/skills/tracks', { auth: false }),
    staleTime: 3_600_000,
  });
}

export function useSkillTrack(code: string | undefined) {
  return useQuery({
    queryKey: ['skill-track', code],
    queryFn: async () => {
      const [track, formats] = await Promise.all([
        apiData<SkillTrack>(`/assessment/skills/tracks/${encodeURIComponent(code!)}`, { auth: false }),
        apiData<SkillFormat[]>('/assessment/skills/formats', { auth: false }),
      ]);
      return { track, formats: formats.filter((f) => f.applicable_to?.includes(track.kind)) };
    },
    enabled: !!code,
  });
}

export function useWallet(enabled: boolean) {
  return useQuery({
    queryKey: ['wallet'],
    queryFn: () => apiData<Wallet>('/commerce/wallet'),
    enabled,
    staleTime: 0,
  });
}

export function hasTestAccess(wallet: Wallet | undefined) {
  if (!wallet) return false;
  const unlimited = !!wallet.unlimitedUntil && new Date(wallet.unlimitedUntil) > new Date();
  return unlimited || wallet.credits > 0;
}

export function useSkillHistory(enabled: boolean) {
  return useQuery({
    queryKey: ['skill-history'],
    queryFn: () => apiData<SkillHistoryItem[]>('/assessment/skills/history'),
    enabled,
  });
}

export function useSkillResult(attemptId: string | undefined) {
  return useQuery({
    queryKey: ['skill-result', attemptId],
    queryFn: () => apiData<SkillResult>(`/assessment/skills/result/${attemptId}`),
    enabled: !!attemptId,
  });
}

export function useAdvice(attemptId: string | undefined) {
  return useQuery({
    queryKey: ['skill-advice', attemptId],
    queryFn: () => apiData<Advice>(`/assessment/skills/result/${attemptId}/advice`),
    enabled: !!attemptId,
    retry: 1,
  });
}

export function startSkillTest(trackCode: string, format: string) {
  return apiData<SkillTest>('/assessment/skills/start', { method: 'POST', body: { trackCode, format } });
}

export function submitSkillTest(test: SkillTest, timeUp: boolean) {
  return apiData<{ attemptId: string }>('/assessment/skills/submit', {
    method: 'POST',
    body: {
      attemptId: test.attemptId,
      token: test.token,
      answers: test.answers ?? {},
      tabSwitches: test.leaves ?? 0,
      timeUp,
    },
  });
}

/** Seconds left, from the server's start time */
export function secondsLeft(test: Pick<SkillTest, 'startedAt' | 'durationSec'>, now = Date.now()) {
  return Math.max(0, Math.round(test.durationSec - (now - new Date(test.startedAt).getTime()) / 1000));
}

export function pctOf(value: number | string | null | undefined) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

// ---------------------------------------------------------------------------
// The test in progress, kept on the phone
// ---------------------------------------------------------------------------

const WEB_KEY = 'topnet-skill-test';
const testFile = () => new File(Paths.document, 'skill-test.json');

export async function savedTest(): Promise<SkillTest | null> {
  try {
    if (Platform.OS === 'web') {
      const raw = sessionStorage.getItem(WEB_KEY);
      return raw ? (JSON.parse(raw) as SkillTest) : null;
    }
    const file = testFile();
    return file.exists ? (JSON.parse(await file.text()) as SkillTest) : null;
  } catch {
    return null;
  }
}

export async function saveTest(test: SkillTest | null) {
  try {
    if (Platform.OS === 'web') {
      if (test) sessionStorage.setItem(WEB_KEY, JSON.stringify(test));
      else sessionStorage.removeItem(WEB_KEY);
      return;
    }
    const file = testFile();
    if (!test) {
      if (file.exists) file.delete();
      return;
    }
    file.create({ intermediates: true, overwrite: true });
    await file.write(JSON.stringify(test));
  } catch {
    // Storage full or unavailable: the test goes on in memory
  }
}

export function useSavedTest() {
  return useQuery({ queryKey: ['skill-test-saved'], queryFn: savedTest, staleTime: 0 });
}

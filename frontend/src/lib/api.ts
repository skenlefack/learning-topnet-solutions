// ============================================================================
// Topnet Solutions Academy — API Client
// Typed fetch wrapper for all backend microservices
// ============================================================================

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';

interface FetchOptions extends RequestInit {
  token?: string;
  params?: Record<string, string | number | undefined>;
}

async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { token, params, ...fetchOpts } = options;
  let url = `${BASE_URL}${path}`;

  if (params) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined) qs.set(k, String(v));
    });
    url += `?${qs.toString()}`;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(fetchOpts.headers as Record<string, string> || {}),
  };

  const res = await fetch(url, { ...fetchOpts, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    // Keep the HTTP status and the API error code (e.g. PAYMENT_REQUIRED) for callers
    throw Object.assign(new Error(err.error || `API Error: ${res.status}`), {
      status: res.status, code: err.code as string | undefined, data: err.data,
    });
  }
  if (res.status === 204) return {} as T;
  return res.json();
}

// === Public API (no auth required) ===
export const publicApi = {
  stats: () =>
    apiFetch<{ success: boolean; data: { courses: number; enrollments: number; certifications: number; paths: number } }>('/api/public/stats'),
  courses: (params?: { limit?: number; offset?: number; lang?: string; level?: string; search?: string; categoryId?: string }) =>
    apiFetch<{ success: boolean; data: any[]; meta: { total: number; limit: number; offset: number } }>('/api/public/courses', { params }),
  course: (id: string, params?: { lang?: string }) =>
    apiFetch<{ success: boolean; data: any }>(`/api/public/courses/${id}`, { params }),
};

// === Categories API ===
export const categoryApi = {
  list: () => apiFetch<{ success: boolean; data: any[] }>('/api/courses/categories'),
  create: (token: string, data: any) => apiFetch('/api/courses/categories', { token, method: 'POST', body: JSON.stringify(data) }),
  update: (token: string, id: string, data: any) => apiFetch(`/api/courses/categories/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
  delete: (token: string, id: string) => apiFetch(`/api/courses/categories/${id}`, { token, method: 'DELETE' }),
};

// === Learning Paths API ===
export const pathApi = {
  list: (token: string) => apiFetch<{ success: boolean; data: any[] }>('/api/courses/paths', { token }),
  listPublic: () => apiFetch<{ success: boolean; data: any[] }>('/api/courses/paths/public'),
  get: (token: string, id: string) => apiFetch<{ success: boolean; data: any }>(`/api/courses/paths/${id}`, { token }),
  create: (token: string, data: any) => apiFetch('/api/courses/paths', { token, method: 'POST', body: JSON.stringify(data) }),
  update: (token: string, id: string, data: any) => apiFetch(`/api/courses/paths/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
  delete: (token: string, id: string) => apiFetch(`/api/courses/paths/${id}`, { token, method: 'DELETE' }),
  addCourse: (token: string, pathId: string, data: any) => apiFetch(`/api/courses/paths/${pathId}/courses`, { token, method: 'POST', body: JSON.stringify(data) }),
  removeCourse: (token: string, pathId: string, courseId: string) => apiFetch(`/api/courses/paths/${pathId}/courses/${courseId}`, { token, method: 'DELETE' }),
  enroll: (token: string, pathId: string) => apiFetch(`/api/courses/paths/${pathId}/enroll`, { token, method: 'POST' }),
};

// === Quiz/Questions API ===
export const questionApi = {
  list: (token: string, assessmentId: string) => apiFetch<{ success: boolean; data: any[] }>(`/api/assessment/questions/assessment/${assessmentId}`, { token }),
  create: (token: string, data: any) => apiFetch('/api/assessment/questions', { token, method: 'POST', body: JSON.stringify(data) }),
  update: (token: string, id: string, data: any) => apiFetch(`/api/assessment/questions/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
  delete: (token: string, id: string) => apiFetch(`/api/assessment/questions/${id}`, { token, method: 'DELETE' }),
  bulkImport: (token: string, data: any) => apiFetch('/api/assessment/questions/bulk-import', { token, method: 'POST', body: JSON.stringify(data) }),
  export: (token: string, assessmentId: string) => apiFetch(`/api/assessment/questions/export?assessmentId=${assessmentId}`, { token }),
};

// === Path Exam API ===
export const pathExamApi = {
  start: (token: string, pathId: string) =>
    apiFetch<{ success: boolean; data: any }>('/api/assessment/path-exam/start', { token, method: 'POST', body: JSON.stringify({ pathId }) }),
  submit: (token: string, attemptId: string, answers: Record<string, any>) =>
    apiFetch<{ success: boolean; data: any }>('/api/assessment/path-exam/submit', { token, method: 'POST', body: JSON.stringify({ attemptId, answers }) }),
};

// === Skills API (standalone IT skill tests) ===
export type AdvisorCourseStatus = 'priority' | 'reinforce' | 'mastered' | 'foundation' | 'capstone' | 'certprep' | 'next';

export interface AdvisorPlanCourse {
  id: string;
  slug: string;
  title: Record<string, string>;
  level: string;
  estimatedHours: number | null;
  isPaid: boolean;
  price: number | null;
  currency: string;
  thumbnailUrl: string | null;
  status: AdvisorCourseStatus;
  domains: string[];
  owned: boolean;
  score: number | null;
}

export interface AdvisorOfferChoice {
  code: string;
  name: Record<string, string>;
  tagline: Record<string, string>;
  price: number;
  currency: string;
  courseCount: number;
  unitTotal: number;
  savings: number;
  coversPriority: number;
  includesCapstone: boolean;
  isHighlighted: boolean;
}

/** Training plan built from a test result (GET /skills/result/:id/advice) */
export interface SkillAdvice {
  track: { code: string; kind: 'track' | 'cert'; name: Record<string, string>; shortName: Record<string, string> };
  firstName: string | null;
  score: { pct: number; level: string; readiness: number | null; readinessLevel: string | null };
  profile: 'beginner' | 'intermediate' | 'advanced';
  domains: Array<{ code: string; label: string; pct: number; status: 'strong' | 'average' | 'weak'; courses: string[] }>;
  courses: AdvisorPlanCourse[];
  path: { slug: string; title: Record<string, string>; estimatedHours: number | null } | null;
  offers: { complete: AdvisorOfferChoice | null; targeted: AdvisorOfferChoice | null; all: AdvisorOfferChoice[] };
  targetedCourseIds: string[];
  targetedUnit: { courseIds: string[]; total: number; currency: string; hours: number } | null;
  freeCourse: AdvisorPlanCourse | null;
  hours: { complete: number; targeted: number };
}

export const skillsApi = {
  tracks: (params?: { tenantId?: string }) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/assessment/skills/tracks', { params }),
  track: (code: string) =>
    apiFetch<{ success: boolean; data: any }>(`/api/assessment/skills/tracks/${code}`),
  formats: () =>
    apiFetch<{ success: boolean; data: any[] }>('/api/assessment/skills/formats'),
  start: (token: string, data: { trackCode: string; format: string }) =>
    apiFetch<{ success: boolean; data: any }>('/api/assessment/skills/start', { token, method: 'POST', body: JSON.stringify(data) }),
  submit: (token: string, data: { attemptId: string; token: string; answers: Record<string, number>; tabSwitches: number; timeUp: boolean }) =>
    apiFetch<{ success: boolean; data: any }>('/api/assessment/skills/submit', { token, method: 'POST', body: JSON.stringify(data) }),
  result: (token: string, attemptId: string) =>
    apiFetch<{ success: boolean; data: any }>(`/api/assessment/skills/result/${attemptId}`, { token }),
  history: (token: string) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/assessment/skills/history', { token }),
  recommendations: (token: string, attemptId: string) =>
    apiFetch<{ success: boolean; data: { weakDomains: any[]; courses: any[]; trackCode: string } }>(`/api/assessment/skills/result/${attemptId}/recommendations`, { token }),
  advice: (token: string, attemptId: string) =>
    apiFetch<{ success: boolean; data: SkillAdvice }>(`/api/assessment/skills/result/${attemptId}/advice`, { token }),
  verify: (certCode: string) =>
    apiFetch<{ success: boolean; data: any }>(`/api/assessment/skills/verify/${certCode}`),
};

// === Resources API ===
export const resourceApi = {
  list: (token: string, params?: { courseId?: string; type?: string; limit?: number; offset?: number }) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/courses/resources', { token, params }),
};

// === Trainer API ===
export const trainerApi = {
  myCourses: (token: string) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/learning/admin/trainer/courses', { token }),
  courseAnalytics: (token: string, courseId: string) =>
    apiFetch<{ success: boolean; data: any }>(`/api/learning/admin/trainer/courses/${courseId}/analytics`, { token }),
};

// === Course Service ===
export const courseApi = {
  list: (token: string, params?: { level?: string; search?: string; page?: number; limit?: number; language?: string; sort?: string; categoryId?: string }) =>
    apiFetch<{ data: any[]; total: number; page: number; limit: number }>('/api/courses', { token, params }),
  get: (token: string, id: string) =>
    apiFetch(`/api/courses/${id}`, { token }),
  create: (token: string, data: any) =>
    apiFetch('/api/courses', { token, method: 'POST', body: JSON.stringify(data) }),
  update: (token: string, id: string, data: any) =>
    apiFetch(`/api/courses/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
  delete: (token: string, id: string) =>
    apiFetch(`/api/courses/${id}`, { token, method: 'DELETE' }),
  modules: (token: string, courseId: string) =>
    apiFetch<{ data: any[] }>(`/api/courses/modules/course/${courseId}`, { token }),
  createModule: (token: string, data: any) =>
    apiFetch<{ data: { id: string } }>('/api/courses/modules', { token, method: 'POST', body: JSON.stringify(data) }),
  createLesson: (token: string, data: any) =>
    apiFetch<{ data: { id: string } }>('/api/courses/lessons', { token, method: 'POST', body: JSON.stringify(data) }),
  /** Attaches a document (PDF, Word…) or a video file to a lesson */
  uploadLessonFile: async (token: string, lessonId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`${BASE_URL}/api/courses/lessons/${lessonId}/upload`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd,
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Upload failed: ${res.status}`);
    return res.json();
  },
};

// === Lesson helpers (content via Course Service, context via Learning Service) ===
export const lessonApi = {
  get: (token: string, lessonId: string) =>
    apiFetch<{ data: any }>(`/api/courses/lessons/${lessonId}`, { token }),
  context: (token: string, lessonId: string) =>
    apiFetch<{ data: { lesson: any; module: any; course: any; enrollment: any; progress: any; prev: string | null; next: string | null } }>(
      `/api/learning/lessons/${lessonId}/context`, { token },
    ),
};

// === Learning Service ===
export const learningApi = {
  enrollments: (token: string) =>
    apiFetch('/api/learning/enrollments', { token }),
  enroll: (token: string, courseId: string) =>
    apiFetch('/api/learning/enrollments', { token, method: 'POST', body: JSON.stringify({ courseId }) }),
  progress: (token: string, enrollmentId: string) =>
    apiFetch(`/api/learning/progress/${enrollmentId}`, { token }),
  updateProgress: (token: string, data: any) =>
    apiFetch('/api/learning/progress', { token, method: 'POST', body: JSON.stringify(data) }),
  /** Quiz answers ({ questionId: optionId }) scored by the server */
  submitQuiz: (token: string, lessonId: string, answers: Record<string, string | string[]>) =>
    apiFetch(`/api/learning/lessons/${lessonId}/quiz/submit`, { token, method: 'POST', body: JSON.stringify({ answers }) }),
  dashboard: (token: string) =>
    apiFetch('/api/learning/dashboard', { token }),
  leaderboard: (token: string, params?: { period?: string; tenantId?: string; page?: number; limit?: number }) =>
    apiFetch('/api/learning/dashboard/leaderboard', { token, params }),
  videoHeartbeat: (token: string, data: { lessonId: string; enrollmentId: string; position: number; duration: number }) =>
    apiFetch('/api/learning/progress/video-heartbeat', { token, method: 'POST', body: JSON.stringify(data) }),
  videoResume: (token: string, lessonId: string) =>
    apiFetch(`/api/learning/progress/resume/${lessonId}`, { token }),
};

// === Assessment Service ===
export const assessmentApi = {
  forCourse: (token: string, courseId: string) =>
    apiFetch(`/api/assessment/course/${courseId}`, { token }),
  create: (token: string, data: any) =>
    apiFetch('/api/assessment/', { token, method: 'POST', body: JSON.stringify(data) }),
  startAttempt: (token: string, assessmentId: string, enrollmentId: string) =>
    apiFetch('/api/assessment/attempts/start', { token, method: 'POST', body: JSON.stringify({ assessmentId, enrollmentId }) }),
  submitAttempt: (token: string, attemptId: string, answers: any) =>
    apiFetch(`/api/assessment/attempts/${attemptId}/submit`, { token, method: 'POST', body: JSON.stringify({ answers }) }),
  certifications: (token: string) =>
    apiFetch('/api/assessment/certifications', { token }),
  downloadCertificate: async (token: string, certNumber: string): Promise<Blob> => {
    const res = await fetch(`${BASE_URL}/api/assessment/certifications/download/${encodeURIComponent(certNumber)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `API Error: ${res.status}`);
    }
    return res.blob();
  },
  verify:(certNumber: string) =>
    apiFetch(`/api/assessment/verify/${certNumber}`),
  bulkImport: (token: string, data: { assessmentId: string; questions: any[] }) =>
    apiFetch('/api/assessment/questions/bulk-import', { token, method: 'POST', body: JSON.stringify(data) }),
  export_: (token: string, assessmentId: string) =>
    apiFetch<{ data: any[] }>('/api/assessment/questions/export', { token, params: { assessmentId } }),
};

// === Live Service ===
export const liveApi = {
  sessions: (token: string) =>
    apiFetch('/api/live/sessions', { token }),
  upcoming: (token: string) =>
    apiFetch('/api/live/sessions/upcoming', { token }),
  forCourse: (token: string, courseId: string) =>
    apiFetch<{ data: any[] }>('/api/live/sessions', { token, params: { courseId } }),
  get: (token: string, id: string) =>
    apiFetch(`/api/live/sessions/${id}`, { token }),
  createSession: (token: string, data: any) =>
    apiFetch('/api/live/sessions', { token, method: 'POST', body: JSON.stringify(data) }),
  update: (token: string, id: string, data: any) =>
    apiFetch(`/api/live/sessions/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
  cancel: (token: string, id: string) =>
    apiFetch(`/api/live/sessions/${id}`, { token, method: 'DELETE' }),
  join: (token: string, sessionId: string) =>
    apiFetch(`/api/live/sessions/${sessionId}/join`, { token }),
  end: (token: string, sessionId: string) =>
    apiFetch(`/api/live/sessions/${sessionId}/end`, { token, method: 'POST' }),
  attendance: (token: string, sessionId: string) =>
    apiFetch(`/api/live/sessions/${sessionId}/attendance`, { token }),
  recordings: (token: string, params?: { page?: number; limit?: number; courseId?: string }) =>
    apiFetch('/api/live/recordings', { token, params }),
  streamUrl: (token: string, sessionId: string) =>
    apiFetch(`/api/live/recordings/${sessionId}/stream`, { token }),
  deleteRecording: (token: string, sessionId: string) =>
    apiFetch(`/api/live/recordings/${sessionId}`, { token, method: 'DELETE' }),
};

// === Translation API (SYSTRAN) ===
export const translateApi = {
  translate: (texts: string[], source: string, target: string) =>
    apiFetch<{ success: boolean; translations: string[] }>('/api/translate', {
      method: 'POST',
      body: JSON.stringify({ texts, source, target }),
    }),
};

// === Notification APIs ===
export const notificationApi = {
  list: (token: string, params?: { page?: number; limit?: number; unreadOnly?: string }) =>
    apiFetch<{ data: any[]; meta: any }>('/api/learning/notifications', { token, params }),
  unreadCount: (token: string) =>
    apiFetch<{ data: { count: number } }>('/api/learning/notifications/unread-count', { token }),
  markRead: (token: string, id: string) =>
    apiFetch(`/api/learning/notifications/${id}/read`, { token, method: 'PUT' }),
  markAllRead: (token: string) =>
    apiFetch('/api/learning/notifications/read-all', { token, method: 'PUT' }),
};

// === Search API ===
export interface SearchCourseHit {
  id: string;
  slug: string;
  title: Record<string, string>;
  description: Record<string, string>;
  level: string;
  estimatedHours: number | null;
  isPaid: boolean;
  price: number | null;
  currency: string;
  thumbnailUrl: string | null;
  category: { name: string; slug: string } | null;
  score: number;
  matches: Array<{ type: 'module' | 'lesson'; title: string }>;
}

export interface SearchPathHit {
  id: string;
  slug: string;
  title: Record<string, string>;
  description: Record<string, string>;
  estimatedHours: number | null;
  courseCount: number;
  matchedCourses: number;
  score: number;
  offer: { code: string; name: Record<string, string>; price: number; currency: string } | null;
}

/** Public course search (GET /api/public/search): accent and case insensitive, ranked */
export interface SearchResult {
  query: string;
  partial: boolean;
  courses: SearchCourseHit[];
  paths: SearchPathHit[];
  tests: Array<{ code: string; kind: 'track' | 'cert'; name: Record<string, string>; shortName: Record<string, string> }>;
  facets: {
    categories: Array<{ name: string; slug: string; count: number }>;
    levels: Array<{ level: string; count: number }>;
  };
}

export const searchApi = {
  search: (params: { q?: string; category?: string }) =>
    apiFetch<{ success: boolean; data: SearchResult }>('/api/public/search', { params }),
  /** Header quick search: the top courses, and the modules and lessons that matched */
  global: async (_token: string, params: { q: string; lang?: string }) => {
    const res = await searchApi.search({ q: params.q });
    const top = res.data.courses.slice(0, 5);
    const matched = (type: 'module' | 'lesson') => top.flatMap((c) =>
      c.matches.filter((m) => m.type === type).map((m, i) => ({
        id: `${c.id}-${type}-${i}`, title: { fr: m.title }, course_id: c.id, course_title: c.title,
      }))).slice(0, 4);
    return { data: { courses: top, modules: matched('module'), lessons: matched('lesson') } };
  },
};

// === Community APIs ===
export const communityApi = {
  listPosts: (token: string, params?: { category?: string; page?: number; limit?: number }) =>
    apiFetch<{ data: any[]; meta: any }>('/api/learning/community/posts', { token, params }),
  getPost: (token: string, id: string) =>
    apiFetch<{ data: any }>(`/api/learning/community/posts/${id}`, { token }),
  createPost: (token: string, data: any) =>
    apiFetch('/api/learning/community/posts', { token, method: 'POST', body: JSON.stringify(data) }),
  upvote: (token: string, id: string) =>
    apiFetch(`/api/learning/community/posts/${id}/upvote`, { token, method: 'POST' }),
  listReplies: (token: string, postId: string) =>
    apiFetch<{ data: any[] }>(`/api/learning/community/posts/${postId}/replies`, { token }),
  listGroups: (token: string, params?: { page?: number; limit?: number }) =>
    apiFetch<{ data: any[]; meta: any }>('/api/learning/community/groups', { token, params }),
  createGroup: (token: string, data: any) =>
    apiFetch('/api/learning/community/groups', { token, method: 'POST', body: JSON.stringify(data) }),
  joinGroup: (token: string, groupId: string) =>
    apiFetch(`/api/learning/community/groups/${groupId}/join`, { token, method: 'POST' }),
  leaveGroup: (token: string, groupId: string) =>
    apiFetch(`/api/learning/community/groups/${groupId}/leave`, { token, method: 'POST' }),
};

// === Profile APIs ===
export const profileApi = {
  me: (token: string) =>
    apiFetch<{ data: any }>('/api/learning/users/me', { token }),
  update: (token: string, data: { firstName?: string; lastName?: string; preferredLanguage?: string }) =>
    apiFetch<{ data: any }>('/api/learning/users/me', { token, method: 'PUT', body: JSON.stringify(data) }),
  uploadAvatar: async (token: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const url = `${BASE_URL}/api/learning/users/me/avatar`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `API Error: ${res.status}`);
    }
    return res.json();
  },
};

// === Commerce API (offers, orders, payments, wallet, coupons) ===
// === Cart (paid courses) ===
export const cartApi = {
  get: (token: string) =>
    apiFetch<{ success: boolean; data: CartData }>('/api/commerce/cart', { token }),
  add: (token: string, courseId: string) =>
    apiFetch<{ success: boolean; data: CartData }>('/api/commerce/cart/items', {
      token, method: 'POST', body: JSON.stringify({ courseId }),
    }),
  remove: (token: string, courseId: string) =>
    apiFetch<{ success: boolean; data: CartData }>(`/api/commerce/cart/items/${courseId}`, { token, method: 'DELETE' }),
  clear: (token: string) =>
    apiFetch<{ success: boolean; data: CartData }>('/api/commerce/cart', { token, method: 'DELETE' }),
  checkout: (token: string, data: { coupon?: string }) =>
    apiFetch<{ success: boolean; data: any }>('/api/commerce/cart/checkout', {
      token, method: 'POST', body: JSON.stringify(data),
    }),
};

export interface CartItem {
  id: string;
  courseId: string;
  title: Record<string, string>;
  slug: string;
  thumbnailUrl: string | null;
  level: string;
  price: number;
  currency: string;
  available: boolean;
  alreadyOwned: boolean;
}

export interface CartData {
  items: CartItem[];
  count: number;
  subtotal: number;
  currency: string;
}

export const commerceApi = {
  // Public (no auth)
  offers: (params?: { tenantId?: string }) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/commerce/offers/public', { params }),
  offer: (code: string) =>
    apiFetch<{ success: boolean; data: any }>(`/api/commerce/offers/public/${code}`),
  sponsorGet: (token: string) =>
    apiFetch<{ success: boolean; data: any }>(`/api/commerce/sponsor/${token}`),
  sponsorPay: (sponsorToken: string, data: any) =>
    apiFetch('/api/commerce/sponsor/' + sponsorToken + '/pay', { method: 'POST', body: JSON.stringify(data) }),
  // Authenticated
  createOrder: (token: string, data: any) =>
    apiFetch('/api/commerce/orders', { token, method: 'POST', body: JSON.stringify(data) }),
  orders: (token: string) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/commerce/orders', { token }),
  order: (token: string, ref: string) =>
    apiFetch<{ success: boolean; data: any }>(`/api/commerce/orders/${ref}`, { token }),
  cancelOrder: (token: string, ref: string) =>
    apiFetch(`/api/commerce/orders/${ref}/cancel`, { token, method: 'POST' }),
  payOrder: (token: string, orderRef: string, data: any) =>
    apiFetch(`/api/commerce/payments/${orderRef}/pay`, { token, method: 'POST', body: JSON.stringify(data) }),
  verifyPayment: (token: string, orderRef: string) =>
    apiFetch(`/api/commerce/payments/${orderRef}/verify`, { token }),
  wallet: (token: string) =>
    apiFetch<{ success: boolean; data: any }>('/api/commerce/wallet', { token }),
  setReferral: (token: string, refCode: string) =>
    apiFetch('/api/commerce/wallet/referral', { token, method: 'POST', body: JSON.stringify({ refCode }) }),
  redeemCoupon: (token: string, code: string) =>
    apiFetch('/api/commerce/coupons/redeem', { token, method: 'POST', body: JSON.stringify({ code }) }),
  services: (token: string) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/commerce/services', { token }),
  serviceRequest: (token: string, id: string, request: string) =>
    apiFetch(`/api/commerce/services/${id}/request`, { token, method: 'POST', body: JSON.stringify({ request }) }),
  // Admin
  adminStats: (token: string) =>
    apiFetch('/api/commerce/admin/stats', { token }),
  adminOrders: (token: string, params?: { status?: string; q?: string }) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/commerce/orders/admin', { token, params }),
  adminValidateOrder: (token: string, ref: string, data: { approve: boolean; note?: string }) =>
    apiFetch(`/api/commerce/orders/admin/${ref}/validate`, { token, method: 'POST', body: JSON.stringify(data) }),
  adminRefundOrder: (token: string, ref: string, data: { reason: string }) =>
    apiFetch(`/api/commerce/orders/admin/${ref}/refund`, { token, method: 'POST', body: JSON.stringify(data) }),
  adminOffers: (token: string) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/commerce/offers/admin', { token }),
  adminCreateOffer: (token: string, data: any) =>
    apiFetch('/api/commerce/offers/admin', { token, method: 'POST', body: JSON.stringify(data) }),
  adminUpdateOffer: (token: string, id: string, data: any) =>
    apiFetch(`/api/commerce/offers/admin/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
  adminProviders: (token: string) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/commerce/admin/providers', { token }),
  adminProvider: (token: string, id: string) =>
    apiFetch<{ success: boolean; data: any }>(`/api/commerce/admin/providers/${id}`, { token }),
  adminCreateProvider: (token: string, data: any) =>
    apiFetch('/api/commerce/admin/providers', { token, method: 'POST', body: JSON.stringify(data) }),
  adminUpdateProvider: (token: string, id: string, data: any) =>
    apiFetch(`/api/commerce/admin/providers/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
  adminDeleteProvider: (token: string, id: string) =>
    apiFetch(`/api/commerce/admin/providers/${id}`, { token, method: 'DELETE' }),
  adminCoupons: (token: string) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/commerce/coupons/admin', { token }),
  adminCreateCoupons: (token: string, data: any) =>
    apiFetch('/api/commerce/coupons/admin', { token, method: 'POST', body: JSON.stringify(data) }),
  adminUpdateCoupon: (token: string, id: string, data: any) =>
    apiFetch(`/api/commerce/coupons/admin/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
  adminServices: (token: string) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/commerce/services/admin', { token }),
  adminUpdateService: (token: string, id: string, data: any) =>
    apiFetch(`/api/commerce/services/admin/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
};

// === Admin APIs ===
export const adminApi = {
  stats: (token: string) =>
    apiFetch('/api/learning/admin/stats', { token }),
  overview: (token: string) =>
    apiFetch('/api/learning/admin/overview', { token }),
  users: (token: string, params?: { page?: number; limit?: number; search?: string; role?: string }) =>
    apiFetch('/api/learning/admin/users', { token, params }),
  createUser: (token: string, data: any) =>
    apiFetch('/api/learning/admin/users', { token, method: 'POST', body: JSON.stringify(data) }),
  updateUser: (token: string, id: string, data: any) =>
    apiFetch(`/api/learning/admin/users/${id}`, { token, method: 'PUT', body: JSON.stringify(data) }),
  bulkImportUsers: (token: string, users: any[]) =>
    apiFetch('/api/learning/admin/users/bulk-import', { token, method: 'POST', body: JSON.stringify({ users }) }),
  tenants: (token: string) =>
    apiFetch<{ data: any[] }>('/api/learning/admin/tenants', { token }),
  courseAnalytics: (token: string, courseId: string) =>
    apiFetch(`/api/learning/admin/courses/${courseId}/analytics`, { token }),
  pathsAnalytics: (token: string) =>
    apiFetch('/api/learning/admin/paths/analytics', { token }),
  engagement: (token: string) =>
    apiFetch('/api/learning/admin/engagement', { token }),
  exportReport: (token: string, params?: { courseId?: string; pathId?: string; status?: string }) =>
    apiFetch('/api/learning/admin/reports/export', { token, params }),
  exportExcel: (token: string, params?: { courseId?: string; status?: string }) =>
    `/api/learning/admin/reports/excel?${new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v) as [string, string][]).toString()}`,
  tenantsCompare: (token: string) =>
    apiFetch<{ success: boolean; data: any[] }>('/api/learning/admin/tenants/compare', { token }),
};

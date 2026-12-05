// ============================================================================
// Topnet Solutions Academy — Component Test: AdminDashboardContent
// Hub of section cards (/admin) and sub-pages (/admin?section=…)
// ============================================================================
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminDashboardContent from '@/app/admin/AdminDashboardContent';
import { adminApi } from '@/lib/api';

const push = vi.fn();
window.scrollTo = vi.fn() as any;
let search = '';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => '/admin',
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { firstName: 'Admin', lastName: 'Continental', role: 'admin_continental', tenantLevel: 'continental' },
    token: 'test-token',
  }),
}));

// Mock APIs
vi.mock('@/lib/api', () => ({
  adminApi: {
    overview: vi.fn().mockResolvedValue({
      data: {
        users: 1250, users_active: 1200, users_month: 30, courses: 14, courses_published: 12, courses_draft: 2,
        orders: 9, orders_awaiting: 3, sessions_live: 0, completion_rate: 64,
        revenue_month: 150000, revenue_currency: 'XAF',
      },
    }),
    users: vi.fn().mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } }),
    updateUser: vi.fn().mockResolvedValue({ data: { id: 'u1' } }),
  },
  courseApi: {
    list: vi.fn().mockResolvedValue({ data: [] }),
    delete: vi.fn().mockResolvedValue({ success: true }),
  },
  liveApi: {
    sessions: vi.fn().mockResolvedValue({ data: [] }),
  },
  assessmentApi: {},
  cartApi: {},
}));

// Mock react-hot-toast
vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

// Mock lazy components
vi.mock('@/app/admin/_components/lazy', () => ({
  CourseFormModal: () => null,
  PlanSessionModal: () => null,
  UserFormModal: () => null,
  BulkUserImportModal: () => null,
  CourseAnalytics: () => null,
  CategoryManager: () => null,
  PathManager: () => null,
  QuizBuilder: () => null,
  AnalyticsDashboard: () => null,
  TenantComparison: () => null,
  CertificateManager: () => null,
  OrderManager: () => <div>order-manager</div>,
  PaymentSettings: () => null,
}));

describe('AdminDashboardContent', () => {
  beforeEach(() => {
    search = '';
    push.mockClear();
  });

  it('renders the hub with one card per section', async () => {
    render(<AdminDashboardContent />);
    for (const title of ['Catégories', 'Cours', 'Parcours', 'Quiz', 'Utilisateurs', 'Certificats', 'Commandes', 'Paiements', 'Analytique', 'Tenants']) {
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText('Sessions Live')).not.toBeInTheDocument(); // live classes disabled
  });

  it('shows the overview figures', async () => {
    render(<AdminDashboardContent />);
    await waitFor(() => {
      expect(document.body.textContent || '').toMatch(/1[\s  ,.]?250/);
    });
    expect(document.body.textContent).toContain('64%');
  });

  it('flags orders waiting for validation', async () => {
    render(<AdminDashboardContent />);
    fireEvent.click(await screen.findByRole('button', { name: /commandes? à valider/ }));
    expect(push).toHaveBeenCalledWith('/admin?section=orders', { scroll: false });
  });

  it('opens a section when its card is clicked', async () => {
    render(<AdminDashboardContent />);
    fireEvent.click(screen.getAllByRole('button', { name: /Utilisateurs/ })[0]);
    expect(push).toHaveBeenCalledWith('/admin?section=users', { scroll: false });
  });

  it('renders a section sub-page with a back button', async () => {
    search = 'section=users';
    render(<AdminDashboardContent />);
    await waitFor(() => expect(adminApi.users).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: 'Utilisateurs' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByText('Administration')[0]);
    expect(push).toHaveBeenCalledWith('/admin', { scroll: false });
  });

  it('falls back to the hub for an unknown section', async () => {
    search = 'section=nope';
    render(<AdminDashboardContent />);
    expect(screen.getAllByText('Commandes').length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: 'Commandes' })).not.toBeInTheDocument();
  });
});

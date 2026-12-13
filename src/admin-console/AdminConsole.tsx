import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LayoutDashboard, ClipboardList, Wallet, Users, Trash2, Download, RefreshCw, Search, Loader2, LogOut, Package, Tags, BadgeCheck, Check, X, Settings as SettingsIcon, Eye, EyeOff } from 'lucide-react';
import { useQuote } from '../context/QuoteContext';
import { getSupabaseAccessToken } from '../lib/supabase';
import { ORDER_STATUS_LIST, PAYMENT_STATUS_LIST, getOrderStatusMeta, getPaymentStatusMeta } from '../lib/orderStatus';
import { QuoteRequest, QuoteStatus, PaymentStatus, Product } from '../types';
import { getPaginatedProducts, supabase } from '../lib/supabase';

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  run: () => void;
}

type Tab = 'home' | 'orders' | 'products' | 'categories' | 'wholesale' | 'financials' | 'users' | 'settings';

interface WholesaleApp {
  id: string;
  user_id?: string | null;
  company_legal_name: string;
  trading_name?: string | null;
  rgd_number: string;
  tin_number: string;
  contact_person: string;
  job_title: string;
  email: string;
  phone: string;
  business_address: string;
  business_type: string;
  estimated_monthly_volume?: string | null;
  trade_credit_requested?: string | null;
  status: 'submitted' | 'under_review' | 'approved' | 'rejected';
  review_notes?: string | null;
  submitted_at?: string;
}

interface AdminCategory {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  subcategories?: { id: string; name: string }[];
}

interface AdminUser {
  id: string;
  full_name?: string;
  email?: string;
  phone?: string;
  company_name?: string;
  role?: string;
  is_admin: boolean;
  is_wholesale_verified: boolean;
  created_at?: string;
}

const NAV: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'home', label: 'Home', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders & RFQs', icon: ClipboardList },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: Tags },
  { id: 'wholesale', label: 'Wholesale Applications', icon: BadgeCheck },
  { id: 'financials', label: 'Financials', icon: Wallet },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

const ghs = (n: number) => `GH₵ ${(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function adminFetch(path: string, init: RequestInit = {}) {
  const token = await getSupabaseAccessToken();
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (init.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export default function AdminConsole() {
  const { currentUser, showToast, navigateTo, logout } = useQuote();
  const [tab, setTab] = useState<Tab>('home');
  const [orders, setOrders] = useState<QuoteRequest[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [applications, setApplications] = useState<WholesaleApp[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const requestConfirm = (opts: Omit<ConfirmState, 'run'>, run: () => void) => setConfirmState({ ...opts, run });
  const acceptConfirm = () => {
    const s = confirmState;
    setConfirmState(null);
    s?.run();
  };
  const [productCount, setProductCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [o, u, c] = await Promise.all([
        adminFetch('/api/admin/orders'),
        adminFetch('/api/admin/users'),
        adminFetch('/api/admin/categories'),
      ]);
      const wa = await adminFetch('/api/admin/wholesale-applications').catch(() => ({ applications: [] }));
      setApplications(wa.applications || []);
      setOrders(o.orders || []);
      setUsers(u.users || []);
      setCategories(c.categories || []);
      try {
        const pc = await getPaginatedProducts({ page: 1, limit: 1 } as any);
        setProductCount(pc.total || 0);
      } catch {
        setProductCount(null);
      }
    } catch (err: any) {
      setLoadError(err.message || 'Could not load admin data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Optimistic helper: show the change now, run the request, undo it if the request fails.
  const optimistic = async (
    apply: () => void,
    rollback: () => void,
    request: () => Promise<any>,
    okMessage: string | null,
    onSuccess?: (data: any) => void
  ) => {
    apply();
    try {
      const data = await request();
      if (onSuccess) onSuccess(data);
      if (okMessage) showToast(okMessage, 'success');
      return true;
    } catch (err: any) {
      rollback();
      showToast(err?.message || 'Something went wrong. The change was undone.', 'warning');
      return false;
    }
  };

  const updateOrder = (id: string, body: Record<string, string>) => {
    const prev = orders.find((o) => o.id === id);
    if (!prev) return;
    const patch: Partial<QuoteRequest> = {};
    if (body.status) {
      patch.status = body.status as QuoteStatus;
      if (body.status === 'paid') patch.paymentStatus = 'paid';
    }
    if (body.paymentStatus) patch.paymentStatus = body.paymentStatus as PaymentStatus;
    if (body.amountPaid !== undefined) {
      const amt = Number(body.amountPaid);
      patch.amountPaid = amt;
      patch.paymentStatus = amt >= (prev.estimatedTotal || 0) - 0.005 ? 'paid' : amt > 0 ? 'partial' : 'unpaid';
    }
    if (body.adminNote !== undefined) patch.adminNote = body.adminNote;
    if (body.assignedEngineer !== undefined) patch.assignedEngineer = body.assignedEngineer;
    const okMessage = body.status || body.paymentStatus || body.amountPaid !== undefined ? null : 'Saved';
    optimistic(
      () => setOrders((list) => list.map((o) => (o.id === id ? { ...o, ...patch } : o))),
      () => setOrders((list) => list.map((o) => (o.id === id ? prev : o))),
      () =>
        adminFetch(`/api/admin/orders/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        }),
      okMessage,
      (data) => {
        if (data?.order) setOrders((list) => list.map((o) => (o.id === id ? data.order : o)));
        if (body.status || body.paymentStatus || body.amountPaid !== undefined) showToast(`Order ${prev.referenceNumber} updated`, 'success');
      }
    );
  };

  const updateApplication = (id: string, status: string, reviewNotes?: string) => {
    const prev = applications.find((a) => a.id === id);
    if (!prev) return;
    optimistic(
      () =>
        setApplications((list) =>
          list.map((a) => (a.id === id ? { ...a, status: status as WholesaleApp['status'], review_notes: reviewNotes ?? a.review_notes } : a))
        ),
      () => setApplications((list) => list.map((a) => (a.id === id ? prev : a))),
      () =>
        adminFetch(`/api/admin/wholesale-applications/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ status, reviewNotes }),
        }),
      `Application marked ${status.replace('_', ' ')}`,
      (data) => {
        if (data?.application) setApplications((list) => list.map((a) => (a.id === id ? data.application : a)));
        if (status === 'approved') loadAll();
      }
    );
  };

  const setWholesale = (u: AdminUser, verified: boolean) => {
    optimistic(
      () => setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, is_wholesale_verified: verified } : x))),
      () => setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, is_wholesale_verified: !verified } : x))),
      () =>
        adminFetch(`/api/admin/users/${encodeURIComponent(u.id)}/wholesale`, {
          method: 'PATCH',
          body: JSON.stringify({ verified }),
        }),
      `${u.full_name || u.email} ${verified ? 'verified for wholesale' : 'wholesale access removed'}`
    );
  };

  const setRole = (u: AdminUser, role: 'admin' | 'retail') => {
    const name = u.full_name || u.email || 'this user';
    requestConfirm(
      role === 'admin'
        ? { title: 'Make admin?', message: `${name} will get full admin access.`, confirmLabel: 'Make admin' }
        : { title: 'Remove admin access?', message: `${name} will lose admin access.`, confirmLabel: 'Remove access', danger: true },
      () =>
        optimistic(
          () => setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, is_admin: role === 'admin', role } : x))),
          () => setUsers((list) => list.map((x) => (x.id === u.id ? u : x))),
          () => adminFetch('/api/admin/set-role', { method: 'POST', body: JSON.stringify({ userId: u.id, role }) }),
          'Role updated'
        )
    );
  };

  const deleteOrder = (order: QuoteRequest) =>
    requestConfirm(
      { title: 'Delete order?', message: `${order.referenceNumber} and its items will be permanently removed.`, confirmLabel: 'Delete', danger: true },
      () => {
        const index = orders.findIndex((o) => o.id === order.id);
        optimistic(
          () => setOrders((list) => list.filter((o) => o.id !== order.id)),
          () =>
            setOrders((list) => {
              const copy = [...list];
              copy.splice(Math.max(0, index), 0, order);
              return copy;
            }),
          () => adminFetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, { method: 'DELETE' }),
          `Order ${order.referenceNumber} deleted`
        );
      }
    );

  const stats = useMemo(() => {
    const active = orders.filter((o) => o.status !== 'cancelled');
    const paid = active.filter((o) => o.paymentStatus === 'paid');
    const unpaid = active.filter((o) => o.paymentStatus !== 'paid');
    return {
      total: orders.length,
      pending: orders.filter((o) => o.status === 'pending_review').length,
      dispatchPending: active.filter((o) => o.status === 'confirmed' || o.status === 'approved' || o.status === 'paid' || o.status === 'processing').length,
      revenuePaid: paid.reduce((s, o) => s + (o.estimatedTotal || 0), 0),
      outstanding: unpaid.reduce((s, o) => s + (o.estimatedTotal || 0), 0),
      paidCount: paid.length,
      unpaidCount: unpaid.length,
    };
  }, [orders]);

  const exportCsv = () => {
    const header = ['Reference', 'Date', 'Customer', 'Company', 'Phone', 'Email', 'Total', 'Status', 'Payment', 'Delivery'];
    const rows = orders.map((o) => [
      o.referenceNumber,
      new Date(o.createdAt).toISOString(),
      o.contactName,
      o.companyName,
      o.phone,
      o.email,
      (o.estimatedTotal || 0).toFixed(2),
      getOrderStatusMeta(o.status).label,
      getPaymentStatusMeta(o.paymentStatus).label,
      o.jobsiteAddress,
    ]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `fertile-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F6FA] text-slate-900 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="md:w-60 shrink-0 bg-white border-b md:border-b-0 md:border-r border-slate-200 flex md:flex-col md:sticky md:top-0 md:h-[100dvh]">
        <div className="hidden md:flex items-center gap-2.5 px-5 h-16">
          <span className="w-8 h-8 rounded-lg bg-[#002D5B] text-amber-400 font-black flex items-center justify-center">F</span>
          <div className="leading-tight">
            <div className="font-bold text-slate-900">Fertile</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Admin console</div>
          </div>
        </div>
        <nav className="flex md:flex-col gap-1 p-2 md:p-3 overflow-x-auto md:overflow-y-auto flex-1 min-h-0">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
                  active ? 'bg-[#002D5B]/8 text-[#002D5B] font-semibold' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#002D5B]' : 'text-slate-400'}`} />
                {item.label}
                {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-amber-500" />}
              </button>
            );
          })}
        </nav>
        <div className="hidden md:block p-3 space-y-3">
          <div className="rounded-xl bg-[#002D5B] p-4 text-white">
            <div className="text-sm font-semibold">Signed in</div>
            <div className="text-xs text-blue-100/80 truncate mt-0.5">{currentUser?.email || 'Admin'}</div>
            <button onClick={() => navigateTo('catalog')} className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400">
              <LogOut className="w-3.5 h-3.5" /> Back to store
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 min-w-0">
        <div className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-200 px-4 md:px-8 h-16 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-slate-900 truncate">{NAV.find((n) => n.id === tab)?.label}</h1>
            <p className="text-xs text-slate-500 truncate">Fertile Business · live data</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={exportCsv}
              disabled={orders.length === 0}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> Export orders
            </button>
            <button
              onClick={loadAll}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#002D5B] hover:bg-[#001f3f] rounded-lg disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        <main className="p-4 md:p-8 space-y-6">
        <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="space-y-6">
        {loadError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg p-3">{loadError}</div>
        )}

        {loading && orders.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading admin data…
          </div>
        ) : tab === 'home' ? (
          <HomeView
            stats={stats}
            orders={orders}
            onOpenOrders={() => setTab('orders')}
            productCount={productCount}
            categoryCount={categories.length}
            userCount={users.length}
            pendingApplications={applications.filter((a) => a.status === 'submitted' || a.status === 'under_review').length}
          />
        ) : tab === 'orders' ? (
          <OrdersView orders={orders} busyId={busyId} onUpdate={updateOrder} onDelete={deleteOrder} onExport={exportCsv} />
        ) : tab === 'settings' ? (
          <SettingsView currentUser={currentUser} onSignOut={() => { logout(); navigateTo('catalog'); }} onNotify={showToast} />
        ) : tab === 'wholesale' ? (
          <WholesaleView apps={applications} busyId={busyId} onUpdate={updateApplication} />
        ) : tab === 'products' ? (
          <ProductsView onNotify={showToast} categories={categories} onReload={loadAll} onConfirm={requestConfirm} />
        ) : tab === 'categories' ? (
          <CategoriesView categories={categories} setCategories={setCategories} onNotify={showToast} onReload={loadAll} onConfirm={requestConfirm} />
        ) : tab === 'financials' ? (
          <FinancialsView orders={orders} stats={stats} />
        ) : (
          <UsersView users={users} busyId={busyId} onWholesale={setWholesale} onRole={setRole} />
        )}
        </motion.div>
        </AnimatePresence>
        </main>
      </div>
      <ConfirmDialog state={confirmState} onCancel={() => setConfirmState(null)} onConfirm={acceptConfirm} />
    </div>
  );
}

function KpiCard({ title, value, hint, icon: Icon, tone }: { title: string; value: string; hint: string; icon: React.ElementType; tone: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-600">{title}</span>
        <span className={`w-7 h-7 rounded-md flex items-center justify-center ${tone}`}>
          <Icon className="w-3.5 h-3.5" />
        </span>
      </div>
      <div className="text-2xl font-bold text-slate-900 tabular-nums mt-3">{value}</div>
      <div className="text-xs text-slate-500 mt-1">{hint}</div>
    </div>
  );
}

function Panel({ title, action, children, className = '' }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bg-white rounded-xl border border-slate-200 shadow-2xs p-4 ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

// Orders per day and their value for the last 30 days, computed from the real order list.
function dailySeries(orders: QuoteRequest[], days = 30) {
  const buckets: { label: string; count: number; value: number }[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    buckets.push({ label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), count: 0, value: 0 });
  }
  const start = new Date(today);
  start.setDate(today.getDate() - (days - 1));
  orders.forEach((o) => {
    const d = new Date(o.createdAt);
    d.setHours(0, 0, 0, 0);
    const idx = Math.round((+d - +start) / 86400000);
    if (idx >= 0 && idx < days) {
      buckets[idx].count += 1;
      buckets[idx].value += o.estimatedTotal || 0;
    }
  });
  return buckets;
}

function OrdersAreaChart({ data }: { data: { label: string; count: number; value: number }[] }) {
  const W = 640;
  const H = 220;
  const pad = { t: 12, r: 8, b: 24, l: 44 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const x = (i: number) => pad.l + (i / Math.max(1, data.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const line = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(data.length - 1).toFixed(1)},${H - pad.b} L${x(0).toFixed(1)},${H - pad.b} Z`;
  const ticks = [0, 0.5, 1].map((t) => max * t);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-56" role="img" aria-label="Order value over the last 30 days">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeDasharray="3 4" />
          <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" className="fill-slate-400" fontSize="10">
            {t >= 1000 ? `${Math.round(t / 1000)}k` : Math.round(t)}
          </text>
        </g>
      ))}
      <path d={area} fill="#002D5B" fillOpacity="0.08" />
      <path d={line} fill="none" stroke="#002D5B" strokeWidth="2" strokeLinejoin="round" />
      {data.map((d, i) =>
        d.value > 0 ? <circle key={i} cx={x(i)} cy={y(d.value)} r="3" fill="#F59E0B"><title>{`${d.label}: ${ghs(d.value)} (${d.count} orders)`}</title></circle> : null
      )}
      {data.map((d, i) =>
        i % 5 === 0 || i === data.length - 1 ? (
          <text key={`l${i}`} x={x(i)} y={H - 6} textAnchor="middle" className="fill-slate-400" fontSize="10">{d.label}</text>
        ) : null
      )}
    </svg>
  );
}

function HomeView({
  stats,
  orders,
  onOpenOrders,
  productCount,
  categoryCount,
  userCount,
  pendingApplications,
}: {
  stats: any;
  orders: QuoteRequest[];
  onOpenOrders: () => void;
  productCount: number | null;
  categoryCount: number;
  userCount: number;
  pendingApplications: number;
}) {
  const recent = [...orders].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 6);
  const series = useMemo(() => dailySeries(orders), [orders]);
  const monthValue = series.reduce((s, d) => s + d.value, 0);
  const monthCount = series.reduce((s, d) => s + d.count, 0);
  const byStatus = ORDER_STATUS_LIST.map((s) => ({
    label: s.label,
    count: orders.filter((o) => o.status === s.value).length,
  })).filter((s) => s.count > 0);
  const maxStatus = Math.max(1, ...byStatus.map((s) => s.count));
  const retail = orders.filter((o) => o.userMode !== 'wholesale').length;
  const wholesale = orders.length - retail;
  const paidPct = orders.length ? Math.round((stats.paidCount / orders.length) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard title="Total orders" value={String(stats.total)} hint={`${stats.pending} awaiting confirmation`} icon={ClipboardList} tone="bg-blue-50 text-blue-700" />
        <KpiCard title="Ready to fulfil" value={String(stats.dispatchPending)} hint="Confirmed or paid, not yet dispatched" icon={Package} tone="bg-amber-50 text-amber-700" />
        <KpiCard title="Paid revenue" value={ghs(stats.revenuePaid)} hint={`${stats.paidCount} paid orders`} icon={Wallet} tone="bg-emerald-50 text-emerald-700" />
        <KpiCard title="Outstanding" value={ghs(stats.outstanding)} hint={`${stats.unpaidCount} unpaid orders`} icon={BadgeCheck} tone="bg-rose-50 text-rose-700" />
        <KpiCard title="Products in catalog" value={productCount === null ? '—' : productCount.toLocaleString()} hint="Live database catalog" icon={Package} tone="bg-indigo-50 text-indigo-700" />
        <KpiCard title="Categories" value={String(categoryCount)} hint="Top-level categories" icon={Tags} tone="bg-slate-100 text-slate-700" />
        <KpiCard title="Users" value={String(userCount)} hint="Registered accounts" icon={Users} tone="bg-sky-50 text-sky-700" />
        <KpiCard title="Wholesale applications" value={String(pendingApplications)} hint="Waiting for review" icon={BadgeCheck} tone="bg-violet-50 text-violet-700" />
      </div>

      <div className="grid xl:grid-cols-3 gap-4">
        <Panel
          title="Order value, last 30 days"
          className="xl:col-span-2"
          action={<span className="text-xs text-slate-500">{monthCount} orders · {ghs(monthValue)}</span>}
        >
          <OrdersAreaChart data={series} />
        </Panel>

        <div className="space-y-4">
          <Panel title="Orders by status">
            {byStatus.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No orders yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {byStatus.map((s) => (
                  <li key={s.label}>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>{s.label}</span>
                      <span className="font-semibold tabular-nums">{s.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${(s.count / maxStatus) * 100}%` }}
                        transition={{ duration: 0.5 }}
                        className="h-full rounded-full bg-[#002D5B]"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Buyers">
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xl font-bold tabular-nums">{retail}</div>
                <div className="text-xs text-slate-500">Retail orders</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xl font-bold tabular-nums">{wholesale}</div>
                <div className="text-xs text-slate-500">Wholesale orders</div>
              </div>
            </div>
            <div className="mt-4">
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Orders paid</span>
                <span className="font-semibold">{paidPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <motion.div initial={{ width: 0 }} animate={{ width: `${paidPct}%` }} transition={{ duration: 0.6 }} className="h-full rounded-full bg-emerald-500" />
              </div>
            </div>
          </Panel>
        </div>
      </div>

      <Panel
        title="Recent orders"
        action={<button onClick={onOpenOrders} className="text-xs font-semibold text-[#002D5B] hover:underline">View all</button>}
      >
        {recent.length === 0 ? (
          <p className="py-6 text-sm text-slate-500 text-center">No orders yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                  <th className="py-2 font-medium">Reference</th>
                  <th className="py-2 font-medium">Customer</th>
                  <th className="py-2 font-medium">Date</th>
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((o) => {
                  const s = getOrderStatusMeta(o.status);
                  return (
                    <tr key={o.id} className="border-b border-slate-100 last:border-0">
                      <td className="py-2.5 font-semibold text-slate-900">{o.referenceNumber}</td>
                      <td className="py-2.5 text-slate-700 truncate max-w-[200px]">{o.companyName || o.contactName}</td>
                      <td className="py-2.5 text-slate-500">{new Date(o.createdAt).toLocaleDateString()}</td>
                      <td className="py-2.5"><span className={`px-2 py-0.5 rounded text-[11px] font-bold ${s.badgeClass}`}>{s.label}</span></td>
                      <td className="py-2.5 text-right font-semibold tabular-nums">{ghs(o.estimatedTotal)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function OrdersView({
  orders,
  busyId,
  onUpdate,
  onDelete,
  onExport,
}: {
  orders: QuoteRequest[];
  busyId: string | null;
  onUpdate: (id: string, body: Record<string, string>) => void;
  onDelete: (o: QuoteRequest) => void;
  onExport: () => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return [o.referenceNumber, o.contactName, o.companyName, o.phone, o.email].some((v) =>
        (v || '').toLowerCase().includes(q)
      );
    });
  }, [orders, query, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reference, customer, company, phone or email"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#002D5B]/30"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All statuses ({orders.length})</option>
          {ORDER_STATUS_LIST.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <button onClick={onExport} className="flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold bg-white border border-slate-200 rounded-lg hover:bg-slate-50">
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="text-left font-semibold px-4 py-2.5">Reference</th>
              <th className="text-left font-semibold px-4 py-2.5">Customer</th>
              <th className="text-right font-semibold px-4 py-2.5">Total</th>
              <th className="text-left font-semibold px-4 py-2.5">Status</th>
              <th className="text-left font-semibold px-4 py-2.5">Payment</th>
              <th className="text-right font-semibold px-4 py-2.5">Actions</th>
            </tr>
          </thead>
          {filtered.length === 0 && (
            <tbody>
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">No orders match these filters.</td>
              </tr>
            </tbody>
          )}
          <AnimatePresence initial={false}>
            {filtered.map((o) => {
              const busy = busyId === o.id;
              const open = openId === o.id;
              const sMeta = getOrderStatusMeta(o.status);
              const pMeta = getPaymentStatusMeta(o.paymentStatus);
              return (
                <motion.tbody
                  key={o.id}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.22 }}
                  className="divide-y divide-slate-100 border-b border-slate-100 last:border-b-0"
                >
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <button onClick={() => setOpenId(open ? null : o.id)} className="text-left">
                        <div className="font-semibold text-slate-900">{o.referenceNumber}</div>
                        <div className="text-xs text-slate-500">{new Date(o.createdAt).toLocaleDateString()}</div>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{o.contactName}</div>
                      <div className="text-xs text-slate-500">{o.companyName || o.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{ghs(o.estimatedTotal)}</td>
                    <td className="px-4 py-3">
                      <select
                        disabled={busy}
                        value={o.status}
                        onChange={(e) => onUpdate(o.id, { status: e.target.value as QuoteStatus })}
                        className={`px-2 py-1 text-xs font-semibold rounded border disabled:opacity-60 ${sMeta.badgeClass}`}
                      >
                        {ORDER_STATUS_LIST.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <PaymentCell order={o} busy={busy} onUpdate={onUpdate} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => onDelete(o)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        {busy ? 'Working…' : 'Delete'}
                      </button>
                    </td>
                  </tr>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.tr
                        key="details"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="bg-slate-50"
                      >
                        <td colSpan={6} className="px-4 py-4">
                          <div className="grid md:grid-cols-3 gap-4 text-xs">
                            <div className="space-y-1">
                              <div className="font-semibold text-slate-500 uppercase tracking-wide">Customer</div>
                              <div>{o.contactName}{o.companyName ? ` · ${o.companyName}` : ''}</div>
                              <div>{o.phone}</div>
                              {o.email && !o.email.endsWith('no-email@fertilebusiness.com') && <div>{o.email}</div>}
                            </div>
                            <div className="space-y-1">
                              <div className="font-semibold text-slate-500 uppercase tracking-wide">Delivery</div>
                              <div>{o.jobsiteAddress}{o.city ? `, ${o.city}` : ''}</div>
                              <div>Terms: {o.paymentTermsRequested}</div>
                              {o.specialInstructions && <div className="text-amber-900">Note: {o.specialInstructions}</div>}
                            </div>
                            <div className="space-y-1">
                              <div className="font-semibold text-slate-500 uppercase tracking-wide">Items ({o.items.length})</div>
                              {o.items.map((it, i) => (
                                <div key={i} className="flex justify-between gap-2">
                                  <span className="truncate">{it.product.name} × {it.quantity}</span>
                                  <span className="tabular-nums">{ghs(it.quantity * it.unitPrice)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <OrderNotes order={o} busy={busy} onSave={(body) => onUpdate(o.id, body)} />
                        </td>
                      </motion.tr>
                    )}
                  </AnimatePresence>
                </motion.tbody>
              );
            })}
          </AnimatePresence>
        </table>
      </div>
    </div>
  );
}

function Card({ title, value, hint }: { title: string; value: string; hint?: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
      <div className="text-xs font-medium text-slate-600">{title}</div>
      <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{value}</div>
      {hint && <div className="text-xs text-slate-500 mt-1">{hint}</div>}
    </div>
  );
}

function FinancialsView({ orders, stats }: { orders: QuoteRequest[]; stats: any }) {
  const byPayment = PAYMENT_STATUS_LIST.map((p) => {
    const list = orders.filter((o) => (o.paymentStatus || 'unpaid') === p.value && o.status !== 'cancelled');
    return { ...p, count: list.length, value: list.reduce((s, o) => s + (o.estimatedTotal || 0), 0) };
  });
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Card title="Paid revenue" value={ghs(stats.revenuePaid)} hint={`${stats.paidCount} orders`} />
        <Card title="Outstanding" value={ghs(stats.outstanding)} hint={`${stats.unpaidCount} orders`} />
        <Card title="Cancelled" value={String(orders.filter((o) => o.status === 'cancelled').length)} hint="Excluded from totals" />
        <Card title="Delivered" value={String(orders.filter((o) => o.status === 'delivered').length)} hint="Completed orders" />
      </div>
      <section className="bg-white rounded-xl border border-slate-200 shadow-2xs">
        <div className="px-4 py-3 border-b border-slate-200 font-semibold">By payment status</div>
        <ul className="divide-y divide-slate-100">
          {byPayment.map((p) => (
            <li key={p.value} className="flex items-center justify-between px-4 py-3 text-sm">
              <span className={`px-2 py-0.5 rounded text-xs font-semibold ${p.className}`}>{p.label}</span>
              <span className="text-slate-500 tabular-nums">{p.count} orders</span>
              <span className="font-semibold tabular-nums">{ghs(p.value)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function UsersView({
  users,
  busyId,
  onWholesale,
  onRole,
}: {
  users: AdminUser[];
  busyId: string | null;
  onWholesale: (u: AdminUser, verified: boolean) => void;
  onRole: (u: AdminUser, role: 'admin' | 'retail') => void;
}) {
  const [query, setQuery] = useState('');
  const filtered = users.filter((u) =>
    [u.full_name, u.email, u.company_name, u.phone].some((v) => (v || '').toLowerCase().includes(query.trim().toLowerCase()))
  );
  return (
    <div className="space-y-4">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search name, email, company or phone"
        className="w-full max-w-md px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#002D5B]/30"
      />
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="text-left font-semibold px-4 py-2.5">Name</th>
              <th className="text-left font-semibold px-4 py-2.5">Company</th>
              <th className="text-left font-semibold px-4 py-2.5">Contact</th>
              <th className="text-left font-semibold px-4 py-2.5">Access</th>
              <th className="text-right font-semibold px-4 py-2.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((u) => {
              const busy = busyId === u.id;
              return (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-medium text-slate-900">{u.full_name || '—'}</td>
                  <td className="px-4 py-3 text-slate-600">{u.company_name || '—'}</td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{u.email || '—'}</div>
                    <div className="text-xs text-slate-500">{u.phone || ''}</div>
                  </td>
                  <td className="px-4 py-3 space-x-1">
                    {u.is_admin && <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-purple-100 text-purple-900">Admin</span>}
                    {u.is_wholesale_verified && <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-900">Wholesale</span>}
                    {!u.is_admin && !u.is_wholesale_verified && <span className="px-2 py-0.5 rounded text-[11px] bg-slate-100 text-slate-600">Retail</span>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                    <button disabled={busy} onClick={() => onWholesale(u, !u.is_wholesale_verified)} className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40">
                      {u.is_wholesale_verified ? 'Remove wholesale' : 'Verify wholesale'}
                    </button>
                    <button disabled={busy} onClick={() => onRole(u, u.is_admin ? 'retail' : 'admin')} className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40">
                      {u.is_admin ? 'Remove admin' : 'Make admin'}
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">No users match.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const emptyProduct = {
  id: '', sku: '', name: '', brand: '', category: '', subcategory: '',
  retailPrice: 0, wholesalePrice: 0, wholesaleMoq: 1, inventoryCount: 0,
  depotLocation: '', image: '', shortDescription: '', fullDescription: '',
};

function ConfirmDialog({
  state,
  onCancel,
  onConfirm,
}: {
  state: ConfirmState | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AnimatePresence>
      {state && (
        <motion.div
          key="confirm-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCancel}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.18 }}
          >
            <h3 className="font-semibold text-slate-900">{state.title}</h3>
            <p className="text-sm text-slate-600">{state.message}</p>
            <div className="flex justify-end gap-2">
              <button onClick={onCancel} className="px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
                Cancel
              </button>
              <button
                onClick={onConfirm}
                className={`px-3 py-2 text-sm font-semibold text-white rounded-lg ${
                  state.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#002D5B] hover:bg-[#001f3f]'
                }`}
              >
                {state.confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PasswordInput({ value, onChange, autoComplete }: { value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 pr-10 text-sm border border-slate-300 rounded-lg"
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

function ButtonSpinner({ show }: { show: boolean }) {
  return show ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null;
}


function ProductsView({
  onNotify,
  categories,
  onReload,
  onConfirm,
}: {
  onNotify: (m: string, t?: 'success' | 'info' | 'warning') => void;
  categories: AdminCategory[];
  onReload: () => void;
  onConfirm: (opts: Omit<ConfirmState, 'run'>, run: () => void) => void;
}) {
  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [draft, setDraft] = useState<any | null>(null);
  const pageSize = 25;

  const load = async (p = page, q = query) => {
    setLoading(true);
    try {
      const res = await getPaginatedProducts({ page: p, limit: pageSize, search: q.trim() || undefined } as any);
      setItems(res.data || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      onNotify(err?.message || 'Could not load products', 'warning');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(page, query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const saveProduct = async () => {
    if (!draft) return;
    if (!draft.sku.trim() || !draft.name.trim()) {
      onNotify('SKU and name are required', 'warning');
      return;
    }
    const payload = {
      ...draft,
      sku: draft.sku.trim(),
      name: draft.name.trim(),
      retailPrice: Number(draft.retailPrice) || 0,
      wholesalePrice: Number(draft.wholesalePrice) || 0,
      wholesaleMoq: Number(draft.wholesaleMoq) || 1,
      inventoryCount: Number(draft.inventoryCount) || 0,
      galleryImages: draft.galleryImages || [],
    };
    const isNew = !draft.id;
    const tempId = `tmp-${Date.now()}`;
    const previous = items;
    const optimisticRow = { ...payload, id: isNew ? tempId : draft.id } as Product;
    setDraft(null);
    setItems((list) =>
      isNew ? [optimisticRow, ...list] : list.map((x) => (x.id === optimisticRow.id ? { ...x, ...optimisticRow } : x))
    );
    try {
      await adminFetch('/api/admin/product/save', { method: 'POST', body: JSON.stringify({ product: payload }) });
      onNotify(`${payload.name} saved`, 'success');
      onReload();
      load(page, query);
    } catch (err: any) {
      setItems(previous);
      setDraft(payload);
      onNotify(err.message || 'Save failed. Your changes are still in the form.', 'warning');
    }
  };

  const remove = (p: Product) =>
    onConfirm(
      { title: 'Delete product?', message: `${p.name} (${p.sku}) will be removed. This cannot be undone.`, confirmLabel: 'Delete', danger: true },
      async () => {
        const index = items.findIndex((x) => x.id === p.id);
        setItems((prev) => prev.filter((x) => x.id !== p.id));
        setTotal((t) => Math.max(0, t - 1));
        try {
          await adminFetch('/api/admin/product/delete', { method: 'POST', body: JSON.stringify({ id: p.id }) });
          onNotify(`${p.name} deleted`, 'success');
        } catch (err: any) {
          setItems((prev) => {
            const copy = [...prev];
            copy.splice(Math.max(0, index), 0, p);
            return copy;
          });
          setTotal((t) => t + 1);
          onNotify(err.message || 'Delete failed. The product was put back.', 'warning');
        }
      }
    );

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const subOptions = categories.find((c) => c.name === draft?.category)?.subcategories || [];
  const field = (label: string, key: string, type = 'text') => (
    <label className="text-xs text-slate-600 space-y-1">
      <span className="font-semibold">{label}</span>
      <input
        type={type}
        value={draft?.[key] ?? ''}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#002D5B]/30"
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <form onSubmit={(e) => { e.preventDefault(); setPage(1); load(1, query); }} className="relative max-w-md flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or SKU"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#002D5B]/30"
          />
        </form>
        <button
          onClick={() => setDraft({ ...emptyProduct })}
          className="px-4 py-2 text-sm font-semibold text-white bg-[#002D5B] hover:bg-[#001f3f] rounded-lg"
        >
          + Add product
        </button>
      </div>

      <AnimatePresence initial={false}>
        {draft && (
          <motion.div
            key="product-form"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">{draft.id ? 'Edit product' : 'New product'}</h3>
                <button onClick={() => setDraft(null)} className="text-xs font-semibold text-slate-500 hover:text-slate-900">Cancel</button>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {field('SKU *', 'sku')}
                {field('Name *', 'name')}
                {field('Brand', 'brand')}
                <label className="text-xs text-slate-600 space-y-1">
                  <span className="font-semibold">Category</span>
                  <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value, subcategory: '' })} className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg">
                    <option value="">Select…</option>
                    {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                </label>
                <label className="text-xs text-slate-600 space-y-1">
                  <span className="font-semibold">Subcategory</span>
                  <select value={draft.subcategory} onChange={(e) => setDraft({ ...draft, subcategory: e.target.value })} className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg">
                    <option value="">None</option>
                    {subOptions.map((sc) => <option key={sc.id} value={sc.name}>{sc.name}</option>)}
                  </select>
                </label>
                {field('Retail price (GH₵)', 'retailPrice', 'number')}
                {field('Wholesale price (GH₵)', 'wholesalePrice', 'number')}
                {field('Wholesale MOQ', 'wholesaleMoq', 'number')}
                {field('Stock count', 'inventoryCount', 'number')}
                {field('Depot location', 'depotLocation')}
                {field('Image URL', 'image')}
              </div>
              <label className="block text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Short description</span>
                <input value={draft.shortDescription} onChange={(e) => setDraft({ ...draft, shortDescription: e.target.value })} className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg" />
              </label>
              <label className="block text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Full description</span>
                <textarea rows={3} value={draft.fullDescription} onChange={(e) => setDraft({ ...draft, fullDescription: e.target.value })} className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg" />
              </label>
              <div className="flex justify-end">
                <button onClick={saveProduct} disabled={pending !== null} className="px-4 py-2 text-sm font-semibold text-white bg-[#002D5B] hover:bg-[#001f3f] rounded-lg disabled:opacity-50 flex items-center gap-2">
                  <ButtonSpinner show={pending === 'save'} /> {pending === 'save' ? 'Saving…' : 'Save product'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="text-left font-semibold px-4 py-2.5">Product</th>
              <th className="text-left font-semibold px-4 py-2.5">Category</th>
              <th className="text-right font-semibold px-4 py-2.5">Retail</th>
              <th className="text-right font-semibold px-4 py-2.5">Wholesale</th>
              <th className="text-right font-semibold px-4 py-2.5">Stock</th>
              <th className="text-right font-semibold px-4 py-2.5">Actions</th>
            </tr>
          </thead>
          {loading && items.length === 0 && (
            <tbody><tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">Loading products…</td></tr></tbody>
          )}
          {!loading && items.length === 0 && (
            <tbody><tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No products found.</td></tr></tbody>
          )}
          <AnimatePresence initial={false}>
            {items.map((p) => (
              <motion.tbody
                key={p.id}
                layout
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22 }}
                className="divide-y divide-slate-100"
              >
                <tr className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{p.name}</div>
                    <div className="font-mono text-xs text-slate-500">{p.sku} · {p.brand}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{p.category}{p.subcategory ? ` / ${p.subcategory}` : ''}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{ghs(p.retailPrice)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{ghs(p.wholesalePrice)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{p.inventoryCount ?? 0}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => setDraft({ ...emptyProduct, ...p })} disabled={pending !== null} className="px-2.5 py-1.5 text-xs font-semibold text-[#002D5B] hover:bg-[#002D5B]/10 rounded-lg disabled:opacity-40">Edit</button>
                    <button
                      onClick={() => remove(p)}
                      disabled={pending !== null}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg disabled:opacity-50"
                    >
                      {pending === `del-${p.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      {pending === `del-${p.id}` ? 'Deleting…' : 'Delete'}
                    </button>
                  </td>
                </tr>
              </motion.tbody>
            ))}
          </AnimatePresence>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{total} products · page {page} of {pages}</span>
        <div className="flex gap-2">
          <button disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 disabled:opacity-40">Previous</button>
          <button disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  );
}

function CategoriesView({
  categories,
  setCategories,
  onNotify,
  onReload,
  onConfirm,
}: {
  categories: AdminCategory[];
  setCategories: React.Dispatch<React.SetStateAction<AdminCategory[]>>;
  onNotify: (m: string, t?: 'success' | 'info' | 'warning') => void;
  onReload: () => void;
  onConfirm: (opts: Omit<ConfirmState, 'run'>, run: () => void) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [subDrafts, setSubDrafts] = useState<Record<string, string>>({});
  const [pruning, setPruning] = useState(false);

  // Show the change at once, send the request, undo it if the request fails, then refresh from the server.
  const change = async (apply: () => void, rollback: () => void, request: () => Promise<unknown>, ok: string) => {
    apply();
    try {
      await request();
      onNotify(ok, 'success');
      onReload();
    } catch (err: any) {
      rollback();
      onNotify(err?.message || 'That did not save. The change was undone.', 'warning');
    }
  };

  const addCategory = () => {
    const n = name.trim();
    if (!n) return onNotify('Category name is required', 'warning');
    const tempId = `tmp-${Date.now()}`;
    const temp: AdminCategory = { id: tempId, name: n, slug: n.toLowerCase().replace(/[^a-z0-9]+/g, '-'), description, subcategories: [] };
    const desc = description;
    setName('');
    setDescription('');
    change(
      () => setCategories((list) => [...list, temp].sort((a, b) => a.name.localeCompare(b.name))),
      () => setCategories((list) => list.filter((c) => c.id !== tempId)),
      () => adminFetch('/api/admin/categories', { method: 'POST', body: JSON.stringify({ name: n, description: desc }) }),
      'Category added'
    );
  };

  const startEdit = (c: AdminCategory) => {
    setEditingId(c.id);
    setEditName(c.name);
    setEditDesc(c.description || '');
  };

  const saveEdit = (c: AdminCategory) => {
    const n = editName.trim();
    if (!n) return onNotify('Category name is required', 'warning');
    const newDesc = editDesc;
    setEditingId(null);
    change(
      () => setCategories((list) => list.map((x) => (x.id === c.id ? { ...x, name: n, description: newDesc } : x))),
      () => setCategories((list) => list.map((x) => (x.id === c.id ? c : x))),
      () => adminFetch(`/api/admin/categories/${c.id}`, { method: 'PUT', body: JSON.stringify({ name: n, description: newDesc }) }),
      'Category updated'
    );
  };

  const deleteCategory = (c: AdminCategory) =>
    onConfirm(
      { title: 'Delete category?', message: `"${c.name}" and its subcategories will be removed.`, confirmLabel: 'Delete', danger: true },
      () => {
        const index = categories.findIndex((x) => x.id === c.id);
        change(
          () => setCategories((list) => list.filter((x) => x.id !== c.id)),
          () =>
            setCategories((list) => {
              const copy = [...list];
              copy.splice(Math.max(0, index), 0, c);
              return copy;
            }),
          () => adminFetch(`/api/admin/categories/${c.id}`, { method: 'DELETE' }),
          'Category deleted'
        );
      }
    );

  const addSub = (c: AdminCategory) => {
    const subName = (subDrafts[c.id] || '').trim();
    if (!subName) return;
    const tempId = `tmp-${Date.now()}`;
    setSubDrafts((d) => ({ ...d, [c.id]: '' }));
    change(
      () =>
        setCategories((list) =>
          list.map((x) => (x.id === c.id ? { ...x, subcategories: [...(x.subcategories || []), { id: tempId, name: subName }] } : x))
        ),
      () =>
        setCategories((list) =>
          list.map((x) => (x.id === c.id ? { ...x, subcategories: (x.subcategories || []).filter((s) => s.id !== tempId) } : x))
        ),
      () => adminFetch(`/api/admin/categories/${c.id}/subcategories`, { method: 'POST', body: JSON.stringify({ name: subName }) }),
      'Subcategory added'
    );
  };

  const deleteSub = (c: AdminCategory, sc: { id: string; name: string }) =>
    onConfirm(
      { title: 'Delete subcategory?', message: `"${sc.name}" will be removed from ${c.name}.`, confirmLabel: 'Delete', danger: true },
      () => {
        const index = (c.subcategories || []).findIndex((s) => s.id === sc.id);
        change(
          () =>
            setCategories((list) =>
              list.map((x) => (x.id === c.id ? { ...x, subcategories: (x.subcategories || []).filter((s) => s.id !== sc.id) } : x))
            ),
          () =>
            setCategories((list) =>
              list.map((x) => {
                if (x.id !== c.id) return x;
                const subs = [...(x.subcategories || [])];
                subs.splice(Math.max(0, index), 0, sc);
                return { ...x, subcategories: subs };
              })
            ),
          () => adminFetch(`/api/admin/categories/${c.id}/subcategories/${sc.id}`, { method: 'DELETE' }),
          'Subcategory deleted'
        );
      }
    );

  const prune = () =>
    onConfirm(
      { title: 'Remove empty categories?', message: 'Every category with no products will be deleted.', confirmLabel: 'Remove', danger: true },
      async () => {
        setPruning(true);
        try {
          await adminFetch('/api/admin/categories/prune-empty', { method: 'POST' });
          onNotify('Empty categories removed', 'success');
          onReload();
        } catch (err: any) {
          onNotify(err.message, 'warning');
        } finally {
          setPruning(false);
        }
      }
    );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
        <div className="font-semibold text-slate-900">Add category</div>
        <div className="grid sm:grid-cols-3 gap-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Category name" className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          <button onClick={addCategory} className="px-4 py-2 text-sm font-semibold text-white bg-[#002D5B] hover:bg-[#001f3f] rounded-lg">
            Add category
          </button>
        </div>
        <div className="flex justify-end">
          <button onClick={prune} disabled={pruning} className="flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50">
            <ButtonSpinner show={pruning} /> {pruning ? 'Removing…' : 'Remove empty categories'}
          </button>
        </div>
      </div>

      <motion.div layout className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {categories.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500 sm:col-span-2 xl:col-span-3">No categories yet.</div>
        )}
        <AnimatePresence initial={false}>
          {categories.map((c) => {
            const editing = editingId === c.id;
            const isTemp = c.id.startsWith('tmp-');
            return (
              <motion.div
                key={c.id}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.2 }}
                className={`bg-white rounded-xl border p-4 shadow-2xs space-y-3 ${editing ? 'border-[#002D5B]/40 ring-2 ring-[#002D5B]/10' : 'border-slate-200'} ${isTemp ? 'opacity-70' : ''}`}
              >
                {editing ? (
                  <div className="space-y-2">
                    <input value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full px-2.5 py-1.5 text-sm font-semibold border border-slate-300 rounded-lg" aria-label="Category name" />
                    <input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} placeholder="Description" className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" aria-label="Category description" />
                    <div className="flex gap-2 justify-end">
                      <button onClick={() => setEditingId(null)} className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg">Cancel</button>
                      <button onClick={() => saveEdit(c)} className="px-3 py-1.5 text-xs font-semibold text-white bg-[#002D5B] hover:bg-[#001f3f] rounded-lg">Save</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">{c.name}</div>
                      <div className="text-xs font-mono text-slate-500">{c.slug}</div>
                      {c.description && <p className="text-xs text-slate-600 mt-1">{c.description}</p>}
                    </div>
                    <div className="flex shrink-0">
                      <button onClick={() => startEdit(c)} disabled={isTemp} className="px-2 py-1 text-xs font-semibold text-[#002D5B] hover:bg-[#002D5B]/10 rounded disabled:opacity-40">Edit</button>
                      <button onClick={() => deleteCategory(c)} disabled={isTemp} className="px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded disabled:opacity-40">Delete</button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  <AnimatePresence initial={false}>
                    {(c.subcategories || []).map((sc) => (
                      <motion.span
                        key={sc.id}
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#002D5B]/10 text-[#002D5B] text-[11px] font-semibold"
                      >
                        {sc.name}
                        <button onClick={() => deleteSub(c, sc)} className="text-rose-700 hover:text-rose-900" aria-label={`Delete ${sc.name}`}>×</button>
                      </motion.span>
                    ))}
                  </AnimatePresence>
                </div>
                <div className="flex gap-2">
                  <input
                    value={subDrafts[c.id] || ''}
                    onChange={(e) => setSubDrafts((d) => ({ ...d, [c.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') addSub(c);
                    }}
                    placeholder="New subcategory"
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button onClick={() => addSub(c)} className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">Add</button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function PaymentCell({ order, busy, onUpdate }: { order: QuoteRequest; busy: boolean; onUpdate: (id: string, body: Record<string, string>) => void }) {
  const [amount, setAmount] = useState('');
  const total = order.estimatedTotal || 0;
  const paid = order.amountPaid ?? (order.paymentStatus === 'paid' ? total : 0);
  const balance = Math.max(0, total - paid);
  const pMeta = getPaymentStatusMeta(order.paymentStatus);
  const record = () => {
    const n = Number(amount);
    if (!amount.trim() || !Number.isFinite(n) || n <= 0) return;
    if (n > balance + 0.005) return;
    setAmount('');
    onUpdate(order.id, { amountPaid: String(paid + n) });
  };
  return (
    <div className="space-y-1.5 min-w-[160px]">
      <select
        disabled={busy}
        value={order.paymentStatus || 'unpaid'}
        onChange={(e) => onUpdate(order.id, { paymentStatus: e.target.value as PaymentStatus })}
        className={`px-2 py-1 text-xs font-semibold rounded border border-slate-200 disabled:opacity-60 ${pMeta.className}`}
      >
        {PAYMENT_STATUS_LIST.map((p) => (
          <option key={p.value} value={p.value}>{p.label}</option>
        ))}
      </select>
      {order.paymentStatus === 'partial' && order.status !== 'cancelled' && (
        <div className="text-[11px] text-slate-600 tabular-nums">
          Paid {ghs(paid)} · <span className={balance > 0 ? 'font-semibold text-rose-700' : 'text-emerald-700 font-semibold'}>Balance {ghs(balance)}</span>
        </div>
      )}
      {order.paymentStatus === 'partial' && balance > 0 && order.status !== 'cancelled' && (
        <div className="flex gap-1">
          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            disabled={busy}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount received"
            aria-label="Amount received"
            className="w-full px-2 py-1 text-xs border border-slate-300 rounded tabular-nums"
          />
          <button onClick={record} disabled={busy || !amount} className="px-2 py-1 text-xs font-semibold text-white bg-[#002D5B] rounded disabled:opacity-40">Record</button>
        </div>
      )}
    </div>
  );
}

function OrderNotes({
  order,
  busy,
  onSave,
}: {
  order: QuoteRequest;
  busy: boolean;
  onSave: (body: Record<string, string>) => void;
}) {
  const [note, setNote] = useState(order.adminNote || '');
  const [engineer, setEngineer] = useState(order.assignedEngineer || '');
  return (
    <div className="mt-4 grid md:grid-cols-2 gap-3 border-t border-slate-200 pt-4">
      <label className="text-xs text-slate-600 space-y-1">
        <span className="font-semibold">Note visible to customer</span>
        <div className="flex gap-2">
          <input value={note} onChange={(e) => setNote(e.target.value)} className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg" />
          <button disabled={busy || note === (order.adminNote || '')} onClick={() => onSave({ adminNote: note })} className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white disabled:opacity-40">Save</button>
        </div>
      </label>
      <label className="text-xs text-slate-600 space-y-1">
        <span className="font-semibold">Assigned to</span>
        <div className="flex gap-2">
          <input value={engineer} onChange={(e) => setEngineer(e.target.value)} className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg" />
          <button disabled={busy || engineer === (order.assignedEngineer || '')} onClick={() => onSave({ assignedEngineer: engineer })} className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white disabled:opacity-40">Save</button>
        </div>
      </label>
    </div>
  );
}

function WholesaleView({
  apps,
  busyId,
  onUpdate,
}: {
  apps: WholesaleApp[];
  busyId: string | null;
  onUpdate: (id: string, status: string, reviewNotes?: string) => void;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const badge: Record<string, string> = {
    submitted: 'bg-amber-50 text-amber-900 border-amber-200',
    under_review: 'bg-slate-100 text-slate-800 border-slate-200',
    approved: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  };
  if (apps.length === 0) {
    return <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">No wholesale applications yet.</div>;
  }
  return (
    <div className="space-y-3">
      {apps.map((a) => {
        const busy = busyId === a.id;
        return (
          <article key={a.id} className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-900">{a.company_legal_name}{a.trading_name ? ` (${a.trading_name})` : ''}</div>
                <div className="text-xs text-slate-500">{a.contact_person}, {a.job_title} · {a.email} · {a.phone}</div>
                <div className="text-xs text-slate-500">{a.submitted_at ? new Date(a.submitted_at).toLocaleString() : ''}</div>
              </div>
              <span className={`px-2 py-1 rounded border text-xs font-semibold self-start ${badge[a.status] || ''}`}>{a.status.replace('_', ' ')}</span>
            </div>
            <dl className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div><dt className="text-slate-500">RGD number</dt><dd className="font-mono">{a.rgd_number}</dd></div>
              <div><dt className="text-slate-500">TIN</dt><dd className="font-mono">{a.tin_number}</dd></div>
              <div><dt className="text-slate-500">Business type</dt><dd>{a.business_type}</dd></div>
              <div><dt className="text-slate-500">Monthly volume</dt><dd>{a.estimated_monthly_volume || '—'}</dd></div>
              <div className="sm:col-span-2"><dt className="text-slate-500">Address</dt><dd>{a.business_address}</dd></div>
              <div><dt className="text-slate-500">Credit requested</dt><dd>{a.trade_credit_requested || '—'}</dd></div>
            </dl>
            <div className="flex flex-col md:flex-row gap-2 pt-2 border-t border-slate-100">
              <input
                value={notes[a.id] ?? a.review_notes ?? ''}
                onChange={(e) => setNotes((n) => ({ ...n, [a.id]: e.target.value }))}
                placeholder="Review notes (optional)"
                className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <div className="flex gap-2">
                <button disabled={busy} onClick={() => onUpdate(a.id, 'under_review', notes[a.id])} className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white disabled:opacity-40">Under review</button>
                <button disabled={busy} onClick={() => onUpdate(a.id, 'approved', notes[a.id])} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-40"><Check className="w-3.5 h-3.5" />Approve</button>
                <button disabled={busy} onClick={() => onUpdate(a.id, 'rejected', notes[a.id])} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg disabled:opacity-40"><X className="w-3.5 h-3.5" />Reject</button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function SettingsView({
  currentUser,
  onSignOut,
  onNotify,
}: {
  currentUser: any;
  onSignOut: () => void;
  onNotify: (m: string, t?: 'success' | 'info' | 'warning') => void;
}) {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  const changePassword = async () => {
    if (!current) return onNotify('Enter your current password', 'warning');
    if (password.length < 8) return onNotify('Password must be at least 8 characters', 'warning');
    if (password !== confirm) return onNotify('The two passwords do not match', 'warning');
    if (!supabase) return onNotify('Account service is not configured', 'warning');
    if (!currentUser?.email) return onNotify('Could not find your account email', 'warning');
    setSaving(true);
    try {
      // Confirm the current password first, so someone at an open session cannot change it.
      const { error: checkErr } = await supabase.auth.signInWithPassword({ email: currentUser.email, password: current });
      if (checkErr) throw new Error('Your current password is not correct');
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setCurrent('');
      setPassword('');
      setConfirm('');
      onNotify('Password updated', 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Could not update password', 'warning');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2 max-w-4xl">
      <section className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-3">
        <h2 className="font-semibold text-slate-900">Your account</h2>
        <dl className="grid grid-cols-3 gap-y-2 text-sm">
          <dt className="text-slate-500">Name</dt>
          <dd className="col-span-2 text-slate-900">{currentUser?.fullName || currentUser?.name || '—'}</dd>
          <dt className="text-slate-500">Email</dt>
          <dd className="col-span-2 text-slate-900 break-all">{currentUser?.email || '—'}</dd>
          <dt className="text-slate-500">Access</dt>
          <dd className="col-span-2 text-slate-900">Administrator</dd>
        </dl>
        <button onClick={onSignOut} className="mt-2 inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold text-rose-700 border border-rose-200 hover:bg-rose-50 rounded-lg">
          <LogOut className="w-4 h-4" /> Sign out
        </button>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-3">
        <h2 className="font-semibold text-slate-900">Change password</h2>
        <label className="block text-xs text-slate-600 space-y-1">
          <span className="font-semibold">Current password</span>
          <PasswordInput value={current} onChange={setCurrent} autoComplete="current-password" />
        </label>
        <label className="block text-xs text-slate-600 space-y-1">
          <span className="font-semibold">New password (8+ characters)</span>
          <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" />
        </label>
        <label className="block text-xs text-slate-600 space-y-1">
          <span className="font-semibold">Confirm new password</span>
          <PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" />
        </label>
        <button onClick={changePassword} disabled={saving || !current || !password} className="px-4 py-2 text-sm font-semibold text-white bg-[#002D5B] hover:bg-[#001f3f] rounded-lg disabled:opacity-50 flex items-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Update password
        </button>
      </section>
    </div>
  );
}

import {LanguageSwitcher} from './LanguageSwitcher';
import {Button} from './ui/Button.jsx';
import {displayLegacyProfileName} from '../config/brand';
import {serviceDisplayText} from '../utils/serviceDisplay';
import {formatMoney} from '../i18n/core';
import {systemText} from "../i18n/core";
import { i18n } from '../i18n/core';
import { useSiteLanguage } from "../i18n/react";
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { salonCategoryLabel } from '../utils/salonCategories';
import {useModalScrollLock} from '../hooks/useModalScrollLock';
import { Reveal } from './Reveal';
import { CountUp } from './CountUp';
import { SalonSubscriptionPanel } from './SalonSubscriptionPanel';
import { SalonBookLogo } from './SalonBookLogo';
import { ImageWithFallback } from './ImageWithFallback';
import { BookingApiError } from '../services/bookingApi';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  LayoutDashboard,
  Lock,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Store,
  Users,
  XCircle,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  fetchUsersOverviewForAdmin,
  subscribeToAllSalonsForAdmin,
  updateSalonApprovalStatusAsAdmin,
} from '../services/adminService';
import type {
  AdminDecisionStatus,
  AppView,
  Salon,
  SalonApprovalStatus,
} from '../types/salon';
import {
  canPerformAdminApprovalAction,
  computeAdminSummaryStats,
  filterAdminSalons,
  getAdminDecisionDialogCopy,
  getPendingSalons,
  mapUsersToAdminOverview,
  type AdminRawUserSummaryInput,
  type AdminTabId,
} from '../utils/adminDashboard';
import { APPROVAL_STATUS_META } from '../utils/salonRegistration';
import { canRunAdminMigrationReadinessCheck } from '../utils/migrationReadiness';
import { MigrationBackupAndPreviewPanel } from './MigrationBackupAndPreviewPanel';
import { MigrationReadinessCheckPanel } from './MigrationReadinessCheckPanel';

interface AdminDashboardPageProps {
  onNavigate: (view: AppView) => void;
}

const STATUS_BADGE_STYLES: Record<SalonApprovalStatus, string> = {
  pending: 'bg-[var(--sb-soft)] border-[color:var(--sb-border)] text-[color:var(--warning)]',
  approved: 'bg-[var(--sb-black)] border-[color:var(--sb-border)] text-[color:var(--sb-on-dark)]',
  rejected: 'bg-[var(--sb-black)]/10 border-[color:var(--sb-border)] text-[color:var(--danger)]',
};

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  useSiteLanguage();
  const {
    user,
    authReady,
    authActionLoading,
    authError,
    isAdmin,
    adminCheckLoading,
    signIn,
    refreshApprovedSalons,
  } = useFirebase();

  const [activeTab, setActiveTab] = useState<AdminTabId>('salons');
  const [allSalons, setAllSalons] = useState<Salon[]>([]);
  const [salonsLoading, setSalonsLoading] = useState(false);
  const [salonsError, setSalonsError] = useState<string | null>(null);

  const [rawUsers, setRawUsers] = useState<AdminRawUserSummaryInput[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SalonApprovalStatus>(
    'all'
  );
  const [selectedSalonId, setSelectedSalonId] = useState<string | null>(null);

  const [pendingDecision, setPendingDecision] = useState<{
    salon: Salon;
    decision: AdminDecisionStatus;
  } | null>(null);
  useModalScrollLock(Boolean(pendingDecision));
  const [startTrial, setStartTrial] = useState(true);
  const [decisionSubmitting, setDecisionSubmitting] = useState(false);
  const [decisionFeedback, setDecisionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadUsersOverview = useCallback(async () => {
    if (!authReady || !user || !isAdmin) return;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const list = await fetchUsersOverviewForAdmin();
      setRawUsers(list);
    } catch {
      setUsersError(
        tx("admin.m307c21279b")
      );
    } finally {
      setUsersLoading(false);
    }
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setAllSalons([]);
      setRawUsers([]);
      setSelectedSalonId(null);
      return;
    }

    setSalonsLoading(true);
    setSalonsError(null);

    const unsubscribe = subscribeToAllSalonsForAdmin(
      (salons) => {
        setAllSalons(salons);
        setSalonsError(null);
        setSalonsLoading(false);
      },
      () => {
        setSalonsError(
          tx("admin.mf29d71ce42")
        );
        setSalonsLoading(false);
      }
    );

    void loadUsersOverview();

    return () => {
      unsubscribe();
    };
  }, [authReady, user, isAdmin, loadUsersOverview]);

  const summaryStats = useMemo(
    () => computeAdminSummaryStats(allSalons, rawUsers.length),
    [i18n.language, allSalons, rawUsers.length]
  );

  const pendingSalons = useMemo(
    () => getPendingSalons(allSalons),
    [i18n.language, allSalons]
  );

  const filteredSalons = useMemo(
    () =>
      filterAdminSalons(allSalons, {
        query: searchQuery,
        status: statusFilter,
      }),
    [i18n.language, allSalons, searchQuery, statusFilter]
  );

  const userOverviewItems = useMemo(
    () => mapUsersToAdminOverview(rawUsers, allSalons),
    [i18n.language, rawUsers, allSalons]
  );

  const selectedSalon = useMemo(
    () =>
      selectedSalonId
        ? allSalons.find((s) => s.id === selectedSalonId) ?? null
        : null,
    [i18n.language, allSalons, selectedSalonId]
  );

  useEffect(() => { setStartTrial(true); }, [pendingDecision?.salon.id, pendingDecision?.decision]);

  const handleConfirmDecision = async () => {
    if (!pendingDecision) return;
    const { salon, decision } = pendingDecision;
    setDecisionSubmitting(true);
    setDecisionFeedback(null);

    try {
      await updateSalonApprovalStatusAsAdmin(salon.id, decision, startTrial);
      const copy = getAdminDecisionDialogCopy(salon.name, decision);
      setDecisionFeedback({
        type: 'success',
        message: copy.successMessage,
      });
      setPendingDecision(null);
      await refreshApprovedSalons();
    } catch (e) {
      setDecisionFeedback({
        type: 'error',
        message: e instanceof BookingApiError ? e.message : tx("admin.m0b6a34e623"),
      });
      setPendingDecision(null);
    } finally {
      setDecisionSubmitting(false);
    }
  };

  // Gate 1: Loading auth / admin verification
  if (!authReady || (user && adminCheckLoading)) {
    return (
      <div className="sb-quiet-page max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-[96px]">
        <div
          role="status"
          aria-live="polite"
          className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-10 text-center space-y-3"
        >
          <SalonBookLogo
            variant="mark"
            tone="dark"
            size="md"
            decorative
            className="justify-center"
          />
          <p className="text-sm font-semibold text-[color:var(--sb-ink)]">
            {tx("admin.m753c9764fa")}</p>
          
        </div>
      </div>
    );
  }

  // Gate 2: Unauthenticated visitor — no admin data rendered
  if (!user) {
    return (
      <div className="sb-quiet-page max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-[84px] lg:py-[120px]">
        <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 sm:p-10 space-y-6">
          <div className="w-11 h-11 rounded-[18px] bg-[var(--sb-soft)] border border-[color:var(--sb-border)] flex items-center justify-center">
            <Lock className="w-5 h-5 text-[color:var(--sb-accent)]" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            
            <Reveal as="h1" className="text-2xl sm:text-3xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-page-title">
              {tx("admin.m5ffb3575df")}</Reveal>
            <p className="sb-copy text-sm sm:text-base text-[color:var(--sb-muted)] leading-relaxed">{tx("admin.mbeeb0f6c28")}</p>
          </div>

          {authError && (
            <div
              role="alert"
              className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-3.5 text-xs sm:text-sm font-medium text-[color:var(--danger)]"
            >
              {systemText(authError)}
            </div>
          )}

          <div data-button-group className="flex flex-wrap gap-3">
            <Button variant="primary" loading={authActionLoading}
              type="button"
              disabled={authActionLoading}
              onClick={() => void signIn()}
              className="disabled:opacity-60"
            >
              {authActionLoading ? tx("admin.m5c9304f98a") : tx("admin.m38b749c6be")}
            </Button>
            <Button variant="secondary"
              type="button"
              onClick={() => onNavigate({ name: 'home' })}
              className=""
            >
              {tx("admin.md4b90a55c0")}</Button>
          </div>
        </div>
      </div>
    );
  }

  // Gate 3: Signed-in non-admin user — deny access, show zero stats/records
  if (!isAdmin) {
    return (
      <div className="sb-quiet-page max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-[84px] lg:py-[120px]">
        <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 sm:p-10 space-y-6">
          <div className="w-11 h-11 rounded-[18px] bg-[var(--sb-black)]/10 border border-[color:var(--sb-border)] flex items-center justify-center">
            <ShieldAlert
              className="w-5 h-5 text-[color:var(--danger)]"
              aria-hidden="true"
            />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[color:var(--danger)]">
              {tx("admin.m6a4e83854d")}</p>
            <Reveal as="h1" className="text-2xl sm:text-3xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-page-title">
              {tx("admin.m3a75b63d33")}</Reveal>
            <p className="text-sm sm:text-base text-[color:var(--sb-muted)] leading-relaxed">{tx("admin.m3d722caab2")}</p>
          </div>
          <div data-button-group className="flex flex-wrap gap-3">
            <Button variant="primary"
              type="button"
              onClick={() => onNavigate({ name: 'customerProfile' })}
              className=""
            >
              {tx("admin.mfcdf3b4fbe")}</Button>
            <Button variant="secondary"
              type="button"
              onClick={() => onNavigate({ name: 'home' })}
              className=""
            >
              {tx("admin.md4b90a55c0")}</Button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: AdminTabId;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: tx("admin.m1fe9026f1e"), icon: LayoutDashboard },
    {
      id: 'pending',
      label: tx("admin.m446d8180d1"),
      icon: Clock,
      badge: summaryStats.pendingSalons,
    },
    { id: 'salons', label: tx("admin.m3b7e49a675"), icon: Store },
    { id: 'users', label: tx("admin.mbe13e91bf2"), icon: Users },
  ];

  const handleSelectTab = (tab: AdminTabId) => {
    setActiveTab(tab);
    setSelectedSalonId(null);
  };

  const renderSalonReviewScreen = (salon: Salon) => {
    const status = salon.approvalStatus ?? 'pending';
    const statusMeta = APPROVAL_STATUS_META[status];
    const canApprove = canPerformAdminApprovalAction(status, 'approved');
    const canReject = canPerformAdminApprovalAction(status, 'rejected');

    return (
      <section
        aria-label={tx("admin.mb810d1f1c0")}
        className="space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary"
            type="button"
            onClick={() => setSelectedSalonId(null)}
            className="inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{tx("admin.mf779ce4c46")}</span>
          </Button>

          <span
            className={`text-xs font-semibold px-3 py-1.5 rounded-sm border ${STATUS_BADGE_STYLES[status]}`}
          >
            {systemText(statusMeta.label)}
          </span>
        </div>

        <SalonSubscriptionPanel key={salon.id} salonId={salon.id} admin approved={status === 'approved'} />
        <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-5 bg-[var(--sb-soft)]">
              <ImageWithFallback
                loading="lazy"
                src={salon.coverImage}
                alt={tx("admin.m4e9a9e4cc2", {v0: salon.name})}
                fallbackTitle={salon.name}
                className="w-full h-60 lg:h-full object-cover"
              />
            </div>

            <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[color:var(--sb-accent)]">
                  {salon.categories.map(salonCategoryLabel).join(' · ')}{salon.unisex ? tx("admin.me5a1e7d18e") : ''}
                </p>
                <Reveal as="h2" className="text-2xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-heading">
                  <span className="sb-name">{salon.name}</span>
                </Reveal>
                <p className="text-sm text-[color:var(--sb-muted)]">{salon.tagline}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm pt-2 border-t border-[color:var(--sb-border)]">
                <div className="flex items-start gap-2 text-[color:var(--sb-ink)]">
                  <MapPin
                    className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    {systemText(salon.city)}, {salon.district} — {salon.address}
                  </span>
                </div>
                <div className="flex items-start gap-2 text-[color:var(--sb-ink)]">
                  <Phone
                    className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">{salon.phone}</span>
                </div>
                <div className="flex items-start gap-2 text-[color:var(--sb-ink)]">
                  <Clock
                    className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{tx("admin.m0b28f3ab84") + " "}{systemText(salon.todayHours)}</span>
                </div>
                {salon.instagramHandle && (
                  <div className="flex items-start gap-2 text-[color:var(--sb-ink)]">
                    <Building2
                      className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{tx("admin.m889a3e138c") + " "}{salon.instagramHandle}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[color:var(--sb-border)]">
                <p className="text-xs font-semibold text-[color:var(--sb-accent)]">
                  {tx("admin.me362005f9c")}</p>
                <p className="text-sm text-[color:var(--sb-ink)] leading-relaxed">
                  {salon.description}
                </p>
              </div>

              {/* Admin Approve / Reject Action Bar */}
              <div data-button-group className="pt-4 border-t border-[color:var(--sb-border)] flex flex-wrap items-center gap-3">
                <Button variant="success"
                  type="button"
                  disabled={!canApprove || decisionSubmitting}
                  onClick={() =>
                    setPendingDecision({ salon, decision: 'approved' })
                  }
                  className="inline-flex items-center gap-2 disabled:opacity-45"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {canApprove ? tx("admin.m1c1adab8fe") : tx("admin.m90a816c514")}
                  </span>
                </Button>

                <Button variant="danger-ghost"
                  type="button"
                  disabled={!canReject || decisionSubmitting}
                  onClick={() =>
                    setPendingDecision({ salon, decision: 'rejected' })
                  }
                  className="inline-flex items-center gap-2 disabled:opacity-45"
                >
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  <span>{canReject ? tx("admin.mbae5583821") : tx("admin.mf6c056ab7f")}</span>
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Services & Working Hours */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-6 space-y-4">
            <Reveal as="h3" className="text-base font-bold text-[color:var(--sb-ink)] sb-heading-small">
              {tx("admin.mf74ba8ce4b")}{salon.services.length})
            </Reveal>
            {salon.services.length === 0 ? (
              <p className="text-sm text-[color:var(--sb-muted)]">
                {tx("admin.m2e53052200")}</p>
            ) : (
              <div className="divide-y divide-[#392B26]/10">
                {salon.services.map((srv) => (
                  <div
                    key={srv.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[color:var(--sb-ink)]">
                        <span className="sb-name">{srv.name}</span>{' '}
                        {srv.isActive === false && (
                          <span className="text-[11px] font-medium text-[color:var(--danger)]">
                            {tx("admin.ma7e2793eed")}</span>
                        )}
                      </p>
                      <p className="text-xs text-[color:var(--sb-muted)]">
                        {serviceDisplayText(srv.category)} · {srv.durationMinutes} {" " + tx("admin.me35e78a7f6")}</p>
                      {srv.description && (
                        <p className="text-xs text-[color:var(--sb-muted)] pt-0.5">
                          {serviceDisplayText(srv.description)}
                        </p>
                      )}
                    </div>
                    <p className="text-sm font-bold text-[color:var(--sb-ink)] tabular-nums shrink-0">
                      {formatMoney(srv.priceAzn)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-6 space-y-5">
            <div className="space-y-4">
              <Reveal as="h3" className="text-base font-bold text-[color:var(--sb-ink)] sb-heading-small">
                {tx("admin.mb094e34c07")}</Reveal>
              <dl className="divide-y divide-[#392B26]/10 text-xs sm:text-sm">
                {salon.workingHours.map((day) => (
                  <div
                    key={day.dayLabel}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <dt className="font-medium text-[color:var(--sb-ink)]">{systemText(day.dayLabel)}</dt>
                    <dd
                      className={`tabular-nums ${
                        day.isClosed
                          ? 'text-[color:var(--danger)] font-medium'
                          : 'text-[color:var(--sb-muted)]'
                      }`}
                    >
                      {systemText(day.isClosed ? tx("admin.m208993833f") : day.hours)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="pt-4 border-t border-[color:var(--sb-border)] space-y-3">
              <Reveal as="h3" className="text-sm font-bold text-[color:var(--sb-ink)] sb-heading-small">
                {tx("admin.m9ff7fedbd2")}{salon.staff.length})
              </Reveal>
              {salon.staff.length === 0 ? (
                <p className="text-xs text-[color:var(--sb-muted)]">
                  {tx("admin.ma7df2d20af")}</p>
              ) : (
                <ul className="divide-y divide-[#392B26]/10 text-xs">
                  {salon.staff.map((m) => (
                    <li
                      key={m.id}
                      className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-semibold text-[color:var(--sb-ink)]">
                          {m.fullName}
                        </p>
                        <p className="text-[color:var(--sb-muted)]">{m.role}</p>
                      </div>
                      <span
                        className={
                          m.isActive === false
                            ? 'text-[color:var(--danger)] font-semibold'
                            : 'text-[color:var(--success)] font-semibold'
                        }
                      >
                        {m.isActive === false ? tx("common.m477e7791d5") : tx("common.m8163454f37")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  };

  const renderSalonRowCard = (salon: Salon, showQuickActions: boolean) => {
    const status = salon.approvalStatus ?? 'pending';
    const meta = APPROVAL_STATUS_META[status];
    return (
      <Reveal as="article"
        key={salon.id}
        className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sb-panel"
      >
        <div className="flex items-start gap-4 min-w-0">
          <div className="w-16 h-16 rounded-[18px] overflow-hidden border border-[color:var(--sb-border)] shrink-0 bg-[var(--sb-soft)]">
            <ImageWithFallback
              loading="lazy"
              sizes="64px"
              width={64}
              height={64}
              src={salon.coverImage}
              alt={salon.name}
              fallbackTitle={salon.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Reveal as="h3" className="text-base font-bold text-[color:var(--sb-ink)] truncate sb-heading-small">
                <span className="sb-name">{salon.name}</span>
              </Reveal>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-sm border ${STATUS_BADGE_STYLES[status]}`}
              >
                {systemText(meta.label)}
              </span>
            </div>
            <p className="text-xs text-[color:var(--sb-muted)]">
              {salon.categories.map(salonCategoryLabel).join(' · ')}{salon.unisex ? tx("admin.me5a1e7d18e") : ''} · {systemText(salon.city)}, {salon.district} ·{' '}
              {salon.services.length} {" " + tx("admin.mc267bbbb30")}</p>
            <p className="text-xs text-[color:var(--sb-muted)] tabular-nums">
              {salon.address} · {salon.phone}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="secondary"
            type="button"
            onClick={() => setSelectedSalonId(salon.id)}
            className="inline-flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx("admin.mb1e3eae628")}</span>
          </Button>

          {showQuickActions && (
            <>
              {canPerformAdminApprovalAction(status, 'approved') && (
                <Button variant="success"
                  type="button"
                  onClick={() =>
                    setPendingDecision({ salon, decision: 'approved' })
                  }
                  className=""
                >
                  {tx("admin.m66c7d89c60")}</Button>
              )}
              {canPerformAdminApprovalAction(status, 'rejected') && (
                <Button variant="danger-ghost"
                  type="button"
                  onClick={() =>
                    setPendingDecision({ salon, decision: 'rejected' })
                  }
                  className=""
                >
                  {tx("admin.m0dc380d6c2")}</Button>
              )}
            </>
          )}
        </div>
      </Reveal>
    );
  };

  return (
    <div className="sk-admin-layout sb-forest-admin"><div className="sk-admin-topbar"><span className="sk-admin-role"><ShieldCheck aria-hidden="true"/>{tx('accountRole.admin')}</span><LanguageSwitcher/></div>
      <div className="sk-admin-shell flex flex-col lg:flex-row gap-8 items-start">
        {/* Responsive Sidebar */}
        <aside
          aria-label={tx("admin.m6119e7e282")}
          className="sk-admin-sidebar w-full lg:w-64 shrink-0 bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden sb-panel"
        >
          <button type="button" className="sk-brand sk-admin-brand" onClick={()=>onNavigate({name:'home'})}><SalonBookLogo size="sm"/></button>
          <div className="p-5 bg-[var(--sb-soft)] border-b border-[color:var(--sb-border)] space-y-1.5 sb-panel-header">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--sb-accent)]">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{tx("admin.mcd55f733e2")}</span>
              </div>
              <SalonBookLogo variant="mark" tone="dark" size="xs" decorative />
            </div>
            <Reveal as="h1" className="text-lg font-bold tracking-tight text-[color:var(--sb-ink)] sb-heading-small">
              {tx("admin.m1c58e6d29d")}</Reveal>
            
          </div>

          <nav className="sk-admin-nav p-2.5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id && !selectedSalon;
              return (
                <Button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-[18px] transition-colors cursor-pointer text-left ${
                    isActive
                      ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)]'
                      : 'text-[color:var(--sb-ink)] '
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{systemText(item.label)}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded-sm tabular-nums shrink-0 ${
                        isActive
                          ? 'bg-[var(--sb-bg)]/20 text-[color:var(--sb-on-dark)]'
                          : 'bg-[var(--sb-black)] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Button>
              );
            })}
          </nav>

          <div data-button-group className="p-3 border-t border-[color:var(--sb-border)] flex flex-row lg:flex-col gap-2">
            <Button variant="secondary"
              type="button"
              onClick={() => void loadUsersOverview()}
              disabled={usersLoading}
              className="flex-1 inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${usersLoading ? 'sb-spinner-icon' : ''}`}
                aria-hidden="true"
              />
              <span>{tx("admin.md479ba49a9")}</span>
            </Button>
            <Button variant="secondary"
              type="button"
              onClick={() => onNavigate({ name: 'directory' })}
              className="flex-1 inline-flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tx("admin.md90d0c2f74")}</span>
            </Button>
          </div>
        </aside>

        {/* Main Dashboard Workspace */}
        <main className="sk-admin-workspace flex-1 min-w-0 w-full space-y-6">
          {decisionFeedback && (
            <div
              role={decisionFeedback.type === 'error' ? 'alert' : 'status'}
              className={`p-4 rounded-[18px] border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
                decisionFeedback.type === 'success'
                  ? 'bg-[var(--sb-soft)] border-[color:var(--sb-border)] text-[color:var(--sb-ink)]'
                  : 'bg-[var(--sb-black)]/10 border-[color:var(--sb-border)] text-[color:var(--danger)]'
              }`}
            >
              <span>{systemText(decisionFeedback.message)}</span>
              <Button variant="secondary"
                type="button"
                onClick={() => setDecisionFeedback(null)}
                className="underline shrink-0"
              >
                {tx("admin.mc1cf914661")}</Button>
            </div>
          )}

          {(salonsError || usersError) && (
            <div
              role="alert"
              className="bg-[var(--sb-black)]/10 border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-start gap-3 text-xs sm:text-sm text-[color:var(--danger)]"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                {salonsError && <p>{systemText(salonsError)}</p>}
                {usersError && <p>{systemText(usersError)}</p>}
              </div>
            </div>
          )}

          {/* Selected Salon Review Screen */}
          {selectedSalon&&<aside className="sk-admin-detail">{renderSalonReviewScreen(selectedSalon)}</aside>}
            <>
              {/* Overview Tab */}
              {activeTab === 'overview' && (
                <div className="space-y-8">
                  <div className="space-y-1">
                    
                    <Reveal as="h2" className="text-2xl sm:text-3xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-heading">
                      {tx("admin.m5cf6624100")}</Reveal>
                  </div>

                  {/* 4 KPI Summary Cards */}
                  <div className="sk-admin-kpis grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[color:var(--sb-muted)]">
                          {tx("admin.m4fa2ddf1f8")}</span>
                        <Users
                          className="w-4 h-4 text-[color:var(--sb-accent)]"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="text-3xl font-bold text-[color:var(--sb-ink)] tabular-nums">
                        {usersLoading ? '—' : <CountUp value={summaryStats.totalUsers}/>}
                      </p>
                      
                    </div>

                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[color:var(--sb-muted)]">
                          {tx("admin.m620a5e8580")}</span>
                        <Store
                          className="w-4 h-4 text-[color:var(--sb-accent)]"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="text-3xl font-bold text-[color:var(--sb-ink)] tabular-nums">
                        {salonsLoading ? '—' : <CountUp value={summaryStats.totalSalons}/>}
                      </p>
                      
                    </div>

                    <div className="is-priority bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[color:var(--sb-muted)]">
                          {tx("admin.m446d8180d1")}</span>
                        <Clock
                          className="w-4 h-4 text-[color:var(--sb-error)]"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="text-3xl font-bold text-[color:var(--sb-error)] tabular-nums">
                        {salonsLoading ? '—' : <CountUp value={summaryStats.pendingSalons}/>}
                      </p>
                      
                    </div>

                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[color:var(--sb-muted)]">
                          {tx("admin.m02af8d4431")}</span>
                        <CheckCircle2
                          className="w-4 h-4 text-[color:var(--sb-accent)]"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="text-3xl font-bold text-[color:var(--sb-ink)] tabular-nums">
                        {salonsLoading ? '—' : <CountUp value={summaryStats.approvedSalons}/>}
                      </p>
                      
                    </div>
                  </div>

                  {/* Pending Applications Preview */}
                  <section className="sk-admin-queue space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <Reveal as="h3" className="text-lg font-bold text-[color:var(--sb-ink)] sb-heading-small">
                          {tx("admin.mb3a5d4efc4")}</Reveal>
                        
                      </div>
                      <Button variant="secondary"
                        type="button"
                        onClick={() => handleSelectTab('pending')}
                        className="underline"
                      >
                        {tx("admin.m408f76dc65")}{summaryStats.pendingSalons})
                      </Button>
                    </div>

                    {salonsLoading ? (
                      <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 text-center text-sm text-[color:var(--sb-muted)]">
                        {tx("admin.m8d2f10a9a0")}</div>
                    ) : pendingSalons.length === 0 ? (
                      <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 text-center space-y-1">
                        <p className="text-sm font-semibold text-[color:var(--sb-ink)]">
                          {tx("admin.mc54c83e823")}</p>
                        
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {pendingSalons
                          .slice(0, 5)
                          .map((salon) => renderSalonRowCard(salon, true))}
                      </div>
                    )}
                  </section>

                  <MigrationReadinessCheckPanel
                    isVerifiedAdmin={canRunAdminMigrationReadinessCheck({
                      authReady,
                      isAuthenticated: Boolean(user),
                      adminCheckLoading,
                      isAdmin,
                    })}
                  />

                  <MigrationBackupAndPreviewPanel
                    isVerifiedAdmin={canRunAdminMigrationReadinessCheck({
                      authReady,
                      isAuthenticated: Boolean(user),
                      adminCheckLoading,
                      isAdmin,
                    })}
                  />
                </div>
              )}

              {/* Pending Applications Tab */}
              {activeTab === 'pending' && (
                <div className="space-y-6">
                  <div className="space-y-1">
                    
                    <Reveal as="h2" className="text-2xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-heading">
                      {tx("admin.m4e6cb41bba")}{pendingSalons.length})
                    </Reveal>
                  </div>

                  {salonsLoading ? (
                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 text-center text-sm text-[color:var(--sb-muted)]">
                      {tx("admin.mf4ea572011")}</div>
                  ) : pendingSalons.length === 0 ? (
                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-10 text-center space-y-2">
                      <p className="text-base font-semibold text-[color:var(--sb-ink)]">
                        {tx("admin.m4b2c6f7a2c")}</p>
                      
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {pendingSalons.map((salon) =>
                        renderSalonRowCard(salon, true)
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Salon Management Tab */}
              {activeTab === 'salons' && (
                <div className="space-y-6">
                  <div className="space-y-1">
                    
                    <Reveal as="h2" className="text-2xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-heading">
                      {tx("admin.m8d553f388a")}{summaryStats.totalSalons})
                    </Reveal>
                  </div>

                  {/* Search & Status Filters */}
                  <div className="sk-admin-filters bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-4">
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-[color:var(--sb-accent)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={tx("admin.m7652bfb4a0")}
                        aria-label={tx("admin.m91df43082a")}
                        className="w-full h-11 pl-10 pr-4 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)]"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { value: 'all', label: tx("admin.mfba8f830ba") },
                          { value: 'pending', label: tx("admin.mc1fe3793c1") },
                          { value: 'approved', label: tx("admin.mfc08af11df") },
                          { value: 'rejected', label: tx("admin.m6a9a44aa73") },
                        ] as const
                      ).map((opt) => (
                        <Button
                          key={opt.value}
                          type="button"
                          onClick={() => setStatusFilter(opt.value)}
                          className={`px-3.5 py-2 text-xs font-semibold rounded-[18px] border transition-colors cursor-pointer ${
                            statusFilter === opt.value
                              ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)]'
                              : 'bg-[var(--sb-bg)] text-[color:var(--sb-ink)] border-[color:var(--sb-border)] '
                          }`}
                        >
                          {systemText(opt.label)}
                        </Button>
                      ))}
                    </div>
                  </div>

                  {salonsLoading ? (
                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 text-center text-sm text-[color:var(--sb-muted)]">
                      {tx("admin.m8808b6f10f")}</div>
                  ) : filteredSalons.length === 0 ? (
                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-10 text-center space-y-2">
                      <p className="text-base font-semibold text-[color:var(--sb-ink)]">
                        {tx("admin.me12dbec19a")}</p>
                      
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredSalons.map((salon) =>
                        renderSalonRowCard(salon, true)
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Users Overview Tab (Non-Sensitive Fields Only) */}
              {activeTab === 'users' && (
                <div className="space-y-6">
                  <div className="space-y-1">
                    
                    <Reveal as="h2" className="text-2xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-heading">
                      {tx("admin.m18350fe177")}{userOverviewItems.length})
                    </Reveal>
                    <p className="sb-copy text-xs sm:text-sm text-[color:var(--sb-muted)]">{tx("admin.mcfa6ef5287")}</p>
                  </div>

                  {usersLoading ? (
                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 text-center text-sm text-[color:var(--sb-muted)]">
                      {tx("admin.m703be1ffca")}</div>
                  ) : userOverviewItems.length === 0 ? (
                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-10 text-center space-y-1">
                      <p className="text-base font-semibold text-[color:var(--sb-ink)]">
                        {tx("admin.m324a227dfe")}</p>
                      
                    </div>
                  ) : (
                    <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[var(--sb-soft)] border-b border-[color:var(--sb-border)] text-xs font-semibold text-[color:var(--sb-muted)]">
                              <th className="py-3.5 px-5">{tx("admin.m380a8e5d7d")}</th>
                              <th className="py-3.5 px-5">{tx("admin.m7c9016c8bf")}</th>
                              <th className="py-3.5 px-5">{tx("admin.m4c97d78eb9")}</th>
                              <th className="py-3.5 px-5">{tx("admin.m655d895a91")}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#392B26]/10 text-sm">
                            {userOverviewItems.map((item) => (
                              <tr key={item.rowKey}>
                                <td className="py-3.5 px-5 font-semibold text-[color:var(--sb-ink)]">
                                  {displayLegacyProfileName(item.displayName)}
                                </td>
                                <td className="py-3.5 px-5">
                                  <span
                                    className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-sm border ${
                                      item.roleLabel === systemText(DATA.d6e8d5200b3)
                                        ? 'bg-[var(--sb-soft)] border-[color:var(--sb-border)] text-[color:var(--warning)]'
                                        : 'bg-[var(--sb-bg)] border-[color:var(--sb-border)] text-[color:var(--sb-ink)]'
                                    }`}
                                  >
                                    {systemText(item.roleLabel)}
                                  </span>
                                </td>
                                <td className="py-3.5 px-5 text-[color:var(--sb-ink)] tabular-nums">
                                  {item.ownedSalonsCount}
                                </td>
                                <td className="py-3.5 px-5 text-[color:var(--sb-muted)] tabular-nums">
                                  <span className="inline-flex items-center gap-1.5">
                                    <Calendar
                                      className="w-3.5 h-3.5 text-[color:var(--sb-accent)]"
                                      aria-hidden="true"
                                    />
                                    <span>{item.createdAtLabel}</span>
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
        </main>
      </div>

      {/* Confirmation Dialog for Approve / Reject Decisions */}
      {pendingDecision && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-confirm-title"
          className="fixed inset-0 z-50 bg-[var(--sb-black)]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="sb-dialog-surface w-full max-w-md bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-6 sm:p-7 space-y-5 shadow-xl">
            {(() => {
              const copy = getAdminDecisionDialogCopy(
                pendingDecision.salon.name,
                pendingDecision.decision
              );
              const isApprove = pendingDecision.decision === 'approved';
              return (
                <>
                  <div className="space-y-2">
                    
                    <Reveal still as="h3"
                      id="admin-confirm-title"
                      className="text-xl font-bold text-[color:var(--sb-ink)] sb-heading-small"
                    >
                      {systemText(copy.title)}
                    </Reveal>
                    <p className="text-sm text-[color:var(--sb-muted)] leading-relaxed">
                      {systemText(copy.description)}
                    </p>
                  </div>

                  {isApprove && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={startTrial} disabled={decisionSubmitting} onChange={e=>setStartTrial(e.target.checked)} />{tx("admin.m7af3e9f92b")}</label>}
                  <div data-button-group className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[color:var(--sb-border)]">
                    <Button variant="ghost"
                      type="button"
                      disabled={decisionSubmitting}
                      onClick={() => setPendingDecision(null)}
                      className="disabled:opacity-50"
                    >
                      {copy.cancelLabel}
                    </Button>
                    <Button loading={decisionSubmitting} variant={isApprove?'success':'danger'}
                      type="button"
                      disabled={decisionSubmitting}
                      onClick={() => void handleConfirmDecision()}
                      className={`px-5 py-2.5 text-sm font-semibold text-white rounded-[18px] transition-colors cursor-pointer disabled:opacity-50 ${
                        isApprove
                          ? 'bg-[var(--sb-black)] '
                          : 'bg-[var(--sb-black)] '
                      }`}
                    >
                      {decisionSubmitting ? tx("admin.m283de5875f") : copy.confirmLabel}
                    </Button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

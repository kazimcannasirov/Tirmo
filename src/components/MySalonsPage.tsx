import {OwnerBusinessPanel} from './OwnerBusinessPanel';
import {Button} from './ui/Button.jsx';
import {TimeRangeFields} from './TimeRangeFields';
import {serviceDisplayText} from '../utils/serviceDisplay';
import {SalonSharePanel} from './SalonSharePanel';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { SalonCategorySelector } from './SalonCategorySelector';
import { Reveal } from './Reveal';
import { SalonPhotoManager } from './SalonPhotoManager';
import { SalonSubscriptionPanel } from './SalonSubscriptionPanel';
import { ManualBookingPanel } from './ManualBookingPanel';
import { BookingNotificationsPanel } from './BookingNotificationsPanel';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CalendarClock,
  ClipboardList,
  CreditCard,
  Eye,
  Image,
  Link2,
  Settings2,
  Building2,
  CheckCircle2,
  Menu,
  Lock,
  MapPin,
  Phone,
  Plus,
  Scissors,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  subscribeToOwnerBookings,
  updateBookingStatusInFirestore,
  updateOwnerSalonInFirestore,
} from '../services/salonService';
import type {
  AppView,
  BookingRecord,
  BookingStatus,
  CityName,
  Salon,
  SalonType,
} from '../types/salon';
import { SalonSchedulingManager } from './SalonSchedulingManager';
import { OwnerBookingAgenda } from './OwnerBookingAgenda';
import { formatPriceAzn } from '../utils/salonFilters';
import {
  APPROVAL_STATUS_META,
  CITY_OPTIONS,
  COVER_IMAGE_OPTIONS,
  DEFAULT_WORKING_HOURS,
  SALON_TYPE_OPTIONS,
  validateSalonRegistrationAll,
  type SalonEditInput,
  type SalonServiceDraft,
  type SalonValidationErrors,
} from '../utils/salonRegistration';
import { ImageWithFallback } from './ImageWithFallback';
import { SalonBookLogo } from './SalonBookLogo';

interface MySalonsPageProps {
  onNavigate: (view: AppView) => void;
}

function salonToEditInput(salon: Salon): SalonEditInput {
  return {
    name: salon.name,
    categories: [...salon.categories],
    unisex: salon.unisex,
    salonType: salon.salonType ?? (salon.category === 'barber' ? 'barber' : 'beauty'),
    tagline: salon.tagline,
    description: salon.description,
    city: salon.city,
    district: salon.district,
    address: salon.address,
    businessPhone: salon.phone,
    instagramHandle: salon.instagramHandle,
    coverImageKey: salon.coverImageKey,
    isOpenNow: salon.isOpenNow,
    workingHours:
      salon.workingHours.length > 0
        ? salon.workingHours.map((w) => ({ ...w }))
        : DEFAULT_WORKING_HOURS.map((w) => ({ ...w })),
    services:
      salon.services.length > 0
        ? salon.services.map((s) => ({
            id: s.id,
            category: s.category,
            name: s.name,
            description: s.description,
            durationMinutes: s.durationMinutes,
            priceAzn: s.priceAzn,
            isActive: s.isActive !== false,
          }))
        : [
            {
              id: `srv-${Date.now().toString(36)}`,
              category: DATA.d06c0b90642,
              name: '',
              description: '',
              durationMinutes: 45,
              priceAzn: 25,
            },
          ],
  };
}

type SalonMenuSection = 'details' | 'photos' | 'services' | 'staff' | 'schedules' | 'preview' | 'share' | 'subscription';

const salonMenuIcons = {
  profile:Building2,operations:Settings2,account:CreditCard,
  details:ClipboardList,photos:Image,services:Scissors,staff:Users,
  schedules:CalendarClock,preview:Eye,share:Link2,subscription:CreditCard,
} as const;

const salonMenuGroups = [
  {label:'profile',sections:['details','photos']},
  {label:'operations',sections:['services','staff','schedules']},
  {label:'account',sections:['preview','share','subscription']},
] as const;

export function MySalonsPage({ onNavigate }: MySalonsPageProps) {
  useSiteLanguage();
  const {
    user,
    authReady,
    authActionLoading,
    authError,
    signIn,
    ownerSalons,
    ownerSalonsLoading,
    ownerSalonsError,
    refreshApprovedSalons,
  } = useFirebase();

  const [editingSalonId, setEditingSalonId] = useState<string | null>(null);
  const [menuSection,setMenuSection] = useState<SalonMenuSection>('details');
  const [mobileDetail,setMobileDetail] = useState(false);
  const [editDraft, setEditDraft] = useState<SalonEditInput | null>(null);
  const [editErrors, setEditErrors] = useState<SalonValidationErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessId, setSaveSuccessId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Salon owner real-time bookings ("Gələn randevular")
  const [ownerBookings, setOwnerBookings] = useState<BookingRecord[]>([]);
  const [ownerBookingsLoading, setOwnerBookingsLoading] = useState(false);
  const [ownerBookingsError, setOwnerBookingsError] = useState<string | null>(
    null
  );
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(
    null
  );
  const [bookingActionError, setBookingActionError] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (!authReady || !user) {
      setOwnerBookings([]);
      setOwnerBookingsLoading(false);
      setOwnerBookingsError(null);
      return;
    }

    setOwnerBookingsLoading(true);
    setOwnerBookingsError(null);
    const unsub = subscribeToOwnerBookings(
      user.uid,
      (list) => {
        setOwnerBookings(list);
        setOwnerBookingsLoading(false);
      },
      () => {
        setOwnerBookingsLoading(false);
        setOwnerBookingsError(
          tx("mySalons.me201bb7bdd")
        );
      }
    );
    return () => unsub();
  }, [authReady, user]);

  const handleOwnerBookingStatusChange = async (
    booking: BookingRecord,
    nextStatus: BookingStatus
  ) => {
    setBookingActionError(null);
    setUpdatingBookingId(booking.id);
    try {
      await updateBookingStatusInFirestore(booking, nextStatus);
    } catch (error) {
      setBookingActionError(
        error instanceof Error && error.message
          ? error.message
          : tx("mySalons.m904918be38")
      );
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const startEditing = (salon: Salon, section:SalonMenuSection = 'details') => {
    if (isSaving) return;
    setEditingSalonId(salon.id);
    setMenuSection(section);
    setMobileDetail(section!=='details');
    setEditDraft(salonToEditInput(salon));
    setEditErrors({});
    setSaveError(null);
    setSaveSuccessId(null);
  };

  const cancelEditing = () => {
    if (isSaving) return;
    if (editingSalonId) document.getElementById('salon-manage-'+editingSalonId)?.focus({preventScroll:true});
    setEditingSalonId(null);
    setEditDraft(null);
    setEditErrors({});
    setSaveError(null);
  };

  const handleServiceChange = (
    index: number,
    patch: Partial<SalonServiceDraft>
  ) => {
    setEditDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        services: prev.services.map((srv, idx) =>
          idx === index ? { ...srv, ...patch } : srv
        ),
      };
    });
  };

  const handleAddService = () => {
    setEditDraft((prev) => {
      if (!prev || prev.services.length >= 20) return prev;
      return {
        ...prev,
        services: [
          ...prev.services,
          {
            id: `srv-${Date.now().toString(36)}-${prev.services.length + 1}`,
            category: DATA.d06c0b90642,
            name: '',
            description: '',
            durationMinutes: 45,
            priceAzn: 30,
          },
        ],
      };
    });
  };

  const handleRemoveService = (index: number) => {
    setEditDraft((prev) => {
      if (!prev || prev.services.length <= 1) return prev;
      return {
        ...prev,
        services: prev.services.filter((_, idx) => idx !== index),
      };
    });
  };

  const handleWorkingHourChange = (
    index: number,
    patch: { hours?: string; isClosed?: boolean }
  ) => {
    setEditDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        workingHours: prev.workingHours.map((wh, idx) =>
          idx === index ? { ...wh, ...patch } : wh
        ),
      };
    });
  };

  const handleSaveEdit = async (e: FormEvent, salonId: string) => {
    e.preventDefault();
    if (!editDraft) return;

    const preserveSchedule = ownerSalons.find(salon=>salon.id===salonId)?.approvalStatus==='approved';
    const {errors}=validateSalonRegistrationAll(editDraft);
    if (preserveSchedule) {
      delete errors.workingHours;
      delete errors.services;
    }
    if (Object.keys(errors).length) {
      setEditErrors(errors);
      if (errors.workingHours) setMenuSection('schedules');
      else if (errors.services) setMenuSection('services');
      else setMenuSection('details');
      setSaveError(
        tx("mySalons.m5af167e64c")
      );
      return;
    }

    setEditErrors({});
    setSaveError(null);
    setIsSaving(true);
    try {
      await updateOwnerSalonInFirestore(salonId, editDraft, {preserveSchedule});
      await refreshApprovedSalons();
      setEditDraft(null);
      setEditingSalonId(null);
      document.getElementById('salon-manage-'+salonId)?.focus({preventScroll:true});
      setSaveSuccessId(salonId);
    } catch {
      setSaveError(
        tx("mySalons.mce241a3a8d")
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (!authReady) {
    return (
      <div className="sb-quiet-page max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-[96px]">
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
            {tx("mySalons.madc9cabd67")}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="sb-quiet-page max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-[84px] lg:py-[120px]">
        <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 sm:p-10 space-y-5">
          <div className="space-y-2.5 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[color:var(--sb-accent)]">
              <SalonBookLogo variant="mark" tone="dark" size="xs" decorative />
              <span>{tx("mySalons.m19b1609643")}</span>
            </div>
            <Reveal as="h1" className="text-2xl sm:text-3xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-page-title">
              {tx("mySalons.m22fafd19ba")}</Reveal>
            <p className="sb-copy text-sm sm:text-base text-[color:var(--sb-muted)] leading-relaxed">{tx("mySalons.md525e794fa")}</p>
          </div>

          {authError && (
            <div
              role="alert"
              className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-3.5 text-xs font-medium text-[color:var(--danger)]"
            >
              {systemText(authError)}
            </div>
          )}

          <div data-button-group className="flex flex-wrap gap-3 pt-1">
            <Button variant="primary" loading={authActionLoading}
              type="button"
              disabled={authActionLoading}
              onClick={() => void signIn()}
              className="disabled:opacity-60"
            >
              {authActionLoading
                ? tx("mySalons.mffeddb51b7")
                : tx("mySalons.mf78308711a")}
            </Button>
            <Button variant="primary"
              type="button"
              onClick={() => onNavigate({ name: 'registerSalon' })}
              className="sb-button-primary inline-flex"
            >
              {tx("mySalons.m776d1595ef")}</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sb-quiet-page sb-container sb-workspace py-[60px] lg:py-[96px] space-y-[48px]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[color:var(--sb-border)]">
        <div className="space-y-2 min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[color:var(--sb-accent)] min-w-0">
            <SalonBookLogo variant="mark" tone="dark" size="xs" decorative />
            <span className="truncate">
              {tx("mySalons.m8978329711") + " "}<span className="break-all">{user.email}</span>
            </span>
          </div>
          <Reveal as="h1" className="text-3xl sm:text-4xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-page-title">
            {tx("mySalons.mf5a3917218")}</Reveal>
          
        </div>

        <Button
          type="button"
          onClick={() => onNavigate({ name: 'registerSalon' })}
          className={editingSalonId ? 'sb-button-outline inline-flex' : 'sb-button-primary inline-flex'}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{tx("mySalons.m776d1595ef")}</span>
        </Button>
      </div>

      <BookingNotificationsPanel key={user.uid} uid={user.uid} scope="owner" bookings={ownerBookings} loading={ownerBookingsLoading} error={ownerBookingsError} />

      {ownerSalonsError && (
        <div
          role="alert"
          className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-4 text-xs sm:text-sm font-medium text-[color:var(--danger)]"
        >
          {systemText(ownerSalonsError)}
        </div>
      )}

      {ownerSalonsLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-10 text-center space-y-2"
        >
          <p className="text-sm font-semibold text-[color:var(--sb-ink)]">
            {tx("mySalons.mf73b340e7d")}</p>
        </div>
      ) : ownerSalons.length === 0 ? (
        <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-10 text-center max-w-2xl mx-auto space-y-5">
          <div className="w-12 h-12 rounded-[18px] bg-[var(--sb-soft)] text-[color:var(--sb-accent)] flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2 min-w-0">
            <Reveal as="h2" className="text-xl font-bold text-[color:var(--sb-ink)] sb-heading">
              {tx("mySalons.m686744b0e5")}</Reveal>
            <p className="sb-copy text-sm text-[color:var(--sb-muted)] leading-relaxed">{tx("mySalons.m9f887bbbdf")}</p>
          </div>
          <Button variant="secondary"
            type="button"
            onClick={() => onNavigate({ name: 'registerSalon' })}
            className="sb-button-outline inline-flex"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{tx("mySalons.m776d1595ef")}</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {ownerSalons.map((salon) => {
            const statusKey = salon.approvalStatus ?? 'pending';
            const statusMeta = APPROVAL_STATUS_META[statusKey];
            const isApproved = statusKey === 'approved';
            const isEditing = editingSalonId === salon.id && editDraft !== null;
            const isScheduleSection = menuSection==='services'||menuSection==='staff'||menuSection==='schedules';
            const showDraft = menuSection==='details'||(!isApproved&&isScheduleSection);
            const menuId = 'salon-management-'+salon.id;
            const justSaved = saveSuccessId === salon.id;
            const activeServicesCount = salon.services.filter(
              (s) => s.isActive !== false
            ).length;
            const activeStaffCount = salon.staff.filter(
              (m) => m.isActive !== false
            ).length;

            return (
              <Reveal still as="article"
                key={salon.id}
                className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden sb-panel"
              >
                {/* Top Summary Card */}
                <div className="p-6 flex flex-col lg:flex-row gap-6" data-managing={isEditing || undefined}>
                  <div hidden={isEditing} className="w-full lg:w-56 aspect-[4/3] rounded-tl-[48px] rounded-br-md overflow-hidden bg-[var(--sb-soft)] shrink-0 border border-[color:var(--sb-border)]">
                    <ImageWithFallback
                      loading="lazy"
                      src={salon.coverImage}
                      alt={salon.name}
                      fallbackTitle={salon.name}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold">
                          <span className="text-[color:var(--sb-accent)]">
                            {systemText(salon.categoryLabel)}{salon.unisex ? tx("mySalons.me5a1e7d18e") : ''}
                          </span>
                          <span aria-hidden="true" className="text-[color:var(--sb-ink)]/25">
                            ·
                          </span>
                          <span
                            className={
                              statusMeta.tone === 'approved'
                                ? 'text-[color:var(--success)]'
                                : statusMeta.tone === 'rejected'
                                ? 'text-[color:var(--sb-error)]'
                                : 'text-[color:var(--sb-accent)]'
                            }
                          >
                            {tx("mySalons.m755c8b2a9f") + " "}{systemText(statusMeta.label)}
                          </span>
                        </div>
                        <Reveal as="h2" className="text-xl sm:text-2xl font-bold text-[color:var(--sb-ink)] break-words sb-heading">
                          <span className="sb-name">{salon.name}</span>
                        </Reveal>
                        <p className="text-sm text-[color:var(--sb-muted)]">{salon.tagline}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isEditing ? (
                          <Button variant="ghost"
                            type="button"
                            onClick={cancelEditing}
                            id={'salon-manage-'+salon.id} aria-expanded="true" aria-controls={menuId}
                            className="inline-flex items-center gap-1.5"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{tx("mySalons.mc1cf914661")}</span>
                          </Button>
                        ) : (
                          <Button variant="secondary"
                            type="button"
                            onClick={() => startEditing(salon)}
                            id={'salon-manage-'+salon.id} aria-expanded="false" aria-controls={menuId}
                            className="inline-flex items-center gap-1.5"
                          >
                            <Menu className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{tx("mySalons.mf644f2065b")}</span>
                          </Button>
                        )}
                      </div>
                    </div>

                    <div hidden={isEditing} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-[color:var(--sb-muted)] pt-2 border-t border-[color:var(--sb-border)]">
                      <div className="inline-flex items-center gap-1.5">
                        <MapPin
                          className="w-3.5 h-3.5 text-[color:var(--sb-accent)] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {salon.address}, {salon.district}, {systemText(salon.city)}
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-1.5 tabular-nums">
                        <Phone
                          className="w-3.5 h-3.5 text-[color:var(--sb-accent)] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{salon.phone}</span>
                      </div>
                      <div className="inline-flex items-center gap-1.5 tabular-nums">
                        <Scissors
                          className="w-3.5 h-3.5 text-[color:var(--sb-accent)] shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {activeServicesCount} {" " + tx("mySalons.m2e3c72b8e1")}{' '}
                          {formatPriceAzn(salon.startingPriceAzn)}{tx("mySalons.m5b878152ec")}</span>
                      </div>
                      <div className="inline-flex items-center gap-1.5 tabular-nums">
                        <Users
                          className="w-3.5 h-3.5 text-[color:var(--sb-accent)] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{activeStaffCount} {" " + tx("mySalons.m8a1ff8c8da")}</span>
                      </div>
                    </div>

                    <div hidden={isEditing} className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-3 flex items-start gap-2.5 text-xs text-[color:var(--sb-muted)]">
                      <Lock
                        className="w-3.5 h-3.5 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p>
                        {systemText(statusMeta.description)}{' '}
                        {!isApproved &&
                          tx("mySalons.mcbb3050f5c")}
                        {tx("mySalons.me9b5b41690")}</p>
                    </div>

                    {justSaved && (
                      <div
                        role="status"
                        className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-3 flex items-center gap-2 text-xs font-semibold text-[color:var(--sb-ink)]"
                      >
                        <CheckCircle2
                          className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {tx("mySalons.mef4533977a")}</span>
                      </div>
                    )}
                  </div>
                </div>

                {isEditing && editDraft && (
                  <section id={menuId} aria-label={tx('salonManagement.menu')}
                    className="tirmo-salon-management" data-mobile-detail={mobileDetail || undefined}
                    onKeyDown={event=>{if(event.key==='Escape'&&!event.defaultPrevented){event.stopPropagation();cancelEditing();}}}>
                    <nav className="tirmo-salon-management-nav" aria-label={tx('salonManagement.menu')}>
                      {salonMenuGroups.map(group=>{
                        const GroupIcon=salonMenuIcons[group.label];
                        return <div key={group.label}>
                          <h3><GroupIcon size={15} aria-hidden="true"/>{tx('salonManagement.'+group.label)}</h3>
                          {group.sections.filter(section=>section!=='staff'||isApproved).map(section=>{
                            const Icon=salonMenuIcons[section];
                            return <button key={section} type="button" aria-pressed={menuSection===section}
                              disabled={isSaving} onClick={()=>{setMenuSection(section);setMobileDetail(true);}}>
                              <Icon size={16} aria-hidden="true"/><span>{tx('salonManagement.'+section)}</span>
                            </button>;
                          })}
                        </div>;
                      })}
                    </nav>
                    <div className="tirmo-salon-management-panel">
                      <Button variant="ghost" className="tirmo-salon-management-back"
                        disabled={isSaving} onClick={()=>setMobileDetail(false)}>{tx('salonManagement.back')}</Button>
                      <h3 className="tirmo-salon-management-title">{tx('salonManagement.'+menuSection)}</h3>
                      {menuSection==='photos'&&<SalonPhotoManager salon={salon}/>}
                      {menuSection==='share'&&<SalonSharePanel salon={salon}/>}
                      {menuSection==='subscription'&&<SalonSubscriptionPanel salonId={salon.id} approved={isApproved}/>}
                      {menuSection==='preview'&&<Button variant="secondary" iconRight={ArrowRight}
                        onClick={()=>onNavigate({name:'profile',salonSlug:salon.slug})}>{tx('mySalons.mda2d75bd15')}</Button>}
                      {isApproved&&<div hidden={!isScheduleSection}>
                        <SalonSchedulingManager salon={salon} bookings={ownerBookings} bookingsLoading={ownerBookingsLoading}
                          bookingsError={ownerBookingsError} onClose={cancelEditing} onSaved={refreshApprovedSalons}
                          initialTab={isScheduleSection?menuSection:'services'} onTabChange={setMenuSection}/>
                      </div>}
                      <div hidden={!showDraft}>
                  <form
                    onSubmit={(e) => void handleSaveEdit(e, salon.id)}
                    noValidate
                    className="space-y-5"
                  >
                    {saveError && (
                      <div
                        role="alert"
                        className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-3.5 text-xs font-medium text-[color:var(--danger)]"
                      >
                        {systemText(saveError)}
                      </div>
                    )}
                    <div hidden={menuSection!=='details'} className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        
                        <Reveal as="h3" className="text-lg font-bold text-[color:var(--sb-ink)] sb-heading-small">
                          <span className="sb-name">{salon.name}</span> {" " + tx("mySalons.m82306cdcf8")}</Reveal>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[color:var(--sb-ink)] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={editDraft.isOpenNow}
                          onChange={(e) =>
                            setEditDraft((p) =>
                              p ? { ...p, isOpenNow: e.target.checked } : p
                            )
                          }
                          className="w-4 h-4 accent-[#392B26] rounded"
                        />
                        <span>{tx("mySalons.m1c47f71b27")}</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                          {tx("mySalons.m23baf33a65")}</label>
                        <input
                          type="text"
                          maxLength={100}
                          value={editDraft.name}
                          onChange={(e) =>
                            setEditDraft((p) =>
                              p ? { ...p, name: e.target.value } : p
                            )
                          }
                          className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                        />
                        {editErrors.name && (
                          <p className="text-xs text-[color:var(--sb-error)] mt-1">
                            {systemText(editErrors.name)}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                          {tx("mySalons.m4893483272")}</label>
                        <select
                          value={editDraft.salonType}
                          onChange={(e) =>
                            setEditDraft((p) =>
                              p
                                ? { ...p, salonType: e.target.value as SalonType }
                                : p
                            )
                          }
                          className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                        >
                          {SALON_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {systemText(opt.label)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <SalonCategorySelector categories={editDraft.categories ?? []} unisex={editDraft.unisex ?? false} error={editErrors.categories} onChange={value => setEditDraft(previous => previous ? {...previous, ...value} : previous)} />

                    <div>
                      <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                        {tx("mySalons.m95693325ec")}</label>
                      <input
                        type="text"
                        maxLength={200}
                        value={editDraft.tagline}
                        onChange={(e) =>
                          setEditDraft((p) =>
                            p ? { ...p, tagline: e.target.value } : p
                          )
                        }
                        className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                      />
                      {editErrors.tagline && (
                        <p className="text-xs text-[color:var(--sb-error)] mt-1">
                          {systemText(editErrors.tagline)}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                        {tx("mySalons.m7cc6f0f417")}</label>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={editDraft.description}
                        onChange={(e) =>
                          setEditDraft((p) =>
                            p ? { ...p, description: e.target.value } : p
                          )
                        }
                        className="w-full p-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                      />
                      {editErrors.description && (
                        <p className="text-xs text-[color:var(--sb-error)] mt-1">
                          {systemText(editErrors.description)}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                          {tx("mySalons.mcf8543f367")}</label>
                        <select
                          value={editDraft.city}
                          onChange={(e) =>
                            setEditDraft((p) =>
                              p ? { ...p, city: e.target.value as CityName } : p
                            )
                          }
                          className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                        >
                          {CITY_OPTIONS.map((city) => (
                            <option key={city} value={city}>
                              {systemText(city)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                          {tx("mySalons.mb21ce01c84")}</label>
                        <input
                          type="text"
                          maxLength={80}
                          value={editDraft.district}
                          onChange={(e) =>
                            setEditDraft((p) =>
                              p ? { ...p, district: e.target.value } : p
                            )
                          }
                          className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                        />
                        {editErrors.district && (
                          <p className="text-xs text-[color:var(--sb-error)] mt-1">
                            {systemText(editErrors.district)}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                          {tx("mySalons.mad318e9401")}</label>
                        <select
                          value={editDraft.coverImageKey}
                          onChange={(e) =>
                            setEditDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    coverImageKey: e.target
                                      .value as SalonEditInput['coverImageKey'],
                                  }
                                : p
                            )
                          }
                          className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                        >
                          {COVER_IMAGE_OPTIONS.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {systemText(opt.label)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                          {tx("mySalons.m78d9957b0a")}</label>
                        <input
                          type="text"
                          maxLength={180}
                          value={editDraft.address}
                          onChange={(e) =>
                            setEditDraft((p) =>
                              p ? { ...p, address: e.target.value } : p
                            )
                          }
                          className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                        />
                        {editErrors.address && (
                          <p className="text-xs text-[color:var(--sb-error)] mt-1">
                            {systemText(editErrors.address)}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                          {tx("mySalons.m8adc272d32")}</label>
                        <input
                          type="tel"
                          maxLength={30}
                          value={editDraft.businessPhone}
                          onChange={(e) =>
                            setEditDraft((p) =>
                              p ? { ...p, businessPhone: e.target.value } : p
                            )
                          }
                          className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] tabular-nums"
                        />
                        {editErrors.businessPhone && (
                          <p className="text-xs text-[color:var(--sb-error)] mt-1">
                            {systemText(editErrors.businessPhone)}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                          {tx("mySalons.mbad57ef783")}</label>
                        <input
                          type="text"
                          maxLength={60}
                          value={editDraft.instagramHandle}
                          onChange={(e) =>
                            setEditDraft((p) =>
                              p ? { ...p, instagramHandle: e.target.value } : p
                            )
                          }
                          className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                        />
                      </div>
                    </div>

                    </div>

                    {/* Working hours */}
                    <div hidden={menuSection!=='schedules'} className="space-y-2.5">
                      <span className="block text-xs font-semibold text-[color:var(--sb-ink)]">
                        {tx("mySalons.mdc618a8b50")}</span>
                      <div className="divide-y divide-[#392B26]/10 border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-card)]">
                        {editDraft.workingHours.map((wh, index) => (
                          <div
                            key={wh.dayLabel}
                            className="p-2.5 px-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <span className="font-semibold text-[color:var(--sb-ink)]">
                              {systemText(wh.dayLabel)}
                            </span>
                            <div className="flex items-center gap-3">
                              <label className="inline-flex items-center gap-1.5 text-[color:var(--sb-muted)] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(wh.isClosed)}
                                  onChange={(e) =>
                                    handleWorkingHourChange(index, {
                                      isClosed: e.target.checked,
                                    })
                                  }
                                  className="w-3.5 h-3.5 accent-[#392B26]"
                                />
                                <span>{tx("mySalons.md3134d26e7")}</span>
                              </label>
                              <TimeRangeFields value={wh.hours} disabled={Boolean(wh.isClosed)} label={systemText(wh.dayLabel)} onChange={hours=>handleWorkingHourChange(index,{hours})}/>
                            </div>
                          </div>
                        ))}
                      </div>
                      {editErrors.workingHours && (
                        <p className="text-xs text-[color:var(--sb-error)]">
                          {systemText(editErrors.workingHours)}
                        </p>
                      )}
                    </div>

                    {/* Services */}
                    <div hidden={menuSection!=='services'} className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[color:var(--sb-ink)]">
                          {tx("mySalons.m7deff58ce1")}{editDraft.services.length})
                        </span>
                        <Button variant="secondary"
                          type="button"
                          disabled={editDraft.services.length >= 20}
                          onClick={handleAddService}
                          className="inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{tx("mySalons.m9a524b9fae")}</span>
                        </Button>
                      </div>

                      <div className="space-y-2.5">
                        {editDraft.services.map((srv, idx) => (
                          <div
                            key={srv.id}
                            className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                          >
                            <div className="sm:col-span-4">
                              <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                                {tx("mySalons.m1d97c9fec3")}</label>
                              <input
                                type="text"
                                maxLength={100}
                                value={srv.name}
                                onChange={(e) =>
                                  handleServiceChange(idx, {
                                    name: e.target.value,
                                  })
                                }
                                className="w-full h-9 px-2.5 text-xs bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                                {tx("mySalons.m2812c5c764")}</label>
                              <input
                                type="text"
                                maxLength={60}
                                value={serviceDisplayText(srv.category)}
                                onChange={(e) =>
                                  handleServiceChange(idx, {
                                    category: e.target.value,
                                  })
                                }
                                className="w-full h-9 px-2.5 text-xs bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                                {tx("mySalons.m604a1a7277")}</label>
                              <input
                                type="number"
                                min={10}
                                max={360}
                                value={srv.durationMinutes}
                                onChange={(e) =>
                                  handleServiceChange(idx, {
                                    durationMinutes: Number(e.target.value),
                                  })
                                }
                                className="w-full h-9 px-2.5 text-xs bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded tabular-nums"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                                {tx("mySalons.m6a780a2e12")}</label>
                              <input
                                type="number"
                                min={1}
                                max={10000}
                                value={srv.priceAzn}
                                onChange={(e) =>
                                  handleServiceChange(idx, {
                                    priceAzn: Number(e.target.value),
                                  })
                                }
                                className="w-full h-9 px-2.5 text-xs bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded tabular-nums"
                              />
                            </div>
                            <div className="sm:col-span-1 flex justify-end">
                              {editDraft.services.length > 1 && (
                                <Button variant="ghost" iconOnly
                                  type="button"
                                  aria-label={tx("mySalons.mf14d0691d5")}
                                  onClick={() => handleRemoveService(idx)}
                                  className=""
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                      {editErrors.services && (
                        <p className="text-xs text-[color:var(--sb-error)]">
                          {systemText(editErrors.services)}
                        </p>
                      )}
                    </div>

                    <div data-button-group className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-[color:var(--sb-border)]">
                      <Button variant="ghost" loading={isSaving}
                        type="button"
                        disabled={isSaving}
                        onClick={cancelEditing}
                        className=""
                      >
                        {tx("mySalons.m94727eacbd")}</Button>
                      <Button variant="primary" loading={isSaving}
                        type="submit"
                        disabled={isSaving}
                        className="disabled:opacity-60"
                      >
                        {isSaving
                          ? tx("mySalons.mcac6f16d6e")
                          : tx("mySalons.m9c5e199c2c")}
                      </Button>
                    </div>
                  </form>
                      </div>
                    </div>
                  </section>
                )}
              </Reveal>
            );
          })}
        </div>
      )}

      {ownerSalons.length > 0 && <OwnerBusinessPanel salons={ownerSalons} bookings={ownerBookings} loading={ownerBookingsLoading} error={ownerBookingsError} />}

      <ManualBookingPanel salons={ownerSalons} />

      {/* Owner Appointment Dashboard ("Gələn randevular") */}
      {ownerSalons.length > 0 && (
        <OwnerBookingAgenda
          ownerSalons={ownerSalons}
          ownerBookings={ownerBookings}
          ownerBookingsLoading={ownerBookingsLoading}
          ownerBookingsError={ownerBookingsError}
          bookingActionError={bookingActionError}
          updatingBookingId={updatingBookingId}
          handleOwnerBookingStatusChange={handleOwnerBookingStatusChange}
        />
      )}
    </div>
  );
}

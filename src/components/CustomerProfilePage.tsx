import {bookingCalendarEvent,downloadBookingCalendarEvent} from '../utils/bookingCalendar';
import {parseCustomerAge} from '../utils/customerProfile';
import {CustomerScore} from './RatingControls';
import {BookingWaitlist} from './BookingWaitlist';
import {ProfilePhotoEditor} from './ProfilePhotoEditor';
import {SalonBookLogo} from './SalonBookLogo';
import {LanguageSwitcher} from './LanguageSwitcher';
import {SalonCoverImage} from './SalonCoverImage';
import {Button} from './ui/Button.jsx';
import {displayLegacyProfileName} from '../config/brand';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx,formatDate,formatClock } from "../i18n/core";
import {scrollElementTo} from '../utils/scrollController';
import { Reveal } from './Reveal';
import { BookingNotificationsPanel } from './BookingNotificationsPanel';
import { cancellationPolicyLabel } from '../utils/cancellationPolicy';
import { RescheduleBookingControl } from './RescheduleBookingControl';
import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  subscribeToCustomerBookings,
  updateBookingStatusInFirestore,
} from '../services/salonService';
import type { AppView, BookingRecord } from '../types/salon';
import { getBakuClock,formatIsoDateAz } from '../utils/availability';
import { BOOKING_STATUS_META } from '../utils/bookingEngine';
import {
  formatProfileDateAz,
  getProfileInitials,
  validateCustomerProfileInput,
} from '../utils/customerProfile';
import { formatDurationAz, formatPriceAzn } from '../utils/salonFilters';

interface CustomerProfilePageProps {
  onNavigate: (view: AppView) => void;
  viewTab?: 'profile' | 'bookings';
}

export function CustomerProfilePage({ onNavigate,viewTab='profile' }: CustomerProfilePageProps) {
  useSiteLanguage();
  const {
    user,approvedSalons,
    authReady,
    authActionLoading,
    authError,
    customerProfile,
    profileLoading,
    profileError,
    isAdmin,
    signOut,
    updateProfile,
  } = useFirebase();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [age,setAge] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    phone?: string;
  }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Customer real-time bookings ("Randevularım")
  const [rescheduleRequest,setRescheduleRequest]=useState<{bookingId:string;sequence:number}|null>(null);
  const [bookingTab,setBookingTab]=useState<'upcoming'|'past'>('upcoming');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    if (customerProfile) {
      setDisplayName(customerProfile.displayName);
      setPhone(customerProfile.phone);
      setAge(customerProfile.age===undefined?'':String(customerProfile.age));
    } else if (user) {
      setDisplayName(user.displayName || tx("account.m20b5d7376c"));
    }
  }, [customerProfile, user]);

  useEffect(() => {
    if (!authReady || !user) {
      setBookings([]);
      setBookingsLoading(false);
      setBookingsError(null);
      return;
    }

    setBookingsLoading(true);
    setBookingsError(null);
    const unsub = subscribeToCustomerBookings(
      user.uid,
      (list) => {
        setBookings(list);
        setBookingsLoading(false);
      },
      () => {
        setBookingsLoading(false);
        setBookingsError(
          tx("account.m33fb442c22")
        );
      }
    );

    return () => unsub();
  }, [authReady, user]);

  useEffect(() => {
    if (user && window.location.hash === '#randevularim') {
      const el = document.getElementById('randevularim');
      if (el) {
        scrollElementTo(el,!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
    }
  }, [user]);

  const handleCancelBooking = async (booking: BookingRecord) => {
    setCancelError(null);
    setCancellingId(booking.id);
    try {
      await updateBookingStatusInFirestore(booking, 'cancelled');
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : tx("account.ma47e36f903"));
    } finally {
      setCancellingId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveSuccess(false);
    setSaveError(null);

    const validation = validateCustomerProfileInput({ displayName, phone });
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      return;
    }

    const parsedAge=parseCustomerAge(age);
    if(customerProfile?.role==='customer'&&parsedAge===undefined){setSaveError(tx('reputation.invalidAge'));return;}
    setFieldErrors({});
    setIsSaving(true);
    const ok = await updateProfile({ displayName, phone, age: parsedAge });
    setIsSaving(false);

    if (ok) {
      setSaveSuccess(true);
    } else {
      setSaveError(
        tx("account.m2978583ee8")
      );
    }
  };

  const handleSignOutClick = async () => {
    await signOut();
    onNavigate({ name: 'login' });
  };

  if (!authReady || (user && profileLoading && !customerProfile)) {
    return (
      <div className="sb-quiet-page max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-[96px]">
        <div
          role="status"
          aria-live="polite"
          className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-10 text-center space-y-2"
        >
          <p className="text-sm font-semibold text-[color:var(--sb-ink)]">
            {tx("account.md9d2e49763")}</p>
          
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="sb-quiet-page max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-[84px] lg:py-[120px]">
        <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 sm:p-10 space-y-5">
          <div className="space-y-2">
            
            <Reveal as="h1" className="text-2xl sm:text-3xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-page-title">
              {tx("account.m9b25e7ab96")}</Reveal>
            <p className="sb-copy text-sm sm:text-base text-[color:var(--sb-muted)] leading-relaxed">{tx("account.mbd077bccd9")}</p>
          </div>
          <div data-button-group className="flex flex-wrap gap-3 pt-1">
            <Button variant="primary"
              type="button"
              onClick={() => onNavigate({ name: 'login' })}
              className="sb-button-primary inline-flex"
            >
              {tx("account.m4d3c23a47a")}</Button>
            <Button variant="secondary"
              type="button"
              onClick={() => onNavigate({ name: 'directory' })}
              className="sb-button-outline inline-flex"
            >
              {tx("account.m336c1d2931")}</Button>
          </div>
        </div>
      </div>
    );
  }

  const effectiveName =
    displayLegacyProfileName(customerProfile?.displayName || user.displayName || tx("account.m20b5d7376c"));
  const effectiveEmail = customerProfile?.email || user.email || '';
  const effectivePhoto = customerProfile?.photoURL || user.photoURL || '';

  const today=getBakuClock().dateIso;
  const upcoming=bookings.filter(b=>(b.status==='pending'||b.status==='confirmed')&&b.appointmentDate>=today);
  const past=bookings.filter(b=>!upcoming.some(row=>row.id===b.id));
  const visibleBookings=bookingTab==='upcoming'?upcoming:past;
  return <div className={'sk-customer-layout '+(viewTab==='bookings'?'is-bookings':'is-profile')}>
  {viewTab==='profile'&&<aside className="sk-customer-sidebar"><SalonBookLogo size="sm" className="sk-brand" onNavigateHome={()=>onNavigate({name:'home'})}/><nav><Button variant="ghost" iconLeft={Calendar} onClick={()=>onNavigate({name:'directory'})}>{tx('nav.m89034ad216')}</Button><Button variant="ghost" iconLeft={CalendarCheck2} onClick={()=>onNavigate({name:'customerProfile',tab:'bookings'})}>{tx('account.mfe1e63ffb9')}</Button><Button variant="ghost" iconLeft={UserIcon} aria-current="page">{tx('common.m6f229e7ae2')}</Button>{customerProfile?.role==='salon_owner'&&<Button variant="ghost" onClick={()=>onNavigate({name:'ownerDashboard'})}>{tx('ownerPanel.title')}</Button>}{isAdmin&&<Button variant="ghost" onClick={()=>onNavigate({name:'admin'})}>{tx('nav.mfccea7edda')}</Button>}<Button variant="ghost" onClick={()=>onNavigate({name:'about'})}>{tx('closing.about')}</Button></nav><Button variant="ghost" iconLeft={LogOut} onClick={()=>void handleSignOutClick()}>{tx('account.m778a7ba29f')}</Button></aside>}
  <div className="sk-customer-main"><header className="sk-customer-topbar"><span>{viewTab==='bookings'?tx('account.mfe1e63ffb9'):tx('common.m6f229e7ae2')}</span><LanguageSwitcher/><span className="sk-mini-avatar">{getProfileInitials(effectiveName)}</span></header>
  <div className="sk-customer-content"><h1 id={viewTab==='bookings'?'randevularim':undefined}>{tx(viewTab==='bookings'?'account.mfe1e63ffb9':'common.m6f229e7ae2')}</h1>{(authError||profileError)&&<p className="sk-alert" role="alert">{systemText(authError||profileError||'')}</p>}
  {viewTab==='profile'?<section className="sk-profile-card"><div className="sk-profile-identity"><div><h2>{effectiveName}</h2><p>{effectiveEmail}</p><span className="sk-role">{tx('accountRole.'+(isAdmin?'admin':customerProfile?.role??'customer'))}</span></div></div><ProfilePhotoEditor key={user.uid} uid={user.uid} name={effectiveName} fallback={effectivePhoto}/>
  <form onSubmit={handleSubmit} noValidate><div className="sk-profile-form-heading"><h2>{tx('photoProfile.accountTitle')}</h2><p>{tx('photoProfile.accountDescription')}</p></div><label>{tx('account.m380a8e5d7d')}<input id="customer-display-name" autoComplete="name" maxLength={80} value={displayName} onChange={event=>{setDisplayName(event.target.value);setSaveSuccess(false);}} aria-invalid={Boolean(fieldErrors.displayName)}/></label>{fieldErrors.displayName&&<p className="sk-alert" role="alert">{fieldErrors.displayName}</p>}<label>{tx('emailAccount.phone')}<input id="customer-phone" autoComplete="tel" type="tel" maxLength={30} value={phone} onChange={event=>{setPhone(event.target.value);setSaveSuccess(false);}} aria-invalid={Boolean(fieldErrors.phone)}/></label>{fieldErrors.phone&&<p className="sk-alert" role="alert">{fieldErrors.phone}</p>}{customerProfile?.role==='customer'&&<><label>{tx('reputation.age')}<input id="customer-age" inputMode="numeric" required value={age} onChange={event=>{setAge(event.target.value);setSaveSuccess(false);}}/></label><div className="tirmo-profile-score"><span>{tx('reputation.customerScore')}</span> <CustomerScore uid={user.uid}/></div></>}<div className="sk-profile-language"><span>{tx('sketch.language')}</span><LanguageSwitcher variant="row"/></div>{saveSuccess&&<p className="sk-success-note" role="status">{tx('account.mbcdc37b717')}</p>}{saveError&&<p className="sk-alert" role="alert">{systemText(saveError)}</p>}<div className="sk-profile-actions"><Button variant="primary" type="submit" loading={isSaving} disabled={isSaving}>{tx('ownerPanel.save')}</Button><Button variant="secondary" type="button" iconLeft={LogOut} loading={authActionLoading} onClick={()=>void handleSignOutClick()}>{tx('account.m778a7ba29f')}</Button></div></form></section>:
  <section aria-labelledby="randevularim" className="sk-my-bookings"><div className="sk-booking-tabs" role="group" aria-label={tx('account.mfe1e63ffb9')}><button type="button" aria-pressed={bookingTab==='upcoming'} onClick={()=>setBookingTab('upcoming')}>{tx('sketch.upcoming')} ({upcoming.length})</button><button type="button" aria-pressed={bookingTab==='past'} onClick={()=>setBookingTab('past')}>{tx('sketch.past')} ({past.length})</button></div>{(bookingsError||cancelError)&&<p className="sk-alert" role="alert">{systemText(bookingsError||cancelError||'')}</p>}
  {bookingsLoading?<div className="sk-empty" role="status">{tx('account.mc333714e42')}</div>:visibleBookings.length===0?<div className="sk-empty"><CalendarCheck2 size={32}/><h2>{tx('account.m22f1f65b15')}</h2><Button variant="secondary" onClick={()=>onNavigate({name:'directory'})}>{tx('forest.guestBrowse')}</Button></div>:<div className="sk-booking-list">{visibleBookings.map(booking=>{const salon=approvedSalons.find(s=>s.id===booking.salonId);const meta=BOOKING_STATUS_META[booking.status];const cancelling=cancellingId===booking.id;
    const calendar=bookingTab==='upcoming'&&booking.status==='confirmed'
      ?bookingCalendarEvent(booking,salon?[systemText(salon.city),salon.district,salon.address].filter(Boolean).join(', '):'')
      :null;
    return <article className="sk-customer-booking" key={booking.id}>{salon?<div className="sk-customer-booking-photo"><SalonCoverImage salonId={salon.id} src={salon.coverImage} alt={booking.salonName} className="sk-cover-image"/></div>:<div className="sk-customer-booking-photo sk-booking-placeholder"><Calendar size={32}/></div>}<div className="sk-customer-booking-details"><div><h2>{booking.salonName}</h2><span className={'sk-status '+booking.status}>{systemText(meta.label)}</span></div><p className="sk-customer-booking-date"><Calendar size={16}/><span>{formatDate(new Date(booking.appointmentDate+'T12:00:00+04:00'),{day:'numeric',month:'long',year:'numeric',weekday:'long'})}<time>{formatClock(booking.appointmentTime)}{booking.endTime?'–'+formatClock(booking.endTime):''}</time></span></p><p className="sk-customer-booking-service"><Clock size={16}/>{booking.serviceNames.join(' · ')} · {formatDurationAz(booking.totalDurationMinutes)}</p><p className="sk-customer-booking-staff"><UserIcon size={16}/>{booking.staffName}</p>{booking.note&&<details><summary>{tx('sketch.note')}</summary><p>{booking.note}</p></details>}</div><div className="sk-customer-booking-actions"><strong>{formatPriceAzn(booking.totalPriceAzn)}</strong>{salon&&bookingTab==='past'&&<Button variant="secondary" onClick={()=>onNavigate({name:'profile',salonSlug:salon.slug,
    repeat:{id:booking.id,serviceIds:booking.serviceIds,staffId:booking.staffId}})}>{tx('bookingExtras.repeat')}</Button>}
    {calendar&&<Button variant="secondary" iconLeft={CalendarPlus} onClick={()=>downloadBookingCalendarEvent(calendar)}>{tx('bookingFinish.calendar')}</Button>}
    <RescheduleBookingControl booking={booking} disabled={cancelling} openRequest={rescheduleRequest?.bookingId===booking.id?rescheduleRequest.sequence:undefined}/>{(booking.status==='pending'||booking.status==='confirmed')&&<Button variant="danger-ghost" disabled={cancelling} loading={cancelling} onClick={()=>void handleCancelBooking(booking)}>{tx('common.m94727eacbd')}</Button>}</div></article>;})}</div>}
  <details className="sk-booking-policy-details"><summary>{tx('sketch.bookingConditions')}</summary>{[...new Set(bookings.map(b=>cancellationPolicyLabel(b.cancellationNoticeHours)))].map(text=><p key={text}>{text}</p>)}</details><BookingWaitlist key={'waitlist:'+user.uid} uid={user.uid} onNavigate={onNavigate}/><BookingNotificationsPanel key={user.uid} uid={user.uid} scope="customer" bookings={bookings} loading={bookingsLoading} error={bookingsError}
    onReschedule={bookingId=>{
      setBookingTab('upcoming');
      setRescheduleRequest(previous=>({bookingId,sequence:(previous?.sequence??0)+1}));
    }}/></section>}
 </div></div></div>;
}

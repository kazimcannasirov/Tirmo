import {StaffProfileLinks} from './StaffProfilePage';
import {CustomerScore,RatingStars,ScoreBadge} from './RatingControls';
import {ShareSheet} from './ShareSheet';
import {canShareSalon,salonShareUrl} from '../utils/salonSharing';
import {reputationScore} from '../utils/reputation';
import {SalonFavoriteButton} from './SalonFavoriteButton';
import {SalonPhotoCarousel,SalonPhotoGallery} from './SalonPhotoGallery';
import {BookingWaitlist} from './BookingWaitlist';
import {BookingResultCard} from './BookingResultCard';
import {RescheduleBookingControl} from './RescheduleBookingControl';
import {Button} from './ui/Button.jsx';
import {displayLegacyProfileName} from '../config/brand';
import {serviceDisplayText} from '../utils/serviceDisplay';
import {formatClock} from '../i18n/core';
import {formatLegacyDateLabel} from '../i18n/core';
import {formatNumber} from '../i18n/core';
import {localizeDemoSalon} from '../data/demoTranslations';
import {systemText} from "../i18n/core";
import { i18n } from '../i18n/core';
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { salonCategoryLabel } from '../utils/salonCategories';
import {scrollElementTo} from '../utils/scrollController';
import { Reveal } from './Reveal';
import { notifySuccess } from './MotionEnhancer';
import { useSalonPhotos } from '../hooks/useSalonPhotos';
import { useCallback, useRef, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarClock,
  Check,
  Clock,
  Coffee,
  LogIn,
  MapPin,
  Phone,
  Plus,
  Star,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { useSalonBookingStatus } from '../hooks/useSalonBookingStatus';
import {
  addSalonReviewInFirestore,
  createBookingInFirestore,
  fetchRealBookingsForAvailability,
  fetchSlotLocksByGetDocs,
  subscribeToSalonReviews,
  subscribeToPublicSalon,
  subscribeToCustomerBookings,
  type AvailabilityBookingScope,
} from '../services/salonService';
import type {
  AppView,
  BookingRecord,
  Salon,
  SalonReview,
  SlotLockRecord,
} from '../types/salon';
import {
  bookingCalendarEndDate,
  buildAvailabilityCalendarDays,
  calculateDynamicAvailabilityForDate,
  formatIsoDateAz,
  getBakuClock,
  getQualifiedStaffForServices,
  type AvailableTimeSlot,
} from '../utils/availability';
import {
  BookingConflictError,
  validateBookingSubmissionInput,
  type BookingInputValidationResult,
} from '../utils/bookingEngine';
import {
  calculateSelectionTotals,
  formatDurationAz,
  formatPriceAzn,
  getSelectedServices,
  groupServicesByCategory,
  toggleServiceSelection,
} from '../utils/salonFilters';
import {
  getPublicActiveServices,
  summarizeStaffScheduleAz,
} from '../utils/salonScheduling';
import { IMAGE_SIZES } from '../data/salonImages';
import { AvailabilityCalendarPicker } from './AvailabilityCalendarPicker';

interface SalonProfilePageProps {
  salon: Salon;
  repeat?: Pick<BookingRecord,'id'|'serviceIds'|'staffId'>;
  initialDateIso?: string;
  initialTime?: string;
  initialServiceId?: string;
  initialStaffId?: string;
  approvedSalons: Salon[];
  onSelectSalon: (slug: string) => void;
  onBackToDirectory: () => void;
  onNavigate?: (view: AppView) => void;
}

export function SalonProfilePage({
  salon:initialSalon,
  repeat,
  initialDateIso,
  initialTime,
  initialServiceId,
  initialStaffId,
  approvedSalons,
  onSelectSalon,
  onBackToDirectory,
  onNavigate,
}: SalonProfilePageProps) {
  useSiteLanguage();
  const [liveSalon,setLiveSalon]=useState<Salon|null>(null);
  useEffect(()=>{
    if(initialSalon.isDemo||initialSalon.approvalStatus!=='approved')return;
    return subscribeToPublicSalon(initialSalon.id,setLiveSalon);
  },[initialSalon.id,initialSalon.isDemo,initialSalon.approvalStatus]);
  const salon=localizeDemoSalon(liveSalon?.id===initialSalon.id?liveSalon:initialSalon);
  const {
    user,
    authReady,
    authActionLoading,
    authError,
    customerProfile,
    isAdmin,
    signIn,
    refreshApprovedSalons,
  } = useFirebase();

  const isApprovedReal = !salon.isDemo && salon.approvalStatus === 'approved';
  const activeServices = useMemo(
    () => getPublicActiveServices(salon.services),
    [i18n.language, salon.services]
  );

  const {photos: salonPhotos,ready:photosReady} = useSalonPhotos(salon.id,true,!salon.isDemo);
  const [galleryIndex, setGalleryIndex] = useState<number|null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() => {
    if (initialServiceId) return activeServices.some(service=>service.id===initialServiceId)?[initialServiceId]:[];
    if (repeat) return activeServices.filter(service=>repeat.serviceIds.includes(service.id)).map(service=>service.id);
    const service = initialStaffId
      ? activeServices.find(candidate=>getQualifiedStaffForServices(salon,[candidate]).some(staff=>staff.id===initialStaffId))
      : activeServices[0];
    return service ? [service.id] : [];
  });

  const selectedServices = useMemo(
    () => getSelectedServices(activeServices, selectedServiceIds),
    [i18n.language, activeServices, selectedServiceIds]
  );
  const qualifiedStaff = useMemo(
    () => getQualifiedStaffForServices(salon, selectedServices),
    [i18n.language, salon, selectedServices]
  );

  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(
    () => initialServiceId ? null : repeat ? qualifiedStaff.find(member=>member.id===repeat.staffId)?.id??null
      : qualifiedStaff.find(member=>member.id===initialStaffId)?.id??qualifiedStaff[0]?.id??null
  );

  // Let the route reset finish before moving to the preselected specialist's calendar.
  const [openStaffCalendar,setOpenStaffCalendar] = useState(Boolean(initialServiceId||initialStaffId&&initialStaffId===selectedStaffId));
  useEffect(()=>{
    if(!openStaffCalendar)return;
    let scrollFrame=0;
    const frame=requestAnimationFrame(()=>{
      scrollFrame=requestAnimationFrame(()=>{
        const target=document.getElementById('availability-heading');
        scrollElementTo(target,false);
        target?.focus({preventScroll:true});
        setOpenStaffCalendar(false);
      });
    });
    return ()=>{cancelAnimationFrame(frame);cancelAnimationFrame(scrollFrame);};
  },[openStaffCalendar]);

  // Keep selectedStaffId valid if service selection changes qualified staff list
  useEffect(() => {
    if (
      selectedStaffId !== null &&
      !qualifiedStaff.some((m) => m.id === selectedStaffId)
    ) {
      setSelectedStaffId(qualifiedStaff[0]?.id ?? null);
    }
  }, [qualifiedStaff, selectedStaffId]);

  // Asia/Baku live clock (updates every 30s so elapsed slots drop out automatically)
  const [bakuClock, setBakuClock] = useState(() => getBakuClock());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setBakuClock(getBakuClock());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const [selectedDateIso, setSelectedDateIso] = useState<string>(
    () => initialDateIso && /^\d{4}-\d{2}-\d{2}$/.test(initialDateIso) && initialDateIso >= bakuClock.dateIso
      && initialDateIso <= bookingCalendarEndDate(bakuClock.dateIso) ? initialDateIso : bakuClock.dateIso
  );
  const [selectedSlot, setSelectedSlot] = useState<AvailableTimeSlot | null>(
    null
  );

  // Real Firestore bookings & slotLocks state (never mixed with fake/demo bookings)
  const [realBookings, setRealBookings] = useState<BookingRecord[]>([]);
  const [slotLocks, setSlotLocks] = useState<SlotLockRecord[]>([]);
  const [slotLocksActive, setSlotLocksActive] = useState(false);
  const [bookingScope, setBookingScope] = useState<AvailabilityBookingScope>(
    salon.isDemo ? 'demo_none' : isApprovedReal ? 'public_unauthenticated' : 'not_approved'
  );
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);

  // Booking confirmation form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [bookingNote, setBookingNote] = useState('');
  const [bookingFieldErrors, setBookingFieldErrors] = useState<
    BookingInputValidationResult['errors']
  >({});
  const [isBookingSubmitting, setIsBookingSubmitting] = useState(false);
  const acceptingBookings = useSalonBookingStatus(salon.id, isApprovedReal);
  const [bookingSubmitError, setBookingSubmitError] = useState<string | null>(
    null
  );
  const [confirmedBooking, setConfirmedBooking] =
    useState<BookingRecord | null>(null);

  useEffect(() => {
    const profileName = customerProfile?.displayName || user?.displayName || '';
    const profilePhone = customerProfile?.phone || '';
    if (profileName && !customerName.trim()) {
      setCustomerName(profileName);
    }
    if (profilePhone && !customerPhone.trim()) {
      setCustomerPhone(profilePhone);
    }
  }, [customerProfile, user]);

  const candidateLockStaff = useMemo(() => {
    if (selectedStaffId) {
      return qualifiedStaff.filter((m) => m.id === selectedStaffId);
    }
    return qualifiedStaff;
  }, [i18n.language, qualifiedStaff, selectedStaffId]);

  const reloadAvailabilityData = useCallback(async () => {
    if (!isApprovedReal) return;
    try {
      const [locks, res] = await Promise.all([
        user
          ? fetchSlotLocksByGetDocs({
              salon,
              staffMembers: candidateLockStaff,
              dateIso: selectedDateIso,
            })
          : Promise.resolve([]),
        fetchRealBookingsForAvailability({ salon, user, isAdmin, isSalonOwner: customerProfile?.uid===user?.uid&&customerProfile?.role==='salon_owner' }),
      ]);
      setSlotLocks(locks);
      setSlotLocksActive(Boolean(user));
      setRealBookings(res.bookings);
      setBookingScope(res.scope);
    } catch {
      setSlotLocksActive(false);
    }
  }, [isApprovedReal, user, salon, candidateLockStaff, selectedDateIso, isAdmin, customerProfile?.uid, customerProfile?.role]);

  // Deterministic getDoc() point lookups for /slotLocks/{lockId} on selected date & staff (signed-in users)
  useEffect(() => {
    if (!authReady) return;
    if (!isApprovedReal || !user) {
      setSlotLocks([]);
      setSlotLocksActive(false);
      return;
    }

    let cancelled = false;
    fetchSlotLocksByGetDocs({
      salon,
      staffMembers: candidateLockStaff,
      dateIso: selectedDateIso,
    })
      .then((locks) => {
        if (cancelled) return;
        setSlotLocks(locks);
        setSlotLocksActive(true);
      })
      .catch(() => {
        if (cancelled) return;
        setSlotLocks([]);
        setSlotLocksActive(false);
        setBookingsError(
          tx("salon.mf123e693f8")
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, isApprovedReal, user, salon, candidateLockStaff, selectedDateIso]);

  useEffect(() => {
    if (!authReady) return;
    if (salon.isDemo) {
      setRealBookings([]);
      setBookingScope('demo_none');
      setBookingsLoading(false);
      setBookingsError(null);
      return;
    }
    if (!isApprovedReal) {
      setRealBookings([]);
      setBookingScope('not_approved');
      setBookingsLoading(false);
      setBookingsError(null);
      return;
    }

    let cancelled = false;
    setBookingsLoading(true);
    setBookingsError(null);

    fetchRealBookingsForAvailability({ salon, user, isAdmin, isSalonOwner: customerProfile?.uid===user?.uid&&customerProfile?.role==='salon_owner' })
      .then((res) => {
        if (cancelled) return;
        setRealBookings(res.bookings);
        setBookingScope(res.scope);
      })
      .catch(() => {
        if (cancelled) return;
        setRealBookings([]);
        setBookingScope(user ? 'own_only' : 'public_unauthenticated');
        setBookingsError(
          tx("salon.mc72af69368")
        );
      })
      .finally(() => {
        if (!cancelled) setBookingsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, salon, isApprovedReal, user, isAdmin, customerProfile?.uid, customerProfile?.role]);

  // Live Firestore reviews merged with static demo reviews
  const [liveReviews, setLiveReviews] = useState<SalonReview[]>([]);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState(false);
  const [reviewBookings,setReviewBookings] = useState<{uid:string;rows:BookingRecord[]}>();
  useEffect(()=>{
    if (!user || !isApprovedReal || user.uid===salon.ownerUid) return;
    return subscribeToCustomerBookings(user.uid,rows=>setReviewBookings({uid:user.uid,rows}),
      ()=>setReviewBookings({uid:user.uid,rows:[]}));
  },[user,isApprovedReal,salon.ownerUid]);
  const reviewBooking = reviewBookings && reviewBookings.uid===user?.uid
    ? reviewBookings.rows.find(row=>row.salonId===salon.id&&row.status==='completed'&&!row.salonReviewed
        &&!liveReviews.some(review=>review.id===row.id))
    : undefined;

  useEffect(() => {
    if (!isApprovedReal) {
      setLiveReviews([]);
      return;
    }
    const unsub = subscribeToSalonReviews(salon.id, (reviews) => {
      setLiveReviews(reviews);
    });
    return () => unsub();
  }, [salon.id, isApprovedReal]);

  useEffect(()=>{if(confirmedBooking?.id)notifySuccess(tx("salon.me124872cbd"));},[confirmedBooking?.id]);

  const allReviews = [...liveReviews, ...salon.reviews];

  const defaultGallery =
    salon.galleryImages.length > 0 ? salon.galleryImages : salon.coverImage ? [salon.coverImage] : [];
  const customGallery = ['cover','gallery-1','gallery-2','gallery-3','gallery-4'].map(key=>salonPhotos[key]).filter(Boolean);
  const gallery = [...new Set(customGallery.length ? customGallery : salon.isDemo ? defaultGallery : [])];
  const activeImage = gallery[0];

  const groupedServices = groupServicesByCategory(activeServices);
  const totals = calculateSelectionTotals(selectedServices);
  const selectedStaff =
    qualifiedStaff.find((m) => m.id === selectedStaffId) ?? null;
  const selectedStaffSchedule = selectedStaff
    ? summarizeStaffScheduleAz(selectedStaff.weeklySchedule)
    : null;

  // Dynamic calendar + time-slot calculation in Asia/Baku timezone (realBookings + slotLocks)
  const calendarDays = useMemo(
    () =>
      buildAvailabilityCalendarDays({
        salon,
        selectedServices,
        selectedStaffId,
        realBookings,
        slotLocks,
        bakuClock,
      }),
    [i18n.language, salon, selectedServices, selectedStaffId, realBookings, slotLocks, bakuClock]
  );

  // Auto-advance selected date if it rolled behind Baku today
  useEffect(() => {
    if (selectedDateIso < bakuClock.dateIso) {
      setSelectedDateIso(bakuClock.dateIso);
      setSelectedSlot(null);
    }
  }, [bakuClock.dateIso, selectedDateIso]);

  const dayAvailability = useMemo(
    () =>
      calculateDynamicAvailabilityForDate({
        salon,
        selectedServices,
        selectedStaffId,
        dateIso: selectedDateIso,
        realBookings,
        slotLocks,
        bakuClock,
      }),
    [i18n.language, 
      salon,
      selectedServices,
      selectedStaffId,
      selectedDateIso,
      realBookings,
      slotLocks,
      bakuClock,
    ]
  );

  const requestedTime = useRef(initialTime);
  useEffect(() => {
    const time = requestedTime.current;
    if (!time) return;
    if (selectedDateIso !== initialDateIso || !selectedServiceIds.includes(initialServiceId ?? '')) return;
    const slot = dayAvailability.slots.find(candidate => candidate.startTime === time);
    if (slot) {
      requestedTime.current = undefined;
      setSelectedSlot(slot);
    }
  }, [dayAvailability.slots, initialDateIso, initialServiceId, selectedDateIso, selectedServiceIds]);

  // Clear selectedSlot if it is no longer valid under updated duration/staff/date/locks
  useEffect(() => {
    if (
      selectedSlot &&
      !dayAvailability.slots.some(
        (s) =>
          s.startTime === selectedSlot.startTime &&
          s.endTime === selectedSlot.endTime
      )
    ) {
      setSelectedSlot(null);
    }
  }, [dayAvailability.slots, selectedSlot]);

  const handleToggleService = (serviceId: string) => {
    requestedTime.current = undefined;
    setSelectedServiceIds((prev) => toggleServiceSelection(prev, serviceId));
    setSelectedSlot(null);
    setBookingSubmitError(null);
    setConfirmedBooking(null);
  };

  const handleSelectStaff = (staffId: string | null) => {
    requestedTime.current = undefined;
    setSelectedStaffId(staffId);
    setSelectedSlot(null);
    setBookingSubmitError(null);
    setConfirmedBooking(null);
  };

  const handleConfirmBooking = async (e: FormEvent) => {
    e.preventDefault();
    setBookingSubmitError(null);
    setConfirmedBooking(null);

    if (!isApprovedReal) {
      setBookingSubmitError(
        tx("salon.m5ce576107b")
      );
      return;
    }

    if (acceptingBookings === false) {
      setBookingSubmitError(tx("salon.m7c3b9d21a5"));
      return;
    }

    if (!user) {
      setBookingSubmitError(
        tx("salon.m2acc9f3462")
      );
      return;
    }

    const validation = validateBookingSubmissionInput({
      serviceIds: selectedServices.map((s) => s.id),
      totalDurationMinutes: totals.totalDurationMinutes,
      dateIso: selectedDateIso,
      appointmentTime: selectedSlot?.startTime ?? null,
      customerName,
      customerPhone,
      note: bookingNote,
    });

    if (!validation.isValid) {
      setBookingFieldErrors(validation.errors);
      setBookingSubmitError(
        validation.errors.services ||
          validation.errors.dateTime ||
          tx("salon.m1c8ce59885")
      );
      return;
    }

    setBookingFieldErrors({});
    setIsBookingSubmitting(true);

    try {
      const created = await createBookingInFirestore({
        salon,
        customerName,
        customerPhone,
        staffId: selectedStaffId,
        serviceIds: selectedServices.map((s) => s.id),
        appointmentDate: selectedDateIso,
        appointmentTime: selectedSlot!.startTime,
        note: bookingNote,
      });

      setConfirmedBooking(created);
      setSelectedSlot(null);
      setBookingNote('');
      await reloadAvailabilityData();
    } catch (err) {
      await reloadAvailabilityData();
      if (err instanceof BookingConflictError) {
        setBookingSubmitError(err.message);
      } else {
        setBookingSubmitError(
          tx("salon.mc55da39edd")
        );
      }
    } finally {
      setIsBookingSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !reviewBooking || reviewSubmitting || reviewComment.trim().length < 3) return;
    setReviewError(false);
    setReviewSubmitting(true);
    try {
      await addSalonReviewInFirestore(reviewBooking.id,reviewRating,reviewComment);
      void refreshApprovedSalons();
      setReviewComment('');
      setReviewRating(5);
    } catch {
      setReviewError(true);
    } finally {
      setReviewSubmitting(false);
    }
  };

  const salonScore = reputationScore(salon.reviewCount>0 ? salon.rating : undefined);
  const shareUrl = canShareSalon(salon) ? salonShareUrl(window.location.href,salon.slug) : null;
  const selectedDateFormatted = formatIsoDateAz(selectedDateIso);
  const salonPhone = salon.phone.replace(/[^+\d]/g, '');

  if(confirmedBooking)return <BookingResultCard key={confirmedBooking.id} initialBooking={confirmedBooking}
    salon={salon} customerUid={user?.uid} onBookings={onNavigate?()=>onNavigate({name:'customerProfile',tab:'bookings'}):undefined}
    onReturn={()=>setConfirmedBooking(null)}/>;
  return <div className="sk-page sk-salon-page tirmo-salon-page" data-mobile-booking={isApprovedReal&&acceptingBookings!==false?'true':undefined}><Button variant="ghost" iconLeft={ArrowLeft} onClick={onBackToDirectory}>{tx('nav.m89034ad216')}</Button>
  <header className={`sk-salon-header${activeImage ? "" : " sk-salon-header-text-only"}`}>{activeImage&&<SalonPhotoCarousel key={JSON.stringify(gallery)} images={gallery} salonName={salon.name} onOpen={setGalleryIndex}/>}<div className="sk-salon-introduction"><div><h1>{salon.name}</h1>{isApprovedReal&&<SalonFavoriteButton salonId={salon.id} salonName={salon.name}/>}<span className={'sk-status '+(isApprovedReal?'confirmed':'pending')}>{tx(isApprovedReal?'salon.mb6a53e5068':salon.isDemo?'salon.mf9e3acee59':'salon.m3a8fe77896')}</span></div><p><MapPin size={16}/>{salon.district} · {salon.address}</p><p><Star size={16}/>{isApprovedReal?(salon.reviewCount>0?<ScoreBadge score={salonScore}/>:tx('bookingExperience.noReviews')):formatNumber(salon.rating,{maximumFractionDigits:1})} · {salon.categories.map(salonCategoryLabel).join(' · ')}</p><p><Clock size={16}/>{salon.todayHours}</p>{salonPhone && acceptingBookings!==false && <a href={'tel:'+salonPhone}><Phone size={16}/>{salon.phone}</a>}{shareUrl&&<div className="tirmo-salon-share"><ShareSheet url={shareUrl} title={salon.name}/></div>}{!activeImage&&photosReady&&<p>{tx('salonPhotoMissing')}</p>}</div></header>
  {galleryIndex!==null&&gallery.length>0&&<SalonPhotoGallery images={gallery} salonName={salon.name} initialIndex={Math.min(galleryIndex,gallery.length-1)} onClose={()=>setGalleryIndex(null)}/>}
  {isApprovedReal&&<StaffProfileLinks salon={salon} photos={salonPhotos}/>}
  {acceptingBookings===false?<section className="sk-white-panel tirmo-booking-status" aria-label={tx('bookingExperience.phoneOnly')}>
    <p>{tx('salon.m7c3b9d21a5')}</p>
    {salonPhone&&<Button as="a" variant="primary" iconLeft={Phone} href={'tel:'+salonPhone}>{tx('bookingExperience.callSalon')}</Button>}
  </section>:<>
  {isApprovedReal&&!user&&<p className="sk-white-panel tirmo-booking-status">{tx('bookingExperience.googleHint')}</p>}
  {repeat&&<p className="sk-white-panel">{tx('bookingExtras.repeatHint')}</p>}
  <nav className="sk-booking-steps" aria-label={tx('design.bookingSteps')}>{[['services-heading','sketch.service'],['staff-heading','sketch.specialist'],['availability-heading','sketch.time'],['randevu-formasi','design.confirmStep']].map(([id,key],index)=><button type="button" key={id} onClick={()=>{const target=document.getElementById(id);scrollElementTo(target,!window.matchMedia('(prefers-reduced-motion: reduce)').matches);target?.focus({preventScroll:true});}}><span aria-hidden="true">{index+1}</span>{tx(key)}</button>)}</nav>
  <div className="sk-booking-columns tirmo-booking-layout"><div className="tirmo-booking-main"><div className="sk-service-staff"><section className="sk-white-panel" aria-labelledby="services-heading"><h2 id="services-heading" tabIndex={-1}>{tx('sketch.selectServices')}</h2>{activeServices.length?activeServices.map(service=><label className="sk-service-choice" key={service.id} data-selected={selectedServiceIds.includes(service.id)}><input type="checkbox" checked={selectedServiceIds.includes(service.id)} onChange={()=>handleToggleService(service.id)}/><span title={serviceDisplayText(service.description)}>{service.name}</span><small>{formatDurationAz(service.durationMinutes)}</small><strong>{formatPriceAzn(service.priceAzn)}</strong></label>):<p>{tx('salon.mc3ba5b2edd')}</p>}</section>
  <section className="sk-white-panel" aria-labelledby="staff-heading"><h2 id="staff-heading" tabIndex={-1}>{tx('sketch.selectSpecialist')}</h2><Button surface className="sk-specialist-choice" aria-pressed={selectedStaffId===null} onClick={()=>handleSelectStaff(null)}><UserCheck size={22}/><span>{tx('salon.m7e250a0a9c')}</span><i/></Button>{qualifiedStaff.map(member=><Button surface className="sk-specialist-choice" key={member.id} aria-pressed={selectedStaffId===member.id} onClick={()=>handleSelectStaff(member.id)}>{salonPhotos['staff-'+member.id]?<img src={salonPhotos['staff-'+member.id]} alt="" width={36} height={36}/>:<span className="sk-specialist-initial">{member.fullName.charAt(0)}</span>}<span>{member.fullName}<small><Star size={12}/>{member.rating>0?formatNumber(member.rating,{maximumFractionDigits:1}):'—'} · {systemText(member.role)}</small></span><i/></Button>)}{selectedStaff?.weeklySchedule&&<details className="sk-working-schedule"><summary>{tx('ownerPanel.hours')}</summary>{selectedStaff.weeklySchedule.map(day=><p key={day.dayKey}><span>{systemText(day.dayLabel)}</span><span>{day.isDayOff?tx('ownerPanel.closed'):day.startTime+'–'+day.endTime}</span></p>)}</details>}<Button variant="secondary" className="sk-go-to-availability" iconRight={ArrowRight} onClick={()=>{const target=document.getElementById('availability-heading');scrollElementTo(target,!window.matchMedia('(prefers-reduced-motion: reduce)').matches);target?.focus({preventScroll:true});}}>{tx('design.chooseTime')}</Button></section></div>
  <div className="sk-booking-calendar-column">          <AvailabilityCalendarPicker
            isDemoSalon={Boolean(salon.isDemo)}
            isApprovedRealSalon={isApprovedReal}
            selectedDateIso={selectedDateIso}
            onSelectDate={(dateIso) => {
              requestedTime.current = undefined;
              if(dateIso!==selectedDateIso)setSelectedSlot(null);
              setSelectedDateIso(dateIso);
              setBookingSubmitError(null);
              setConfirmedBooking(null);
            }}
            selectedSlotStartTime={selectedSlot?.startTime ?? null}
            onSelectSlot={(slot) => {
              requestedTime.current = undefined;
              setSelectedSlot(slot);
              setBookingSubmitError(null);
              setConfirmedBooking(null);
            }}
            calendarDays={calendarDays}
            dayAvailability={dayAvailability}
            bookingsLoading={bookingsLoading}
            bookingsError={bookingsError}
            bookingScope={bookingScope}
            slotLocksActive={slotLocksActive}
            selectedStaffName={selectedStaff?.fullName ?? null}
          />
          {isApprovedReal&&selectedServices.length>0&&!bookingsLoading&&!bookingsError&&
            <BookingWaitlist key={user?.uid??'guest'} uid={user?.uid} selection={{salonId:salon.id,dateIso:selectedDateIso}} onNavigate={onNavigate}/>}
          </div></div>
  <aside tabIndex={-1} id="randevu-formasi" data-lenis-prevent className="sk-white-panel sk-booking-summary"><h2>{tx('sketch.bookingDetails')}</h2><ul className="sk-summary-services">{selectedServices.map(service=><li key={service.id}><span>{service.name}<small>{formatDurationAz(service.durationMinutes)}</small></span><Button variant="ghost" iconOnly iconLeft={Trash2} aria-label={tx('salon.m6d8caa4ce0',{v0:service.name})} onClick={()=>handleToggleService(service.id)}/></li>)}</ul>{bookingFieldErrors.services&&<p className="sk-alert" role="alert">{bookingFieldErrors.services}</p>}<dl className="sk-booking-facts"><div><dt>{tx('sketch.specialist')}</dt><dd>{selectedStaff?.fullName??tx('salon.m7e250a0a9c')}</dd></div><div><dt>{tx('sketch.date')}</dt><dd>{selectedDateFormatted.longLabel}</dd></div><div><dt>{tx('sketch.time')}</dt><dd>{selectedSlot?selectedSlot.startTime+'–'+selectedSlot.endTime:'—'}</dd></div></dl>{bookingFieldErrors.dateTime&&<p className="sk-alert" role="alert">{bookingFieldErrors.dateTime}</p>}                <form
                  onSubmit={handleConfirmBooking}
                  noValidate
                  className="sk-confirm-form"
                >
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between text-[color:var(--sb-muted)]">
                      <span>{tx("salon.m1d7c021244")}</span>
                      <span className="font-medium text-[color:var(--sb-ink)] tabular-nums">
                        {formatDurationAz(totals.totalDurationMinutes)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[color:var(--sb-ink)]">
                        {tx("salon.m446b1fab09")}</span>
                      <span className="sb-display text-3xl text-[color:var(--sb-ink)] tabular-nums">
                        {formatPriceAzn(totals.totalPriceAzn)}
                      </span>
                    </div>
                  </div>

                  {!isApprovedReal ? (
                    <div className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-3.5 space-y-1.5 text-xs text-[color:var(--sb-muted)] leading-relaxed">
                      <p className="font-semibold text-[color:var(--sb-ink)]">
                        {salon.isDemo
                          ? tx("salon.mb5227da993")
                          : tx("salon.mcdcd51818b")}
                      </p>
                      <p>
                        {salon.isDemo
                          ? tx("salon.m05e9fb2193")
                          : tx("salon.m5463ac3a27")}
                      </p>
                    </div>
                  ) : !user ? (
                    <div className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-3">
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-[color:var(--sb-ink)]">
                          {tx("salon.m16dbfbfade")}</p>
                        <p className="sb-copy text-xs text-[color:var(--sb-muted)] leading-relaxed">{tx("salon.m182530a883")}</p>
                      </div>
                      {authError && (
                        <p
                          role="alert"
                          className="text-xs font-medium text-[color:var(--danger)]"
                        >
                          {systemText(authError)}
                        </p>
                      )}
                      <Button variant="primary" loading={authActionLoading}
                        type="button"
                        disabled={authActionLoading}
                        onClick={() => void signIn()}
                        className="w-full inline-flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {authActionLoading
                            ? tx("salon.mffeddb51b7")
                            : tx("salon.m38b749c6be")}
                        </span>
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-1">
                      <div>
                        <div className="sb-floating-field">
                        <input
                          id="booking-customer-name"
                          autoComplete="name"
                          aria-invalid={Boolean(bookingFieldErrors.customerName)}
                          aria-describedby={bookingFieldErrors.customerName ? "booking-customer-name-error" : undefined}
                          type="text"
                          maxLength={80}
                          value={displayLegacyProfileName(customerName)}
                          onChange={(e) => {
                            setCustomerName(e.target.value);
                            if (bookingFieldErrors.customerName) {
                              setBookingFieldErrors((prev) => ({
                                ...prev,
                                customerName: undefined,
                              }));
                            }
                          }}
                          placeholder={tx("salon.m67144e9d2d")}
                          className="w-full h-11 px-3 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)] focus:outline-none"
                        />
                        <label
                          htmlFor="booking-customer-name"
                          className="sb-floating-label"
                        >
                          {tx("salon.m3ecec291ac")}</label>
                        </div>
                        {bookingFieldErrors.customerName && (
                          <p id="booking-customer-name-error"
                            role="alert"
                            className="text-xs font-medium text-[color:var(--sb-error)] mt-1"
                          >
                            {systemText(bookingFieldErrors.customerName)}
                          </p>
                        )}
                      </div>

                      <div>
                        <div className="sb-floating-field">
                        <input
                          id="booking-customer-phone"
                          aria-invalid={Boolean(bookingFieldErrors.customerPhone)}
                          aria-describedby={bookingFieldErrors.customerPhone ? "booking-customer-phone-error" : undefined}
                          type="tel"
                          maxLength={30}
                          value={customerPhone}
                          onChange={(e) => {
                            setCustomerPhone(e.target.value);
                            if (bookingFieldErrors.customerPhone) {
                              setBookingFieldErrors((prev) => ({
                                ...prev,
                                customerPhone: undefined,
                              }));
                            }
                          }}
                          placeholder="+994 50 123 45 67"
                          className="w-full h-11 px-3 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)] focus:outline-none tabular-nums"
                        />
                        <label
                          htmlFor="booking-customer-phone"
                          className="sb-floating-label"
                        >
                          {tx("salon.m55e4456eec")}</label>
                        </div>
                        {bookingFieldErrors.customerPhone && (
                          <p id="booking-customer-phone-error"
                            role="alert"
                            className="text-xs font-medium text-[color:var(--sb-error)] mt-1"
                          >
                            {systemText(bookingFieldErrors.customerPhone)}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="booking-note"
                          className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1"
                        >
                          {tx("salon.mfe51b7abf7")}</label>
                        <textarea
                          id="booking-note"
                          aria-invalid={Boolean(bookingFieldErrors.note)}
                          aria-describedby={bookingFieldErrors.note ? "booking-note-error" : undefined}
                          rows={2}
                          maxLength={300}
                          value={bookingNote}
                          onChange={(e) => {
                            setBookingNote(e.target.value);
                            if (bookingFieldErrors.note) {
                              setBookingFieldErrors((prev) => ({
                                ...prev,
                                note: undefined,
                              }));
                            }
                          }}
                          placeholder={tx("salon.m3f2c6aa4c7")}
                          className="w-full p-2.5 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)] focus:outline-none"
                        />
                        {bookingFieldErrors.note && (
                          <p id="booking-note-error"
                            role="alert"
                            className="text-xs font-medium text-[color:var(--sb-error)] mt-1"
                          >
                            {systemText(bookingFieldErrors.note)}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {bookingSubmitError && (
                    <div
                      role="alert"
                      className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-3 flex items-start gap-2 text-xs font-medium text-[color:var(--danger)]"
                    >
                      <AlertCircle
                        className="w-4 h-4 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{systemText(bookingSubmitError)}</span>
                    </div>
                  )}

                  <Button variant="primary" size="lg" fullWidth loading={isBookingSubmitting}
                    flip
                    type="submit"
                    disabled={
                      !isApprovedReal ||
                      !user ||
                      isBookingSubmitting ||
                      selectedServices.length === 0 ||
                      !selectedSlot
                    }
                    aria-busy={isBookingSubmitting}
                    className="sb-button-primary w-full disabled:opacity-50"
                  >
                    {isBookingSubmitting
                      ? tx("salon.m58a965b034")
                      : tx("salon.m86f9841598")}
                  </Button>
                </form></aside></div>
  {isApprovedReal&&<div className="tirmo-mobile-booking-bar" data-state={selectedSlot&&selectedServices.length>0?'ready':'setup'}>
    <div className="tirmo-mobile-booking-facts" aria-live="polite">
      <strong>{selectedServices.length?formatPriceAzn(totals.totalPriceAzn):'—'}</strong>
      <span>{selectedSlot?`${formatClock(selectedSlot.startTime)}–${formatClock(selectedSlot.endTime)}`:selectedServices.length?formatDurationAz(totals.totalDurationMinutes):tx('sketch.service')}</span>
    </div>
    <Button variant="primary" onClick={()=>{
      const targetId=!selectedServices.length?'services-heading':!selectedSlot?'availability-heading':'randevu-formasi';
      const target=document.getElementById(targetId);
      scrollElementTo(target,!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        target?.focus({preventScroll:true});
    }}>{!selectedServices.length?tx('bookingBar.chooseService'):!selectedSlot?tx('bookingBar.chooseTime'):tx('bookingBar.continue')}</Button>
  </div>}
  </>}
  <details className="sk-salon-extra"><summary>{tx('sketch.moreSalonDetails')}</summary>          {/* 4. About, Working Hours & Contact */}
          <section
            aria-labelledby="about-salon-heading"
            className="space-y-6 pt-4 border-t border-[color:var(--sb-border)]"
          >
            <Reveal as="h2"
              id="about-salon-heading"
              className="sb-display text-[2rem] sm:text-[2.6rem] leading-tight tracking-[-0.025em] text-[color:var(--sb-ink)]"
            >
              {tx("salon.m2e115477ce")}</Reveal>

            <p className="text-sm sm:text-base text-[color:var(--sb-muted)] leading-relaxed">
              {salon.description}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-3">
                <Reveal as="h3" className="text-sm font-bold text-[color:var(--sb-ink)]">
                  {tx("salon.m70380254e2")}</Reveal>
                <ul className="space-y-2 text-sm text-[color:var(--sb-muted)]">
                  {salon.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check
                        className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-4">
                <div className="space-y-2.5">
                  <Reveal as="h3" className="text-sm font-bold text-[color:var(--sb-ink)]">
                    {tx("salon.me5a2204b2e")}</Reveal>
                  <ul className="space-y-1.5 text-sm">
                    {salon.workingHours.map((wh) => (
                      <li
                        key={wh.dayLabel}
                        className="flex items-center justify-between gap-4 text-[color:var(--sb-muted)] tabular-nums"
                      >
                        <span>{systemText(wh.dayLabel)}</span>
                        <span
                          className={
                            wh.isClosed
                              ? 'text-[color:var(--sb-error)] font-medium'
                              : 'text-[color:var(--sb-ink)] font-medium'
                          }
                        >
                          {systemText(wh.isClosed ? tx("salon.m631f9d704e") : wh.hours)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-[color:var(--sb-border)] space-y-1.5 text-xs text-[color:var(--sb-muted)]">
                  {salon.phone && (
                    <p className="inline-flex items-center gap-1.5 text-[color:var(--sb-ink)] font-medium tabular-nums">
                      <Phone
                        className="w-3.5 h-3.5 text-[color:var(--sb-accent)]"
                        aria-hidden="true"
                      />
                      {salon.phone}
                    </p>
                  )}
                  {salon.instagramHandle && (
                    <p>{tx("salon.m889a3e138c") + " "}{salon.instagramHandle}</p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 5. Verified Reviews + Interactive Review Form */}
          <section
            aria-labelledby="reviews-heading"
            className="space-y-5 pt-4 border-t border-[color:var(--sb-border)]"
          >
            <div className="flex items-center justify-between">
              <Reveal as="h2"
                id="reviews-heading"
                className="sb-display text-[2rem] sm:text-[2.6rem] leading-tight tracking-[-0.025em] text-[color:var(--sb-ink)]"
              >
                {tx("salon.m03a005210e")}</Reveal>
              <span className="text-sm font-semibold text-[color:var(--sb-ink)] tabular-nums">
                {salon.reviewCount>0?<ScoreBadge score={salonScore}/>:tx('bookingExperience.noReviews')} ·{' '}
                {Math.max(salon.reviewCount,liveReviews.length)} {" " + tx("salon.m3a3fe22034")}</span>
            </div>

            {user && isApprovedReal && user.uid!==salon.ownerUid && !reviewBooking && <p className="sk-muted">{tx("reputation.completedOnly")}</p>}
            {reviewBooking && (
              <form
                onSubmit={handleReviewSubmit}
                className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-3"
              >
                <div className="tirmo-review-header">
                  <label
                    htmlFor="salon-review-comment"
                    className="text-xs font-semibold text-[color:var(--sb-ink)]"
                  >
                    {tx("salon.me74577c486")}</label>
                  <RatingStars value={reviewRating} onChange={setReviewRating} disabled={reviewSubmitting}/>
                </div>
                <div className="tirmo-review-fields">
                  <textarea
                    id="salon-review-comment"
                    rows={3}
                    maxLength={600}
                    required
                    disabled={reviewSubmitting}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={tx("salon.maa8fb67930")}
                    className="tirmo-review-comment"
                  />
                  <Button variant="primary" size="lg" loading={reviewSubmitting}
                    type="submit"
                    disabled={
                      reviewSubmitting || reviewComment.trim().length < 3
                    }
                    className="disabled:opacity-50"
                  >
                    {reviewSubmitting ? tx("salon.me1bb274f2e") : tx("salon.mffc74af99a")}
                  </Button>
                </div>
                {reviewError&&<p className="sk-alert" role="alert">{tx("salon.reviewSubmitError")}</p>}
              </form>
            )}

            {allReviews.length === 0 ? (
              <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-6 text-xs sm:text-sm text-[color:var(--sb-muted)]">
                {tx("salon.mcf07aedeef")}</div>
            ) : (
              <div className="space-y-4">
                {allReviews.map((review) => (
                  <Reveal as="article"
                    key={review.id}
                    className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <Reveal as="h3" className="text-sm font-bold text-[color:var(--sb-ink)]">
                          {displayLegacyProfileName(review.authorName)}
                        </Reveal>
                        <p className="text-xs text-[color:var(--sb-muted)]">
                          {review.serviceName} · {formatLegacyDateLabel(review.dateLabel)}
                        </p>
                        {review.authorUid&&<span className="tirmo-review-author-score">{tx('reputation.customerScore')} <CustomerScore uid={review.authorUid}/></span>}
                      </div>
                      <ScoreBadge score={review.rating}/>
                    </div>
                    <p className="text-sm text-[color:var(--sb-muted)] leading-relaxed">
                      “{review.comment}”
                    </p>
                  </Reveal>
                ))}
              </div>
            )}
          </section></details></div>;
}

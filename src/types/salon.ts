export type SalonCategory =
  | 'barber'
  | 'womens-hair'
  | 'brows-lashes'
  | 'cosmetology'
  | 'makeup-bridal'
  | 'hair-removal'
  | 'nails'
  | 'spa';

export type CityName = 'Bakı' | 'Gəncə' | 'Sumqayıt';

export type CoverImageKey =
  | 'heroAtelier'
  | 'barberLounge'
  | 'beautyStudio'
  | 'nailAtelier'
  | 'spaSanctuary';

export type SortOption =
  | 'recommended'
  | 'rating-desc'
  | 'price-asc'
  | 'price-desc';

export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export interface WorkingHoursDay {
  dayLabel: string;
  hours: string;
  isClosed?: boolean;
}

export interface SalonService {
  id: string;
  salonId: string;
  category: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceAzn: number;
  isActive?: boolean;
}

export type StaffDayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface StaffWorkingDay {
  dayKey: StaffDayKey;
  dayLabel: string;
  isDayOff: boolean;
  startTime: string;
  endTime: string;
  hasBreak: boolean;
  breakStart: string;
  breakEnd: string;
}

export interface StaffTimeOff {
  id: string;
  date: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
}

export interface StaffMember {
  bio?: string;
  qualifiedServiceIds?: string[];
  timeOff?: StaffTimeOff[];
  id: string;
  salonId: string;
  fullName: string;
  role: string;
  experienceYears: number;
  rating: number;
  isActive?: boolean;
  allowOutsideSalonHours?: boolean;
  weeklySchedule?: StaffWorkingDay[];
}

export interface SalonReview {
  id: string;
  authorName: string;
  authorUid?: string;
  dateLabel: string;
  rating: number;
  serviceName: string;
  comment: string;
}

export type SalonType = 'barber' | 'beauty' | 'both';

export type SalonApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface Salon {
  requestedPlan?: import('../utils/subscriptionPolicy').OwnerPlan;
  cancellationNoticeHours?: number;
  id: string;
  slug: string;
  /** Prepared for multi-tenant Firebase owner/tenant scoping */
  tenantId: string;
  ownerUid: string;
  approvalStatus?: SalonApprovalStatus;
  salonType?: SalonType;
  isDemo?: boolean;
  name: string;
  categories: SalonCategory[];
  unisex: boolean;
  /** Primary category, derived from categories[0]. */
  category: SalonCategory;
  categoryLabel: string;
  tagline: string;
  description: string;
  city: CityName;
  district: string;
  address: string;
  phone: string;
  instagramHandle: string;
  rating: number;
  reviewCount: number;
  startingPriceAzn: number;
  isOpenNow: boolean;
  todayHours: string;
  isFeatured: boolean;
  coverImageKey: CoverImageKey;
  coverImage: string;
  galleryImages: string[];
  highlights: string[];
  allowOutsideSalonHours?: boolean;
  workingHours: WorkingHoursDay[];
  services: SalonService[];
  staff: StaffMember[];
  reviews: SalonReview[];
  availableDates: string[];
  availableTimeSlots: string[];
}

export interface SalonFilterState {
  query: string;
  category: SalonCategory | 'all';
  location: string; // 'all' | CityName | District
  unisexOnly?: boolean;
  onlyOpenNow: boolean;
  sortBy: SortOption;
}

export interface BookingDraft {
  salonId: string;
  selectedServiceIds: string[];
  selectedStaffId: string | null; // null means "Fərqi yoxdur"
  selectedDate: string;
  selectedTime: string;
  customerName: string;
  customerPhone: string;
  note: string;
}

export interface BookingNotificationEvent {
  id: string;
  type: 'created' | 'confirmed' | 'completed' | 'cancelled' | 'rescheduled' | 'no_show';
  actorUid: string;
  atIso: string;
  appointmentDate: string;
  appointmentTime: string;
}

export interface BookingRecord {
  bookingSource?: 'online' | 'manual';
  createdByUid?: string;
  notificationEvents?: BookingNotificationEvent[];
  cancellationNoticeHours?: number;
  rescheduleVersion?: number;
  customerRating?: number;
  salonReviewed?: boolean;
  id: string;
  salonId: string;
  salonName: string;
  salonOwnerId: string;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  staffId: string;
  staffName: string;
  serviceIds: string[];
  serviceNames: string[];
  appointmentDate: string;
  appointmentTime: string;
  endTime?: string;
  startMinutes?: number;
  endMinutes?: number;
  startBucket?: number;
  endBucket?: number;
  totalDurationMinutes: number;
  totalPriceAzn: number;
  note: string;
  status: BookingStatus;
  createdAtIso?: string;
}

export interface SlotLockRecord {
  id: string;
  bookingId: string;
  salonId: string;
  salonOwnerId: string;
  staffId: string;
  dateIso: string;
  bucketIndex: number;
  startMinutes: number;
  endMinutes: number;
}

export type UserRole = 'customer' | 'salon_owner';

export type AdminDecisionStatus = 'approved' | 'rejected';

export interface AdminUserOverviewItem {
  rowKey: string;
  displayName: string;
  roleLabel: string;
  createdAtLabel: string;
  ownedSalonsCount: number;
}

export interface CustomerProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  phone: string;
  age?: number;
  role: UserRole;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type AppView =
  | { name: 'home' }
  | {
      name: 'directory';
      initialCategory?: SalonCategory | 'all';
      initialQuery?: string;
      initialLocation?: string;
    }
  | { name: 'staffProfile'; salonSlug: string; staffId: string }
  | { name: 'profile'; salonSlug: string; initialDateIso?: string; initialTime?: string; initialServiceId?: string; initialStaffId?: string; repeat?: Pick<BookingRecord,'id'|'serviceIds'|'staffId'> }
  | { name: 'favorites' }
  | { name: 'registerSalon' }
  | { name: 'forSalonOwners' }
  | { name: 'mySalons' }
  | { name: 'ownerWelcome'; submission?: {uid:string;salonId:string;salonName:string;displayName?:string;status?:SalonApprovalStatus} }
  | { name: 'ownerDashboard' }
  | { name: 'admin' }
  | { name: 'login' }
  | { name: 'customerProfile'; tab?: 'profile' | 'bookings' }
  | { name: 'account' }
  | { name: 'about' }
  | { name: 'uiKit' };

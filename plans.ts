export type SalonPlanId = 'lite' | 'pro';
export type SalonFeature =
  | 'unlimitedBookings'
  | 'bookingManagement'
  | 'basicStatistics'
  | 'whatsappReminder'
  | 'support'
  | 'featuredPlacement'
  | 'unlimitedStaff'
  | 'advancedStatistics'
  | 'multipleBranches'
  | 'brandPage'
  | 'advancedCalendar'
  | 'reviewManagement'
  | 'campaigns';

export const TRIAL_DAYS = 7;
export const TRIAL_PLAN: SalonPlanId = 'lite';

export const PLAN_CONFIG: Record<SalonPlanId, {
  priceAzn: number;
  staffLimit: number | null;
  features: readonly SalonFeature[];
}> = {
  lite: {
    priceAzn: 34.99,
    staffLimit: 3,
    features: ['unlimitedBookings','bookingManagement','basicStatistics','whatsappReminder','support'],
  },
  pro: {
    priceAzn: 64.99,
    staffLimit: null,
    features: ['unlimitedBookings','bookingManagement','basicStatistics','whatsappReminder','support','featuredPlacement','unlimitedStaff','advancedStatistics','multipleBranches','brandPage','advancedCalendar','reviewManagement','campaigns'],
  },
};

export const planHasFeature = (plan: SalonPlanId, feature: SalonFeature) =>
  PLAN_CONFIG[plan].features.includes(feature);


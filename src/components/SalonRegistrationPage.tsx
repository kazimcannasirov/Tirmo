import {Button} from './ui/Button.jsx';
import {TimeRangeFields} from './TimeRangeFields';
import {serviceDisplayText} from '../utils/serviceDisplay';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { SalonCategorySelector } from './SalonCategorySelector';
import { classificationForWrite } from '../utils/salonRegistration';
import { Reveal } from './Reveal';
import { useState } from 'react';
import { OwnerPlanPicker } from './OwnerPlanPicker';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Plus,
  Scissors,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { IMAGE_SIZES, SALON_IMAGES } from '../data/salonImages';
import { registerSalonInFirestore } from '../services/salonService';
import type {
  AppView,
  CityName,
  Salon,
  SalonType,
} from '../types/salon';
import { formatPriceAzn } from '../utils/salonFilters';
import {
  CITY_OPTIONS,
  COVER_IMAGE_OPTIONS,
  DEFAULT_WORKING_HOURS,
  SALON_TYPE_OPTIONS,
  mapSalonTypeToCategory,
  validateSalonRegistrationAll,
  validateSalonStep1,
  validateSalonStep2,
  validateSalonStep3,
  type SalonRegistrationDraft,
  type SalonServiceDraft,
  type SalonValidationErrors,
} from '../utils/salonRegistration';
import { ImageWithFallback } from './ImageWithFallback';

interface SalonRegistrationPageProps {
  onNavigate: (view: AppView) => void;
}

const STEPS = [
  { id: 1, get title() { return tx("mySalons.m65da5364ef"); }, get subtitle() { return tx("mySalons.m5ba4359dbc"); } },
  { id: 2, get title() { return tx("mySalons.m41798662f1"); }, get subtitle() { return tx("mySalons.m980926bd94"); } },
  { id: 3, get title() { return tx("mySalons.m78c83d2ff4"); }, get subtitle() { return tx("mySalons.m0492417fba"); } },
  { id: 4, get title() { return tx("mySalons.m99365a445a"); }, get subtitle() { return tx("mySalons.m5226179fdf"); } },
] as const;

function createEmptyService(index: number): SalonServiceDraft {
  return {
    id: `srv-${Date.now().toString(36)}-${index}`,
    category: DATA.d06c0b90642,
    name: '',
    description: '',
    durationMinutes: 45,
    priceAzn: 30,
  };
}

function createInitialDraft(): SalonRegistrationDraft {
  return {
    name: '',
    salonType: 'barber',
    categories: ['barber'],
    unisex: false,
    tagline: '',
    description: '',
    city: DATA.dc5aa0ebd66,
    district: '',
    address: '',
    businessPhone: '',
    instagramHandle: '',
    coverImageKey: 'heroAtelier',
    workingHours: DEFAULT_WORKING_HOURS.map((d) => ({ ...d })),
    services: [createEmptyService(1)],
  };
}

export function SalonRegistrationPage({
  onNavigate,
}: SalonRegistrationPageProps) {
  useSiteLanguage();
  const { user, authReady, authActionLoading, authError, clearAuthError, signIn } =
    useFirebase();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [draft, setDraft] = useState<SalonRegistrationDraft>(createInitialDraft);
  const [errors, setErrors] = useState<SalonValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdSalon, setCreatedSalon] = useState<Salon | null>(null);

  const handleGoogleSignIn = async () => {
    clearAuthError();
    await signIn();
  };

  const handleNextStep = () => {
    setSubmitError(null);
    if (step === 1) {
      const res = validateSalonStep1(draft);
      if (!res.isValid) {
        setErrors(res.errors);
        return;
      }
      setErrors({});
      setStep(2);
      return;
    }
    if (step === 2) {
      const res = validateSalonStep2(draft);
      if (!res.isValid) {
        setErrors(res.errors);
        return;
      }
      setErrors({});
      setStep(3);
      return;
    }
    if (step === 3) {
      const res = validateSalonStep3(draft);
      if (!res.isValid) {
        setErrors(res.errors);
        return;
      }
      setErrors({});
      setStep(4);
    }
  };

  const handlePrevStep = () => {
    setErrors({});
    setSubmitError(null);
    if (step > 1) {
      setStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
    }
  };

  const handleServiceChange = (
    index: number,
    patch: Partial<SalonServiceDraft>
  ) => {
    setDraft((prev) => {
      const nextServices = prev.services.map((srv, idx) =>
        idx === index ? { ...srv, ...patch } : srv
      );
      return { ...prev, services: nextServices };
    });
    if (errors.services) {
      setErrors((prev) => ({ ...prev, services: undefined }));
    }
  };

  const handleAddService = () => {
    if (draft.services.length >= 20) return;
    setDraft((prev) => ({
      ...prev,
      services: [...prev.services, createEmptyService(prev.services.length + 1)],
    }));
  };

  const handleRemoveService = (index: number) => {
    if (draft.services.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      services: prev.services.filter((_, idx) => idx !== index),
    }));
  };

  const handleWorkingHourChange = (
    index: number,
    patch: { hours?: string; isClosed?: boolean }
  ) => {
    setDraft((prev) => ({
      ...prev,
      workingHours: prev.workingHours.map((wh, idx) =>
        idx === index ? { ...wh, ...patch } : wh
      ),
    }));
    if (errors.workingHours) {
      setErrors((prev) => ({ ...prev, workingHours: undefined }));
    }
  };

  const handleSubmit = async () => {
    if (!user) {
      setSubmitError(tx("mySalons.mfcdaf4c3ac"));
      return;
    }

    const validation = validateSalonRegistrationAll(draft);
    if (!validation.isValid) {
      setErrors(validation.errors);
      setSubmitError(
        tx("mySalons.mc234853a4e")
      );
      return;
    }

    setSubmitError(null);
    setSubmitting(true);
    try {
      const saved = await registerSalonInFirestore(draft, user.uid);
      setCreatedSalon(saved);
    } catch {
      setSubmitError(
        tx("mySalons.mff43a39233")
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady) {
    return (
      <div className="sb-quiet-page max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-[96px]">
        <div
          role="status"
          aria-live="polite"
          className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-10 text-center space-y-2"
        >
          <p className="text-sm font-semibold text-[color:var(--sb-ink)]">
            {tx("mySalons.m6b124e23b4")}</p>
          
        </div>
      </div>
    );
  }

  if (authReady && !draft.requestedPlan) {
    return <OwnerPlanPicker onBack={()=>onNavigate({name:'home'})} onSelect={requestedPlan=>setDraft(previous=>({...previous,requestedPlan}))}/>;
  }

  // Auth gate before registration
  if (!user) {
    return (
      <div className="sb-quiet-page max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-[72px] lg:py-[96px]">
        <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-8 sm:p-10 space-y-6">
            <div className="space-y-2.5">
              
              <Reveal as="h1" className="text-2xl sm:text-3xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-page-title">
                {tx("mySalons.mb2738f754f")}</Reveal>
              <p className="sb-copy text-sm sm:text-base text-[color:var(--sb-muted)] leading-relaxed">{tx("mySalons.mc5bf38ffa1")}</p>
            </div>

            {authError && (
              <div
                role="alert"
                className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-4 text-xs sm:text-sm font-medium text-[color:var(--danger)]"
              >
                {systemText(authError)}
              </div>
            )}

            <div className="space-y-3 pt-1">
              <Button variant="primary" loading={authActionLoading}
                type="button"
                disabled={authActionLoading}
                onClick={() => void handleGoogleSignIn()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-3 disabled:opacity-60"
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>
                  {authActionLoading
                    ? tx("mySalons.mc3722cce7d")
                    : tx("mySalons.mf78308711a")}
                </span>
              </Button>

              <p className="sb-copy text-xs text-[color:var(--sb-muted)] leading-relaxed">{tx("mySalons.m5e1671fac6")}</p>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[var(--sb-soft)] border-t lg:border-t-0 lg:border-l border-[color:var(--sb-border)] p-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[color:var(--sb-accent)]">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{tx("mySalons.m844087260d")}</span>
              </div>
              <ul className="space-y-3 text-xs sm:text-sm text-[color:var(--sb-ink)]">
                <li className="flex items-start gap-2">
                  <Check
                    className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    {tx("mySalons.m86175b6a16")}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check
                    className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    {tx("mySalons.mbf00e3097c")}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check
                    className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    {tx("mySalons.m4f05fa89c2")}</span>
                </li>
              </ul>
            </div>

            <Button variant="secondary"
              type="button"
              onClick={() => onNavigate({ name: 'directory' })}
              className="text-left"
            >
              {tx("mySalons.m8ab4b395b6")}</Button>
          </div>
        </div>
      </div>
    );
  }

  // Confirmation Screen after successful Firestore submission
  if (createdSalon) {
    return (
      <div className="sb-quiet-page max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-[72px] lg:py-[96px]">
        <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden">
          <div className="px-8 py-7 bg-[var(--sb-soft)] border-b border-[color:var(--sb-border)] flex items-start gap-4 sb-panel-header">
            <div className="w-11 h-11 rounded-[18px] bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[color:var(--sb-accent)]">
                {tx("mySalons.m7822d46245")}</p>
              <Reveal as="h1" className="text-2xl sm:text-3xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-page-title">
                {tx("mySalons.m9e19aa2681")}</Reveal>
            </div>
          </div>

          <div className="p-8 space-y-6">
            <p className="text-sm sm:text-base text-[color:var(--sb-muted)] leading-relaxed">{tx("mySalons.me54b48fcf2")}</p>

            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div>
                <span className="text-[color:var(--sb-muted)] block">{tx("mySalons.m05049140fc")}</span>
                <span className="font-bold text-[color:var(--sb-ink)]">
                  {createdSalon.name}
                </span>
              </div>
              <div>
                <span className="text-[color:var(--sb-muted)] block">{tx("mySalons.m0505b1f48c")}</span>
                <span className="font-bold text-[color:var(--sb-accent)]">
                  {tx("mySalons.mc1fe3793c1")}</span>
              </div>
              <div>
                <span className="text-[color:var(--sb-muted)] block">{tx("mySalons.me84acda76d")}</span>
                <span className="font-medium text-[color:var(--sb-ink)]">
                  {createdSalon.address}, {createdSalon.district},{' '}
                  {systemText(createdSalon.city)}
                </span>
              </div>
              <div>
                <span className="text-[color:var(--sb-muted)] block">{tx("mySalons.m26ade01fe6")}</span>
                <span className="font-medium text-[color:var(--sb-ink)] tabular-nums">
                  {createdSalon.services.length} {" " + tx("mySalons.m4e9cabf3ef")}{' '}
                  {formatPriceAzn(createdSalon.startingPriceAzn)})
                </span>
              </div>
            </div>

            <div data-button-group className="flex flex-wrap items-center gap-3 pt-2">
              <Button variant="primary"
                type="button"
                onClick={() => onNavigate({ name: 'mySalons' })}
                className="inline-flex items-center gap-2"
              >
                <span>{tx("mySalons.m04476307c1")}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>

              <Button variant="secondary"
                type="button"
                onClick={() => {
                  setCreatedSalon(null);
                  setDraft(createInitialDraft());
                  setStep(1);
                }}
                className=""
              >
                {tx("mySalons.mc80f078a47")}</Button>

              <Button variant="secondary"
                type="button"
                onClick={() => onNavigate({ name: 'home' })}
                className=""
              >
                {tx("mySalons.md4b90a55c0")}</Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const mappedType = draft.categories?.length ? classificationForWrite(draft) : mapSalonTypeToCategory(draft.salonType);

  return (
    <div className="sb-quiet-page max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-[60px] lg:py-[84px] space-y-[48px]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[color:var(--sb-border)]">
        <div className="space-y-2">
          
          <Reveal as="h1" className="text-3xl sm:text-4xl font-bold tracking-tight text-[color:var(--sb-ink)] sb-page-title">
            {tx("mySalons.m776d1595ef")}</Reveal>
          <p className="text-sm text-[color:var(--sb-muted)]">
            {tx("mySalons.m4d4a42e1c9") + " "}<strong className="text-[color:var(--sb-ink)]">{user.email}</strong>
          </p>
        </div>

        <Button variant="secondary"
          type="button"
          onClick={() => onNavigate({ name: 'mySalons' })}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span>{tx("mySalons.mbd85430f3c")}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>

      {/* Multi-step Progress Strip */}
      <nav aria-label={tx("mySalons.m72f0cc6884")}>
        <ol className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {STEPS.map((item) => {
            const isCurrent = step === item.id;
            const isCompleted = step > item.id;
            return (
              <li
                key={item.id}
                className={`p-3.5 rounded-[18px] border transition-colors ${
                  isCurrent
                    ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)]'
                    : isCompleted
                    ? 'bg-[var(--sb-soft)] text-[color:var(--sb-ink)] border-[color:var(--sb-border)]'
                    : 'bg-[var(--sb-card)] text-[color:var(--sb-muted)] border-[color:var(--sb-border)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="tabular-nums">0{item.id}</span>
                  {isCompleted && (
                    <Check className="w-3.5 h-3.5 text-[color:var(--sb-accent)]" aria-hidden="true" />
                  )}
                </div>
                <p className="text-sm font-bold mt-1">{systemText(item.title)}</p>
                <p
                  className={`text-xs mt-0.5 ${
                    isCurrent ? 'text-[color:var(--sb-soft)]/80' : 'text-[color:var(--sb-muted)]'
                  }`}
                >
                  {item.subtitle}
                </p>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Form Card */}
      <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden">
        {submitError && (
          <div
            role="alert"
            className="mx-6 mt-6 bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-4 text-xs sm:text-sm font-medium text-[color:var(--danger)]"
          >
            {systemText(submitError)}
          </div>
        )}

        <div className="p-6 sm:p-8 space-y-6">
          {/* STEP 1: Core Info & Type */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-1">
                <Reveal as="h2" className="text-xl font-bold text-[color:var(--sb-ink)] sb-heading">
                  {tx("mySalons.mc7988a4a61")}</Reveal>
                
              </div>

              <div>
                <label
                  htmlFor="reg-salon-name"
                  className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1.5"
                >
                  {tx("mySalons.m23baf33a65")}</label>
                <input
                  id="reg-salon-name"
                  type="text"
                  maxLength={100}
                  value={draft.name}
                  onChange={(e) => {
                    setDraft((p) => ({ ...p, name: e.target.value }));
                    if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                  }}
                  placeholder={tx("mySalons.mda0ff23ef8")}
                  className="w-full h-11 px-3.5 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)]"
                />
                {errors.name && (
                  <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)] mt-1">
                    {systemText(errors.name)}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[color:var(--sb-ink)]">
                  {tx("mySalons.m4893483272")}</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {SALON_TYPE_OPTIONS.map((opt) => {
                    const selected = draft.salonType === opt.value;
                    return (
                      <Button surface
                        key={opt.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            salonType: opt.value as SalonType,
                          }))
                        }
                        className={`text-left p-4 rounded-[18px] border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--sb-soft)] border-[color:var(--sb-border)]'
                            : 'bg-[var(--sb-bg)] border-[color:var(--sb-border)] '
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[color:var(--sb-ink)]">
                            {systemText(opt.label)}
                          </span>
                          {selected && (
                            <Check
                              className="w-4 h-4 text-[color:var(--sb-ink)]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="text-xs text-[color:var(--sb-muted)] mt-1.5 leading-relaxed">
                          {systemText(opt.description)}
                        </p>
                      </Button>
                    );
                  })}
                </div>
                {errors.salonType && (
                  <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)]">
                    {systemText(errors.salonType)}
                  </p>
                )}
              </div>

              <SalonCategorySelector categories={draft.categories ?? []} unisex={draft.unisex ?? false} error={errors.categories} onChange={value => setDraft(previous => ({...previous, ...value}))} />

              <div>
                <label
                  htmlFor="reg-salon-tagline"
                  className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1.5"
                >
                  {tx("mySalons.mb4ae756477")}</label>
                <input
                  id="reg-salon-tagline"
                  type="text"
                  maxLength={200}
                  value={draft.tagline}
                  onChange={(e) => {
                    setDraft((p) => ({ ...p, tagline: e.target.value }));
                    if (errors.tagline) {
                      setErrors((p) => ({ ...p, tagline: undefined }));
                    }
                  }}
                  placeholder={tx("mySalons.me3a720d5cf")}
                  className="w-full h-11 px-3.5 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)]"
                />
                {errors.tagline && (
                  <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)] mt-1">
                    {systemText(errors.tagline)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-salon-description"
                  className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1.5"
                >
                  {tx("mySalons.m0dfa42063d")}</label>
                <textarea
                  id="reg-salon-description"
                  rows={4}
                  maxLength={1500}
                  value={draft.description}
                  onChange={(e) => {
                    setDraft((p) => ({ ...p, description: e.target.value }));
                    if (errors.description) {
                      setErrors((p) => ({ ...p, description: undefined }));
                    }
                  }}
                  placeholder={tx("mySalons.m72b4db4afa")}
                  className="w-full p-3.5 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)] leading-relaxed"
                />
                {errors.description && (
                  <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)] mt-1">
                    {systemText(errors.description)}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <span className="block text-xs font-semibold text-[color:var(--sb-ink)]">
                  {tx("mySalons.m322f01f12c")}</span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {COVER_IMAGE_OPTIONS.map((opt) => {
                    const selected = draft.coverImageKey === opt.key;
                    return (
                      <Button surface
                        key={opt.key}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setDraft((p) => ({ ...p, coverImageKey: opt.key }))
                        }
                        className={`text-left rounded-[18px] border overflow-hidden transition-colors cursor-pointer ${
                          selected
                            ? 'border-[color:var(--sb-border)] ring-2 ring-[#AD8B60]'
                            : 'border-[color:var(--sb-border)] '
                        }`}
                      >
                        <div className="aspect-[4/3] bg-[var(--sb-soft)]">
                          <ImageWithFallback
                            loading="lazy"
                            sizes={IMAGE_SIZES.registrationOption}
                            src={SALON_IMAGES[opt.key]}
                            alt={systemText(opt.label)}
                            fallbackTitle={systemText(opt.label)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2 bg-[var(--sb-bg)]">
                          <p className="text-xs font-bold text-[color:var(--sb-ink)] line-clamp-1">
                            {systemText(opt.label)}
                          </p>
                        </div>
                      </Button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Location & Contact */}
          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-1">
                <Reveal as="h2" className="text-xl font-bold text-[color:var(--sb-ink)] sb-heading">
                  {tx("mySalons.m1d15be992d")}</Reveal>
                
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="reg-salon-city"
                    className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1.5"
                  >
                    {tx("mySalons.mcf8543f367")}</label>
                  <select
                    id="reg-salon-city"
                    value={draft.city}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        city: e.target.value as CityName,
                      }))
                    }
                    className="w-full h-11 px-3 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] focus:border-[color:var(--sb-border)]"
                  >
                    {CITY_OPTIONS.map((city) => (
                      <option key={city} value={city}>
                        {systemText(city)}
                      </option>
                    ))}
                  </select>
                  {errors.city && (
                    <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)] mt-1">
                      {systemText(errors.city)}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-salon-district"
                    className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1.5"
                  >
                    {tx("mySalons.m5cabade147")}</label>
                  <input
                    id="reg-salon-district"
                    type="text"
                    maxLength={80}
                    value={draft.district}
                    onChange={(e) => {
                      setDraft((p) => ({ ...p, district: e.target.value }));
                      if (errors.district) {
                        setErrors((p) => ({ ...p, district: undefined }));
                      }
                    }}
                    placeholder={tx("mySalons.mc7079d526c")}
                    className="w-full h-11 px-3.5 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)]"
                  />
                  {errors.district && (
                    <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)] mt-1">
                      {systemText(errors.district)}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-salon-address"
                  className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1.5"
                >
                  {tx("mySalons.m5b93c696da")}</label>
                <div className="relative">
                  <MapPin
                    className="w-4 h-4 text-[color:var(--sb-accent)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-salon-address"
                    type="text"
                    maxLength={180}
                    value={draft.address}
                    onChange={(e) => {
                      setDraft((p) => ({ ...p, address: e.target.value }));
                      if (errors.address) {
                        setErrors((p) => ({ ...p, address: undefined }));
                      }
                    }}
                    placeholder={tx("mySalons.m363a3360ec")}
                    className="w-full h-11 pl-9 pr-3.5 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)]"
                  />
                </div>
                {errors.address && (
                  <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)] mt-1">
                    {systemText(errors.address)}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="reg-salon-phone"
                    className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1.5"
                  >
                    {tx("mySalons.m82a80222dd")}</label>
                  <input
                    id="reg-salon-phone"
                    type="tel"
                    maxLength={30}
                    value={draft.businessPhone}
                    onChange={(e) => {
                      setDraft((p) => ({
                        ...p,
                        businessPhone: e.target.value,
                      }));
                      if (errors.businessPhone) {
                        setErrors((p) => ({ ...p, businessPhone: undefined }));
                      }
                    }}
                    placeholder="+994 50 123 45 67"
                    className="w-full h-11 px-3.5 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)] tabular-nums"
                  />
                  {errors.businessPhone && (
                    <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)] mt-1">
                      {systemText(errors.businessPhone)}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-salon-instagram"
                    className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1.5"
                  >
                    {tx("mySalons.me54ca18985")}</label>
                  <input
                    id="reg-salon-instagram"
                    type="text"
                    maxLength={60}
                    value={draft.instagramHandle}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        instagramHandle: e.target.value,
                      }))
                    }
                    placeholder="@salon.baku"
                    className="w-full h-11 px-3.5 text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] placeholder:text-[color:var(--sb-muted)] focus:border-[color:var(--sb-border)]"
                  />
                  {errors.instagramHandle && (
                    <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)] mt-1">
                      {systemText(errors.instagramHandle)}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Working Hours & Services */}
          {step === 3 && (
            <div className="space-y-8">
              {/* Working Hours */}
              <div className="space-y-4">
                <div className="space-y-1">
                  <Reveal as="h2" className="text-xl font-bold text-[color:var(--sb-ink)] sb-heading">
                    {tx("mySalons.mccc62fb327")}</Reveal>
                  
                </div>

                <div className="divide-y divide-[#392B26]/10 border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-bg)]">
                  {draft.workingHours.map((wh, index) => (
                    <div
                      key={wh.dayLabel}
                      className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <span className="text-sm font-semibold text-[color:var(--sb-ink)] min-w-[160px]">
                        {systemText(wh.dayLabel)}
                      </span>

                      <div className="flex flex-wrap items-center gap-3 flex-1 sm:justify-end">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-[color:var(--sb-muted)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={Boolean(wh.isClosed)}
                            onChange={(e) =>
                              handleWorkingHourChange(index, {
                                isClosed: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-[#392B26] rounded"
                          />
                          <span>{tx("mySalons.m631f9d704e")}</span>
                        </label>

                        <TimeRangeFields value={wh.hours} disabled={Boolean(wh.isClosed)} label={systemText(wh.dayLabel)} onChange={hours=>handleWorkingHourChange(index,{hours})}/>
                      </div>
                    </div>
                  ))}
                </div>
                {errors.workingHours && (
                  <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)]">
                    {systemText(errors.workingHours)}
                  </p>
                )}
              </div>

              {/* Services */}
              <div className="space-y-4 pt-6 border-t border-[color:var(--sb-border)]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <Reveal as="h2" className="text-xl font-bold text-[color:var(--sb-ink)] sb-heading">
                      {tx("mySalons.m5bd131cca0")}</Reveal>
                    <p className="text-sm text-[color:var(--sb-muted)]">
                      {tx("mySalons.m2703d2e163")}</p>
                  </div>
                  <Button variant="secondary"
                    type="button"
                    disabled={draft.services.length >= 20}
                    onClick={handleAddService}
                    className="inline-flex items-center gap-1.5 self-start sm:self-auto disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tx("mySalons.m47c02b6059")}</span>
                  </Button>
                </div>

                <div className="space-y-4">
                  {draft.services.map((srv, index) => (
                    <div
                      key={srv.id}
                      className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 sm:p-5 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[color:var(--sb-border)]">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[color:var(--sb-accent)]">
                          <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
                          {tx("mySalons.ma3f06d55f5")}{index + 1}
                        </span>
                        {draft.services.length > 1 && (
                          <Button variant="ghost" iconOnly
                            type="button"
                            onClick={() => handleRemoveService(index)}
                            className="inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{tx("mySalons.mf698e9b40f")}</span>
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                        <div className="sm:col-span-5">
                          <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                            {tx("mySalons.m0b7fe85fae")}</label>
                          <input
                            type="text"
                            maxLength={100}
                            value={srv.name}
                            onChange={(e) =>
                              handleServiceChange(index, { name: e.target.value })
                            }
                            placeholder={tx("mySalons.m25d714a0f9")}
                            className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] focus:border-[color:var(--sb-border)]"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                            {tx("mySalons.m6efb264b84")}</label>
                          <input
                            type="text"
                            maxLength={60}
                            value={serviceDisplayText(srv.category)}
                            onChange={(e) =>
                              handleServiceChange(index, {
                                category: e.target.value,
                              })
                            }
                            placeholder={tx("mySalons.mde976cc6cb")}
                            className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] focus:border-[color:var(--sb-border)]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                            {tx("mySalons.mf05ca435fb")}</label>
                          <input
                            type="number"
                            min={10}
                            max={360}
                            value={srv.durationMinutes}
                            onChange={(e) =>
                              handleServiceChange(index, {
                                durationMinutes: Number(e.target.value),
                              })
                            }
                            className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] tabular-nums focus:border-[color:var(--sb-border)]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                            {tx("mySalons.m597d749b20")}</label>
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            value={srv.priceAzn}
                            onChange={(e) =>
                              handleServiceChange(index, {
                                priceAzn: Number(e.target.value),
                              })
                            }
                            className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] tabular-nums focus:border-[color:var(--sb-border)]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[color:var(--sb-ink)] mb-1">
                          {tx("mySalons.m6ddd2542ac")}</label>
                        <input
                          type="text"
                          maxLength={300}
                          value={serviceDisplayText(srv.description)}
                          onChange={(e) =>
                            handleServiceChange(index, {
                              description: e.target.value,
                            })
                          }
                          placeholder={tx("mySalons.m56bb8ee084")}
                          className="w-full h-10 px-3 text-sm bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] focus:border-[color:var(--sb-border)]"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {errors.services && (
                  <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)]">
                    {systemText(errors.services)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: Final Review */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="space-y-1">
                <Reveal as="h2" className="text-xl font-bold text-[color:var(--sb-ink)] sb-heading">
                  {tx("mySalons.m8d8a1a5cc3")}</Reveal>
                
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-3 text-sm">
                  <div className="flex items-center gap-2 text-xs font-bold text-[color:var(--sb-accent)]">
                    <Building2 className="w-4 h-4" aria-hidden="true" />
                    <span>{tx("mySalons.ma7a57c2d4a")}</span>
                  </div>
                  <p className="text-lg font-bold text-[color:var(--sb-ink)]">{draft.name}</p>
                  <p className="text-xs font-semibold text-[color:var(--sb-accent)]">
                    {systemText(mappedType.categoryLabel)}
                  </p>
                  <p className="text-xs text-[color:var(--sb-muted)]">{draft.tagline}</p>
                  <p className="text-xs text-[color:var(--sb-muted)] leading-relaxed pt-2 border-t border-[color:var(--sb-border)]">
                    {draft.description}
                  </p>
                </div>

                <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-3 text-sm">
                  <div className="flex items-center gap-2 text-xs font-bold text-[color:var(--sb-accent)]">
                    <MapPin className="w-4 h-4" aria-hidden="true" />
                    <span>{tx("mySalons.m41798662f1")}</span>
                  </div>
                  <dl className="space-y-2 text-xs">
                    <div>
                      <dt className="text-[color:var(--sb-muted)]">{tx("mySalons.m891df902a6")}</dt>
                      <dd className="font-semibold text-[color:var(--sb-ink)]">
                        {systemText(draft.city)}, {draft.district}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[color:var(--sb-muted)]">{tx("mySalons.me84acda76d")}</dt>
                      <dd className="font-semibold text-[color:var(--sb-ink)]">
                        {draft.address}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[color:var(--sb-muted)]">{tx("mySalons.m6c64e4af7f")}</dt>
                      <dd className="font-semibold text-[color:var(--sb-ink)] tabular-nums">
                        {draft.businessPhone}
                      </dd>
                    </div>
                    {draft.instagramHandle.trim().length > 0 && (
                      <div>
                        <dt className="text-[color:var(--sb-muted)]">{tx("mySalons.mbad57ef783")}</dt>
                        <dd className="font-semibold text-[color:var(--sb-ink)]">
                          {draft.instagramHandle}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[color:var(--sb-accent)]">
                    <Clock className="w-4 h-4" aria-hidden="true" />
                    <span>{tx("mySalons.mdc618a8b50")}</span>
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {draft.workingHours.map((wh) => (
                      <li
                        key={wh.dayLabel}
                        className="flex items-center justify-between gap-2 text-[color:var(--sb-muted)] tabular-nums"
                      >
                        <span>{systemText(wh.dayLabel)}</span>
                        <span
                          className={
                            wh.isClosed
                              ? 'text-[color:var(--sb-error)] font-medium'
                              : 'text-[color:var(--sb-ink)] font-semibold'
                          }
                        >
                          {systemText(wh.isClosed ? tx("mySalons.m631f9d704e") : wh.hours)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[color:var(--sb-accent)]">
                    <Scissors className="w-4 h-4" aria-hidden="true" />
                    <span>{tx("mySalons.m7deff58ce1")}{draft.services.length})</span>
                  </div>
                  <ul className="divide-y divide-[#392B26]/10 text-xs">
                    {draft.services.map((srv) => (
                      <li
                        key={srv.id}
                        className="py-2 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-semibold text-[color:var(--sb-ink)]">
                            <span className="sb-name">{srv.name}</span>
                          </p>
                          <p className="text-[color:var(--sb-muted)] tabular-nums">
                            {serviceDisplayText(srv.category)} · {srv.durationMinutes} {" " + tx("mySalons.me35e78a7f6")}</p>
                        </div>
                        <span className="font-bold text-[color:var(--sb-ink)] tabular-nums">
                          {formatPriceAzn(srv.priceAzn)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-start gap-3 text-xs text-[color:var(--sb-ink)] leading-relaxed">
                <Lock
                  className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  
                  <p className="sb-copy text-[color:var(--sb-muted)]">{tx("mySalons.m97b8a0ddce")}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-6 sm:px-8 py-4 bg-[var(--sb-soft)] border-t border-[color:var(--sb-border)] flex items-center justify-between gap-4">
          {step > 1 ? (
            <Button variant="secondary" loading={submitting}
              type="button"
              disabled={submitting}
              onClick={handlePrevStep}
              className="inline-flex items-center gap-2 disabled:opacity-50"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>{tx("mySalons.mb68a3150ea")}</span>
            </Button>
          ) : (
            <Button variant="secondary"
              type="button"
              onClick={() => onNavigate({ name: 'home' })}
              className=""
            >
              {tx("mySalons.m94727eacbd")}</Button>
          )}

          {step < 4 ? (
            <Button variant="primary"
              type="button"
              onClick={handleNextStep}
              className="inline-flex items-center gap-2"
            >
              <span>{tx("mySalons.m76443ab3cb")}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button variant="primary" loading={submitting}
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-2 disabled:opacity-60"
            >
              <span>
                {submitting
                  ? tx("mySalons.m7204cea857")
                  : tx("mySalons.m9378b878d4")}
              </span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

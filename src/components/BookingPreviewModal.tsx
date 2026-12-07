import {Button} from './ui/Button.jsx';
import {displayLegacyProfileName} from '../config/brand';
import {formatClock} from '../i18n/core';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import {useModalScrollLock} from '../hooks/useModalScrollLock';
import { Reveal } from './Reveal';
import { cancellationPolicyLabel } from '../utils/cancellationPolicy';
import { useEffect } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  LogIn,
  MapPin,
  User,
  X,
} from 'lucide-react';
import type { Salon, SalonService, StaffMember } from '../types/salon';
import { formatDurationAz, formatPriceAzn } from '../utils/salonFilters';

interface BookingPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoToBookings: () => void;
  onSignInAndConfirm: () => Promise<void>;
  isSubmitting: boolean;
  savedBookingId: string | null;
  submitError: string | null;
  salon: Salon;
  selectedServices: SalonService[];
  selectedStaff: StaffMember | null;
  selectedDateLabel: string;
  selectedTime: string;
  customerName: string;
  customerPhone: string;
  note: string;
  totalDurationMinutes: number;
  totalPriceAzn: number;
}

export function BookingPreviewModal({
  isOpen,
  onClose,
  onGoToBookings,
  onSignInAndConfirm,
  isSubmitting,
  savedBookingId,
  submitError,
  salon,
  selectedServices,
  selectedStaff,
  selectedDateLabel,
  selectedTime,
  customerName,
  customerPhone,
  note,
  totalDurationMinutes,
  totalPriceAzn,
}: BookingPreviewModalProps) {
  useSiteLanguage();
  useModalScrollLock(isOpen);
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isSaved = Boolean(savedBookingId);
  const isDemo = Boolean(salon.isDemo);

  return (
    <div
      data-sb-motion-owner="css-modal"
      onClick={onClose}
      className="sb-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[var(--sb-black)]/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-preview-title"
    >
      <div
        data-sb-motion-owner="css-modal-surface"
        onClick={(e) => e.stopPropagation()}
        className="sb-dialog-surface bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-t-[1.75rem] rounded-b-lg w-full max-w-xl max-h-[92dvh] overflow-y-auto shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-7 py-6 border-b border-[color:var(--sb-border)] bg-[var(--sb-soft)]/55">
          <div className="space-y-1">
            <p className="sb-eyebrow">
              {isDemo
                ? tx("booking.m258ce3f5e7")
                : isSaved
                ? tx("booking.mdf4565528d")
                : tx("booking.m1a567b6be0")}
            </p>
            <Reveal still as="h2"
              id="booking-preview-title"
              className="sb-display text-[1.85rem] sm:text-[2.4rem] leading-[1.1] tracking-[-0.025em] text-[color:var(--sb-ink)]"
            >
              {isDemo
                ? tx("booking.m68e42f520f")
                : isSaved
                ? tx("booking.m831393ecfa")
                : tx("booking.md0fc22334c")}
            </Reveal>
          </div>

          <Button variant="secondary" iconOnly
            type="button"
            onClick={onClose}
            aria-label={tx("booking.m15e818ee04")}
            className="w-11 shrink-0 inline-flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </Button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-7 space-y-6">
          {isDemo ? (
            <div className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-start gap-3">
              <Info
                className="w-5 h-5 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 text-xs text-[color:var(--sb-ink)] leading-relaxed">
                <p className="font-semibold">
                  {tx("booking.m4d030d1ec7")}</p>
                <p className="sb-copy text-[color:var(--sb-muted)]">{tx("booking.m788a1e9363")}</p>
              </div>
            </div>
          ) : isSaved ? (
            <div className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-start gap-3">
              <CheckCircle2
                className="w-5 h-5 text-[color:var(--sb-ink)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 text-xs text-[color:var(--sb-ink)] leading-relaxed">
                <p className="sb-copy font-semibold">{tx("booking.me124872cbd")}</p>
                <p className="text-[color:var(--sb-muted)] tabular-nums">
                  {tx("booking.m2c224da9c8") + " "}<strong>{savedBookingId}</strong>{tx("booking.mf0f6a43e14")}</p>
              </div>
            </div>
          ) : (
            <div className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-start gap-3">
              <Info
                className="w-5 h-5 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 text-xs text-[color:var(--sb-ink)] leading-relaxed">
                <p className="sb-copy font-semibold">{tx("booking.m64c8a79f35")}</p>
                <p className="text-[color:var(--sb-muted)]">
                  {tx("booking.mdffb81c4d5")}</p>
              </div>
            </div>
          )}

          {submitError && (
            <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)]">
              {systemText(submitError)}
            </p>
          )}

          {/* Salon & Schedule Details */}
          <div className="space-y-3 text-sm">
            <div className="pb-3 border-b border-[color:var(--sb-border)]">
              <p className="sb-display text-2xl sm:text-3xl text-[color:var(--sb-ink)]"><span className="sb-name">{salon.name}</span></p>
              <p className="text-xs text-[color:var(--sb-muted)] inline-flex items-center gap-1 mt-1">
                <MapPin
                  className="w-3.5 h-3.5 text-[color:var(--sb-accent)]"
                  aria-hidden="true"
                />
                {salon.address}, {systemText(salon.city)}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-3 space-y-1">
                <span className="text-[color:var(--sb-muted)] inline-flex items-center gap-1">
                  <Calendar
                    className="w-3.5 h-3.5 text-[color:var(--sb-accent)]"
                    aria-hidden="true"
                  />
                  {tx("booking.md1a0588c61")}</span>
                <p className="font-semibold text-[color:var(--sb-ink)] tabular-nums">
                  {selectedDateLabel} · {formatClock(selectedTime)}
                </p>
              </div>

              <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-3 space-y-1">
                <span className="text-[color:var(--sb-muted)] inline-flex items-center gap-1">
                  <User
                    className="w-3.5 h-3.5 text-[color:var(--sb-accent)]"
                    aria-hidden="true"
                  />
                  {tx("booking.m49e6197566")}</span>
                <p className="font-semibold text-[color:var(--sb-ink)]">
                  {selectedStaff
                    ? selectedStaff.fullName
                    : tx("booking.mc55e7a7c4e")}
                </p>
              </div>
            </div>
          </div>

          {/* Selected Services */}
          <div className="space-y-2.5">
            <Reveal still as="h3" className="text-xs font-semibold text-[color:var(--sb-muted)]">
              {tx("booking.md1bcd3e68b")}{selectedServices.length})
            </Reveal>
            <ul className="divide-y divide-[#392B26]/15 border-y border-[color:var(--sb-border)] bg-[var(--sb-bg)]/40">
              {selectedServices.map((srv) => (
                <li
                  key={srv.id}
                  className="px-3.5 py-4 flex items-start justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[color:var(--sb-ink)] break-words">
                      <span className="sb-name">{srv.name}</span>
                    </p>
                    <p className="text-xs text-[color:var(--sb-muted)] tabular-nums">
                      {formatDurationAz(srv.durationMinutes)}
                    </p>
                  </div>
                  <span className="font-semibold text-[color:var(--sb-ink)] tabular-nums shrink-0">
                    {formatPriceAzn(srv.priceAzn)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Info */}
          <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-3.5 space-y-1.5 text-xs">
            <p className="text-[color:var(--sb-muted)]">
              {tx("booking.md2b0a6b9aa")}{' '}
              <span className="font-semibold text-[color:var(--sb-ink)]">{displayLegacyProfileName(customerName)}</span>
            </p>
            <p className="text-[color:var(--sb-muted)] tabular-nums">
              {tx("booking.mff9004dac2")}{' '}
              <span className="font-semibold text-[color:var(--sb-ink)]">
                {customerPhone}
              </span>
            </p>
            {note.trim().length > 0 && (
              <p className="text-[color:var(--sb-muted)]">
                {tx("booking.m2d4f8a414e") + " "}<span className="text-[color:var(--sb-ink)]">{note}</span>
              </p>
            )}
          </div>

          <p className="text-xs text-[color:var(--sb-muted)] p-3 border border-[color:var(--sb-border)] rounded-[18px]" aria-label={tx("booking.mc133c94c14")}>{cancellationPolicyLabel(salon.cancellationNoticeHours)}</p>

          {/* Totals */}
          <div className="pt-5 border-t border-[color:var(--sb-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 text-sm text-[color:var(--sb-muted)] tabular-nums">
              <Clock className="w-4 h-4 text-[color:var(--sb-accent)]" aria-hidden="true" />
              <span>
                {tx("booking.m17726e1b5a") + " "}{formatDurationAz(totalDurationMinutes)}
              </span>
            </div>
            <div className="text-right">
              <span className="block text-xs text-[color:var(--sb-muted)]">{tx("booking.m9b941e5025")}</span>
              <span className="sb-display text-3xl sm:text-4xl text-[color:var(--sb-ink)] tabular-nums">
                {formatPriceAzn(totalPriceAzn)}
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-7 py-5 bg-[var(--sb-soft)]/55 border-t border-[color:var(--sb-border)] flex flex-col-reverse sm:flex-row items-center justify-end gap-3">
          <Button variant="secondary"
            type="button"
            onClick={onClose}
            className="sb-button-outline w-full sm:w-auto"
          >
            {tx("booking.mc1cf914661")}</Button>

          {!isDemo &&
            (isSaved ? (
              <Button variant="primary"
                type="button"
                onClick={onGoToBookings}
                className="sb-button-primary w-full sm:w-auto inline-flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{tx("booking.m790ff9fb6c")}</span>
              </Button>
            ) : (
              <Button variant="primary" loading={isSubmitting}
                type="button"
                disabled={isSubmitting}
                onClick={() => void onSignInAndConfirm()}
                className="sb-button-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? tx("booking.mcac6f16d6e")
                    : tx("booking.m515d5c19fc")}
                </span>
              </Button>
            ))}
        </div>
      </div>
    </div>
  );
}

import {CustomerRatingControl} from './RatingControls';
import {Button} from './ui/Button.jsx';
import {displayLegacyProfileName} from '../config/brand';
import {systemText} from "../i18n/core";
import { i18n } from '../i18n/core';
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { Reveal } from './Reveal';
import { canMarkBookingNoShow } from '../utils/bookingNoShow';
import { RescheduleBookingControl } from './RescheduleBookingControl';
import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarCheck2, Calendar, Clock, Phone, CheckCircle2, Check, XCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import type { BookingRecord, BookingStatus, Salon } from '../types/salon';
import { addDaysToIsoDate, formatIsoDateAz, getBakuClock } from '../utils/availability';
import { BOOKING_STATUS_META } from '../utils/bookingEngine';
import { formatProfileDateAz } from '../utils/customerProfile';
import { formatDurationAz, formatPriceAzn } from '../utils/salonFilters';
import { agendaStaffOptions, filterAgendaBookings } from '../utils/ownerBookingAgenda';

type Props = {
  ownerSalons: Salon[];
  ownerBookings: BookingRecord[];
  ownerBookingsLoading: boolean;
  ownerBookingsError: string | null;
  bookingActionError: string | null;
  updatingBookingId: string | null;
  handleOwnerBookingStatusChange: (booking: BookingRecord, status: BookingStatus) => Promise<void>;
};

export function OwnerBookingAgenda({ ownerSalons, ownerBookings, ownerBookingsLoading, ownerBookingsError, bookingActionError, updatingBookingId, handleOwnerBookingStatusChange }: Props) {
  useSiteLanguage();
  const [now, setNow] = useState(Date.now);
  const [confirmNoShowId, setConfirmNoShowId] = useState<string | null>(null);
  const [selectedSalonFilter, setSelectedSalonFilter] = useState('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<BookingStatus | 'all'>('all');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState('all');
  const [dailyView, setDailyView] = useState(true);
  const [selectedDate, setSelectedDate] = useState(() => getBakuClock().dateIso);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 30_000);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, []);
  const staffOptions = useMemo(() => agendaStaffOptions(ownerSalons, ownerBookings, selectedSalonFilter), [i18n.language, ownerSalons, ownerBookings, selectedSalonFilter]);
  const filteredOwnerBookings = useMemo(() => filterAgendaBookings(ownerBookings, {
    salonId: selectedSalonFilter, staffKey: selectedStaffFilter,
    status: selectedStatusFilter, date: dailyView ? selectedDate : null,
  }), [i18n.language, ownerBookings, selectedSalonFilter, selectedStaffFilter, selectedStatusFilter, dailyView, selectedDate]);
  return (
        <section
          id="owner-bookings"
          aria-labelledby="owner-bookings-heading"
          className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] overflow-hidden sb-panel"
        >
          <div className="px-6 py-4 bg-[var(--sb-soft)] border-b border-[color:var(--sb-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-4 sb-panel-header">
            <div>
              <p className="text-xs font-semibold text-[color:var(--sb-accent)]">
                {tx("booking.m2447922ef3") + " "}{tx('booking.count',{count:ownerBookings.length})}</p>
              <Reveal as="h2"
                id="owner-bookings-heading"
                className="text-xl font-bold text-[color:var(--sb-ink)] mt-0.5 inline-flex items-center gap-2 sb-heading"
              >
                <CalendarCheck2
                  className="w-5 h-5 text-[color:var(--sb-accent)]"
                  aria-hidden="true"
                />
                <span>{tx("booking.m9d86917eb0")}</span>
              </Reveal>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {ownerSalons.length > 1 && (
                <select
                  aria-label={tx("booking.m59fbbdb1b3")}
                  value={selectedSalonFilter}
                  onChange={(e) => { setSelectedSalonFilter(e.target.value); setSelectedStaffFilter('all'); }}
                  className="h-9 px-3 text-xs font-semibold bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] focus:border-[color:var(--sb-border)]"
                >
                  <option value="all">{tx("booking.mcae64dd334")}</option>
                  {ownerSalons.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label={tx("booking.m2e78d06d8b")}
                value={selectedStaffFilter}
                onChange={(e) => setSelectedStaffFilter(e.target.value)}
                className="h-9 w-full sm:w-auto sm:max-w-64 px-3 text-xs font-semibold bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
              >
                <option value="all">{tx("booking.m1ef0c7291a")}</option>
                {staffOptions.map(option => <option key={option.value} value={option.value}>{systemText(option.label)}</option>)}
              </select>

              <select
                aria-label={tx("booking.m71e15f9a41")}
                value={selectedStatusFilter}
                onChange={(e) =>
                  setSelectedStatusFilter(e.target.value as BookingStatus | 'all')
                }
                className="h-9 px-3 text-xs font-semibold bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] focus:border-[color:var(--sb-border)]"
              >
                <option value="all">{tx("booking.m96a3871c35")}</option>
                <option value="pending">{tx("booking.ma90d2663c2")}</option>
                <option value="confirmed">{tx("booking.meaad0206a0")}</option>
                <option value="completed">{tx("booking.m7c6f3f5f37")}</option>
                <option value="cancelled">{tx("booking.m5b010e36ad")}</option>
                <option value="no_show">{tx("booking.m8fbd2c6d35")}</option>
              </select>
            </div>
          </div>

          <div className="px-4 sm:px-6 py-4 border-b border-[color:var(--sb-border)] space-y-3">
            <div className="sb-owner-day-shortcuts" role="group" aria-label={tx('forest.quickDates')}>{[[-1,'yesterday'],[0,'today'],[1,'tomorrow'],[7,'nextWeek']].map(([offset,key])=>{const date=addDaysToIsoDate(getBakuClock().dateIso,Number(offset));return <Button type="button" variant={dailyView&&selectedDate===date?'primary':'secondary'} key={key} aria-pressed={dailyView&&selectedDate===date} onClick={()=>{setDailyView(true);setSelectedDate(date);}}>{tx('forest.'+key)}</Button>;})}</div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div data-button-group role="group" aria-label={tx("booking.m703914c4c4")} className="flex gap-2">
                <Button type="button" aria-pressed={dailyView} onClick={() => setDailyView(true)} className={`px-3 py-2 text-sm rounded-[18px] border ${dailyView ? 'bg-[var(--sb-black)] text-white' : 'bg-[var(--sb-card)] text-[color:var(--sb-ink)]'}`}>{tx("booking.mf0b3b1127e")}</Button>
                <Button type="button" aria-pressed={!dailyView} onClick={() => setDailyView(false)} className={`px-3 py-2 text-sm rounded-[18px] border ${!dailyView ? 'bg-[var(--sb-black)] text-white' : 'bg-[var(--sb-card)] text-[color:var(--sb-ink)]'}`}>{tx("booking.m9d1d0f6712")}</Button>
              </div>
              {dailyView && <div data-button-group className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" iconOnly type="button" aria-label={tx("booking.mf2bf21c72e")} onClick={() => setSelectedDate(d => addDaysToIsoDate(d, -1))} className=""><ChevronLeft className="w-4 h-4" /></Button>
                <label className="sr-only" htmlFor="owner-agenda-date">{tx("booking.m2f2647ae0d")}</label>
                <input id="owner-agenda-date" type="date" value={selectedDate} onChange={e => { if (e.target.value && e.target.validity.valid) setSelectedDate(e.target.value); }} className="min-w-0 bg-[var(--sb-card)] text-[color:var(--sb-ink)] border border-[color:var(--sb-border)] rounded-[18px] px-2 py-1.5 text-sm" />
                <Button variant="secondary" iconOnly type="button" aria-label={tx("booking.m7ed91a820a")} onClick={() => setSelectedDate(d => addDaysToIsoDate(d, 1))} className=""><ChevronRight className="w-4 h-4" /></Button>
                <Button variant="secondary" type="button" onClick={() => setSelectedDate(getBakuClock().dateIso)} className="">{tx("booking.mdfb2e7d9a4")}</Button>
              </div>}
            </div>
            <p aria-live="polite" className="text-sm text-[color:var(--sb-muted)]">
              {dailyView ? formatIsoDateAz(selectedDate).longLabel : tx("booking.m306eadd05a")} · {tx('booking.count',{count:filteredOwnerBookings.length})}{dailyView && <span className="block text-xs mt-1">{tx("booking.m735f4d7294")}</span>}
            </p>
          </div>

          <div className="p-6 space-y-4">
            {ownerBookingsError && (
              <div
                role="alert"
                className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-3.5 flex items-start gap-2 text-xs sm:text-sm font-medium text-[color:var(--danger)]"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{systemText(ownerBookingsError)}</span>
              </div>
            )}

            {bookingActionError && (
              <div
                role="alert"
                className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-3.5 flex items-start gap-2 text-xs sm:text-sm font-medium text-[color:var(--danger)]"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{systemText(bookingActionError)}</span>
              </div>
            )}

            {ownerBookingsLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="py-8 text-center text-sm font-medium text-[color:var(--sb-muted)]"
              >
                {tx("booking.m7cc437f505")}</div>
            ) : filteredOwnerBookings.length === 0 ? (
              <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-8 text-center space-y-1.5">
                <p className="text-sm font-bold text-[color:var(--sb-ink)]">
                  {tx("booking.m396526a267")}</p>
                <p className="text-xs text-[color:var(--sb-muted)]">
                  {dailyView ? tx("booking.mf11f0a1a1e") : tx("booking.m55d7fbeb98")}
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredOwnerBookings.map((booking) => {
                  const statusMeta = BOOKING_STATUS_META[booking.status];
                  const isUpdating = updatingBookingId === booking.id;
                  const timeRange = booking.endTime
                    ? `${booking.appointmentTime}–${booking.endTime}`
                    : booking.appointmentTime;
                  const cleanPhoneHref = `tel:${booking.customerPhone.replace(/\s+/g, '')}`;

                  return (
                    <Reveal as="article"
                      key={booking.id}
                      className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 sm:p-5 sb-booking-card sb-panel"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-xs font-bold text-[color:var(--sb-accent)]">
                            <span className="sb-name">{booking.salonName}</span>{booking.bookingSource === 'manual' && <span className="ml-2 text-xs text-[color:var(--sb-accent)]">{tx("booking.m6fba588a93")}</span>}
                          </span>
                          <span aria-hidden="true" className="text-[color:var(--sb-ink)]/25">
                            ·
                          </span>
                          <Reveal as="h3" className="text-base font-bold text-[color:var(--sb-ink)] sb-heading-small">
                            {displayLegacyProfileName(booking.customerName)}
                          </Reveal>
                          <span
                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-sm border ${statusMeta.bgClass} ${statusMeta.textClass} ${statusMeta.borderClass}`}
                          >
                            {systemText(statusMeta.label)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--sb-ink)] font-medium tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar
                              className="w-3.5 h-3.5 text-[color:var(--sb-accent)]"
                              aria-hidden="true"
                            />
                            {formatIsoDateAz(booking.appointmentDate).longLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Clock
                              className="w-3.5 h-3.5 text-[color:var(--sb-accent)]"
                              aria-hidden="true"
                            />
                            {timeRange} {" " + tx("booking.mdfac46c1dd")}</span>
                          <a
                            href={cleanPhoneHref}
                            className="inline-flex items-center gap-1 text-[color:var(--sb-accent)] underline-offset-2 "
                          >
                            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{booking.customerPhone}</span>
                          </a>
                        </div>

                        <p className="text-xs text-[color:var(--sb-muted)] tabular-nums">
                          {tx("booking.m9127585b3e") + " "}<strong className="text-[color:var(--sb-ink)]">{booking.staffName}</strong> ·{' '}
                          {booking.serviceNames.map((name,index)=><span key={index} className="sb-name">{name}{index<booking.serviceNames.length-1?', ':''}</span>)} (
                          {formatDurationAz(booking.totalDurationMinutes)})
                        </p>

                        {booking.note && (
                          <p className="text-xs text-[color:var(--sb-muted)] italic">
                            {tx("booking.m2dbc63a5ef")}{booking.note}”
                          </p>
                        )}
                      </div>

                      <div className="sb-booking-side">
                        <div className="text-left lg:text-right tabular-nums">
                          <p className="text-base font-bold text-[color:var(--sb-ink)]">
                            {formatPriceAzn(booking.totalPriceAzn)}
                          </p>
                          {booking.createdAtIso && (
                            <p className="text-[11px] text-[color:var(--sb-muted)]">
                              {tx("booking.m3158fc66f1")}{' '}
                              {formatProfileDateAz(new Date(booking.createdAtIso))}
                            </p>
                          )}
                        </div>

                        <div className="sb-booking-actions"><RescheduleBookingControl booking={booking} disabled={isUpdating} isOwner />
                        <div className="flex flex-wrap items-center gap-2">
                          <CustomerRatingControl booking={booking}/>
                          {booking.status === 'pending' && (
                            <Button variant="success" loading={isUpdating}
                              type="button"
                              disabled={isUpdating}
                              onClick={() =>
                                void handleOwnerBookingStatusChange(
                                  booking,
                                  'confirmed'
                                )
                              }
                              className="inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{tx("booking.m66c7d89c60")}</span>
                            </Button>
                          )}

                          {booking.status === 'confirmed' && (
                            <Button variant="primary" loading={isUpdating}
                              type="button"
                              disabled={isUpdating}
                              onClick={() =>
                                void handleOwnerBookingStatusChange(
                                  booking,
                                  'completed'
                                )
                              }
                              className="inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <CheckCircle2
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>{tx("booking.m7c6f3f5f37")}</span>
                            </Button>
                          )}

                          {canMarkBookingNoShow(booking, now) && (
                            confirmNoShowId === booking.id ? (
                              <div data-button-group className="flex flex-wrap items-center gap-2">
                                <Button variant="danger" loading={isUpdating}
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => {
                                    setConfirmNoShowId(null);
                                    void handleOwnerBookingStatusChange(
                                      booking,
                                      'no_show'
                                    );
                                  }}
                                  className="inline-flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  <span>{tx("booking.m20c8c02462")}</span>
                                </Button>
                                <Button variant="secondary" loading={isUpdating}
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => setConfirmNoShowId(null)}
                                  className="inline-flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  <span>{tx("booking.mb68a3150ea")}</span>
                                </Button>
                              </div>
                            ) : (
                              <Button variant="secondary" loading={isUpdating}
                                type="button"
                                disabled={isUpdating}
                                onClick={() => setConfirmNoShowId(booking.id)}
                                className="inline-flex items-center gap-1.5 disabled:opacity-50"
                              >
                                <span>{tx("booking.m8fbd2c6d35")}</span>
                              </Button>
                            )
                          )}

                          {(booking.status === 'pending' ||
                            booking.status === 'confirmed') && (
                            <Button variant="danger-ghost" loading={isUpdating}
                              type="button"
                              disabled={isUpdating}
                              onClick={() =>
                                void handleOwnerBookingStatusChange(
                                  booking,
                                  'cancelled'
                                )
                              }
                              className="inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <XCircle
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>{tx("booking.m94727eacbd")}</span>
                            </Button>
                          )}
                        </div>
                      </div></div>
                    </Reveal>
                  );
                })}
              </div>
            )}
          </div>
        </section>
  );
}

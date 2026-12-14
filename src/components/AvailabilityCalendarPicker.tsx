import {Button} from './ui/Button.jsx';
import {useState,useEffect} from 'react';
import {activeLanguage,formatClock} from '../i18n/core';
import {displayCalendarMonth} from '../utils/displayDate';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { Reveal } from './Reveal';
import { AlertCircle, Calendar, ChevronLeft, ChevronRight, Clock, Globe, Info } from 'lucide-react';
import type { AvailabilityBookingScope } from '../services/salonService';
import type {
  AvailabilityCalendarDay,
  AvailableTimeSlot,
  DynamicAvailabilityResult,
} from '../utils/availability';
import { getBakuClock,formatIsoDateAz } from '../utils/availability';
import { STAFF_WEEK_DAYS } from '../utils/salonScheduling';

interface AvailabilityCalendarPickerProps {
  isDemoSalon: boolean;
  isApprovedRealSalon: boolean;
  selectedDateIso: string;
  onSelectDate: (dateIso: string) => void;
  selectedSlotStartTime: string | null;
  onSelectSlot: (slot: AvailableTimeSlot | null) => void;
  calendarDays: AvailabilityCalendarDay[];
  dayAvailability: DynamicAvailabilityResult;
  bookingsLoading: boolean;
  bookingsError: string | null;
  bookingScope: AvailabilityBookingScope;
  slotLocksActive?: boolean;
  selectedStaffName: string | null;
}

export function AvailabilityCalendarPicker({
  isDemoSalon,
  isApprovedRealSalon,
  selectedDateIso,
  onSelectDate,
  selectedSlotStartTime,
  onSelectSlot,
  calendarDays,
  dayAvailability,
  bookingsLoading,
  bookingsError,
  bookingScope,
  slotLocksActive = false,
  selectedStaffName,
}: AvailabilityCalendarPickerProps) {
  useSiteLanguage();
  const todayIso = getBakuClock().dateIso;
  const selectedCalDay =
    calendarDays.find((d) => d.dateIso === selectedDateIso) ?? calendarDays[0];

  const nextAvailableDay = !selectedCalDay?.availableCount
    ? calendarDays.find(day => day.dateIso >= todayIso && day.availableCount > 0)
    : undefined;

  const [visibleMonth,setMonth]=useState(selectedDateIso.slice(0,7));
  useEffect(()=>setMonth(selectedDateIso.slice(0,7)),[selectedDateIso]);
  const firstMonth=calendarDays[0]?.dateIso.slice(0,7)??todayIso.slice(0,7);
  const lastMonth=calendarDays.at(-1)?.dateIso.slice(0,7)??firstMonth;
  const month=visibleMonth<firstMonth?firstMonth:visibleMonth>lastMonth?lastMonth:visibleMonth;
  const knownDates=new Map(calendarDays.map(day=>[day.dateIso,day]));
  const [year,monthNumber]=month.split('-').map(Number);
  const monthDate=new Date(Date.UTC(year,monthNumber-1,1,12));
  const leadingEmptyCount=(monthDate.getUTCDay()+6)%7;
  const dayCount=new Date(Date.UTC(year,monthNumber,0)).getUTCDate();
  const shownDays=Array.from({length:dayCount},(_,index)=>{
    const dateIso=`${month}-${String(index+1).padStart(2,'0')}`;
    return knownDates.get(dateIso)??{dateIso,...formatIsoDateAz(dateIso),dayKey:STAFF_WEEK_DAYS[(new Date(`${dateIso}T12:00:00Z`).getUTCDay()+6)%7].dayKey,isToday:dateIso===todayIso,isTomorrow:false,isWorkingDay:false,availableCount:0};
  });
  const monthLabel=displayCalendarMonth(year,monthNumber,activeLanguage());
  const moveMonth=(direction:number)=>{const date=new Date(Date.UTC(year,monthNumber-1+direction,1));setMonth(`${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}`);};

  return (
    <section
      aria-labelledby="availability-heading"
      className="sk-calendar"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          
          <Reveal as="h2"
            id="availability-heading"
            tabIndex={-1}
            className="text-2xl font-bold text-[color:var(--sb-ink)] sb-heading"
          >
            {tx("common.m91dacec01f")}</Reveal>
        </div>

        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--sb-muted)] tabular-nums">
          <Globe className="w-3.5 h-3.5 text-[color:var(--sb-accent)]" aria-hidden="true" />
          <span>{tx("common.m26250c0035")}</span>
        </p>
      </div>

      {!isDemoSalon && !isApprovedRealSalon ? (
        <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-6 space-y-1.5">
          <p className="text-sm font-bold text-[color:var(--sb-ink)]">
            {tx("common.m7525fa98a3")}</p>
          <p className="sb-copy text-xs sm:text-sm text-[color:var(--sb-muted)] leading-relaxed">{tx("common.m2b80625b6f")}</p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Responsive Calendar Grid (Asia/Baku) */}
          <div className="sk-month-card sb-booking-calendar">
            <div className="sb-calendar-month-nav">
              <Button type="button" disabled={month<=firstMonth} onClick={()=>moveMonth(-1)} aria-label={tx('common.schedule.previousMonth')}><ChevronLeft size={18} aria-hidden="true"/></Button>
              <h3 aria-live="polite">{monthLabel}</h3>
              <Button type="button" disabled={month>=lastMonth} onClick={()=>moveMonth(1)} aria-label={tx('common.schedule.nextMonth')}><ChevronRight size={18} aria-hidden="true"/></Button>
            </div>
            <div className="sk-calendar-selected-date flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[color:var(--sb-border)]">
              <div className="inline-flex items-center gap-2 text-sm font-bold text-[color:var(--sb-ink)]">
                <Calendar
                  className="w-4 h-4 text-[color:var(--sb-accent)]"
                  aria-hidden="true"
                />
                <span>
                  {selectedCalDay
                    ? selectedCalDay.longLabel
                    : tx("common.maddd85d94b")}
                </span>
              </div>

              {nextAvailableDay&&!bookingsLoading&&!bookingsError&&<Button variant="secondary" onClick={()=>onSelectDate(nextAvailableDay.dateIso)}>{tx('bookingExperience.firstDay',{date:nextAvailableDay.longLabel})}</Button>}
            </div>

            {/* Weekday Header Row */}
            <div
              aria-hidden="true"
              className="sb-calendar-weekdays"
            >
              {STAFF_WEEK_DAYS.map((wd) => (
                <div key={wd.dayKey} className="py-1">
                  {systemText(wd.shortLabel)}
                </div>
              ))}
            </div>

            {/* Calendar cells for the visible month */}
            <div
              role="group"
              aria-label={tx("common.mffc544b8a1")}
              className="sb-calendar-days"
            >
              {Array.from({ length: leadingEmptyCount }).map((_, idx) => (
                <div
                  key={`empty-${idx}`}
                  aria-hidden="true"
                  className="sb-calendar-spacer"
                />
              ))}

              {shownDays.map((day) => {
                const known=knownDates.has(day.dateIso);
                const isSelected = day.dateIso === selectedDateIso;
                const isPast = day.dateIso < todayIso;
                const hasSlots = day.availableCount > 0;
                const ariaDesc = !known ? tx("common.schedule.outside") : !day.isWorkingDay
                  ? tx("common.m631f9d704e")
                  : hasSlots
                  ? tx("common.m7d90b45941", {v0: day.availableCount})
                  : tx("common.m5032f0872a");

                return (
                  <Button
                    key={day.dateIso}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={!known||isPast}
                    aria-label={`${day.longLabel} — ${ariaDesc}`}
                    onClick={() => {
                      onSelectDate(day.dateIso);
                      onSelectSlot(null);
                    }}
                    title={`${day.longLabel} — ${ariaDesc}`}
                    data-past={isPast || undefined}
                    data-sunday={day.dayKey === 'sun' || undefined}
                    data-availability={!known?'outside':day.isWorkingDay && hasSlots ? 'available' : 'unavailable'}
                    aria-current={day.isToday ? 'date' : undefined}
                    className="sb-calendar-day"
                  >
                    <span>{day.dayNumber}</span>
                  </Button>
                );
              })}
            </div>

            <div className="sb-calendar-legend">
              <span><i className="sb-calendar-available" aria-hidden="true"/>{tx('common.calendar.available')}</span>
              <span><i className="sb-calendar-unavailable" aria-hidden="true"/>{tx('common.calendar.unavailable')}</span>
              <span><i className="sb-calendar-selected" aria-hidden="true"/>{tx('common.calendar.selected')}</span>
              <span><i className="sb-calendar-past" aria-hidden="true"/>{tx('common.calendar.past')}</span>
              <span><i className="sb-calendar-sunday" aria-hidden="true"/>{tx('common.calendar.sunday')}</span>
            </div>
          </div>

          {/* Real Firestore Booking Fetch Loading / Error */}
          {bookingsLoading && (
            <div
              role="status"
              aria-live="polite"
              className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-4 text-xs sm:text-sm text-[color:var(--sb-ink)] font-medium"
            >
              {tx("common.mb5a309d3fe")}</div>
          )}

          {bookingsError && (
            <div
              role="alert"
              className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-start gap-2.5 text-xs sm:text-sm text-[color:var(--danger)]"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{systemText(bookingsError)}</span>
            </div>
          )}

          {/* Available Time Slots Grid */}
          <div className="sk-time-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[color:var(--sb-border)]">
              <div className="space-y-0.5">
                <Reveal as="h3" className="text-sm sm:text-base font-bold text-[color:var(--sb-ink)] inline-flex items-center gap-2 sb-heading-small">
                  <Clock
                    className="w-4 h-4 text-[color:var(--sb-accent)]"
                    aria-hidden="true"
                  />
                  <span>
                    {tx("design.availableTimes")}
                  </span>
                </Reveal>
                {dayAvailability.shiftWindowLabel && (
                  <p className="text-xs text-[color:var(--sb-muted)] tabular-nums">
                    {selectedStaffName ? `${selectedStaffName}: ` : ''}
                    {tx("common.m816b39434b") + " "}{formatClock(dayAvailability.shiftWindowLabel)}
                    {dayAvailability.breakWindowLabel
                      ? tx("common.mb1bd0cc32a", {v0: formatClock(dayAvailability.breakWindowLabel)})
                      : ''}
                  </p>
                )}
              </div>

              <span className="text-xs font-semibold text-[color:var(--sb-accent)] tabular-nums">
                {tx("design.availableTimeCount",{count:dayAvailability.slots.length})}</span>
            </div>


            {dayAvailability.slots.length === 0 ? (
              <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-6 text-center space-y-1.5">
                <p className="text-sm font-semibold text-[color:var(--sb-ink)]">
                  {tx("common.m7f945a75f9")}</p>
                <p className="text-xs text-[color:var(--sb-muted)] leading-relaxed">
                  {dayAvailability.emptyReasonAz ??
                    tx("common.mf514b520fd")}
                </p>
              </div>
            ) : (
              <div
                role="listbox"
                aria-label={tx("common.md2a98eb18f")}
                className="sb-time-options grid grid-cols-2 gap-x-6 gap-y-2"
              >
                {dayAvailability.slots.map((slot) => {
                  const isSelected = selectedSlotStartTime === slot.startTime;
                  return (
                    <Button
                      key={slot.startTime}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      aria-label={`${slot.startTime}–${slot.endTime}`}
                      title={`${slot.startTime}–${slot.endTime}`}
                      onClick={() => onSelectSlot(isSelected ? null : slot)}
                      className={`sb-time-option p-3 border-b text-center transition-colors cursor-pointer tabular-nums space-y-0.5 ${
                        isSelected
                          ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)] ring-1 ring-[#AD8B60]'
                          : 'bg-[var(--sb-bg)] text-[color:var(--sb-ink)] border-[color:var(--sb-border)] '
                      }`}
                    >
                      <span className="sk-slot-range block text-sm font-bold">
                        {formatClock(slot.startTime)}–{formatClock(slot.endTime)}
                      </span>
                      <span
                        className={`sk-slot-duplicate block text-[11px] ${
                          isSelected ? 'text-[color:var(--sb-soft)]/85' : 'text-[color:var(--sb-muted)]'
                        }`}
                      >
                        {formatClock(slot.startTime)}–{formatClock(slot.endTime)}
                      </span>
                      {selectedStaffName === null &&
                        slot.availableStaffIds.length > 0 && (
                          <span
                            className={`block text-[10px] font-medium ${
                              isSelected ? 'text-[#E7D4B5]' : 'text-[color:var(--sb-accent)]'
                            }`}
                          >
                            {slot.availableStaffIds.length} {" " + tx("common.m48e01494ce")}</span>
                        )}
                    </Button>
                  );
                })}
              </div>
            )}

            {/* Honest Scope Note */}
            <div className="pt-2 border-t border-[color:var(--sb-border)] flex items-start gap-2 text-[11px] text-[color:var(--sb-muted)] leading-relaxed">
              <Info
                className="w-3.5 h-3.5 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p>
                {bookingScope === 'demo_none'
                  ? tx("common.m62fee4eec1")
                  : bookingScope === 'public_unauthenticated'
                  ? tx("common.mce6a3e8ad4")
                  : slotLocksActive || bookingScope === 'all_salon'
                  ? tx("common.m74a6d2ac31")
                  : tx("common.me1c0d6eb7d")}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

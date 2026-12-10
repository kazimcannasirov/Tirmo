import {ownerStaffLimit} from '../utils/subscriptionPolicy';
import {Button} from './ui/Button.jsx';
import {TimeRangeFields} from './TimeRangeFields';
import {serviceDisplayText} from '../utils/serviceDisplay';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import { Reveal } from './Reveal';
import { CANCELLATION_NOTICE_HOURS } from '../utils/cancellationPolicy';
import { StaffTimeOffEditor } from './StaffTimeOffEditor';
import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Scissors,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { updateSalonSchedulingInFirestore } from '../services/salonService';
import type { BookingRecord, Salon, StaffMember, StaffWorkingDay } from '../types/salon';
import {
  DEFAULT_WORKING_HOURS,
  type SalonServiceDraft,
} from '../utils/salonRegistration';
import {
  createEmptyStaffMember,
  findStaffShiftsOutsideSalonHours,
  normalizeStaffWeeklySchedule,
  validateSalonSchedulingDraft,
  type SalonSchedulingValidationResult,
} from '../utils/salonScheduling';

interface SalonSchedulingManagerProps {
  salon: Salon;
  bookings: BookingRecord[];
  bookingsLoading: boolean;
  bookingsError: string | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  initialTab?: ManagerTab;
  onTabChange?: (tab:ManagerTab)=>void;
}

type ManagerTab = 'services' | 'staff' | 'schedules';

export function SalonSchedulingManager({
  salon,
  bookings,
  bookingsLoading,
  bookingsError,
  onClose,
  onSaved,
  initialTab='services',
  onTabChange,
}: SalonSchedulingManagerProps) {
  useSiteLanguage();
  const initialWorkingHours =
    salon.workingHours.length > 0
      ? salon.workingHours.map((w) => ({ ...w }))
      : DEFAULT_WORKING_HOURS.map((w) => ({ ...w }));

  const [cancellationNoticeHours,setCancellationNoticeHours] = useState(salon.cancellationNoticeHours ?? 0);
  const [ownTab,setOwnTab] = useState<ManagerTab>(initialTab);
  const activeTab = onTabChange ? initialTab : ownTab;
  const setActiveTab = onTabChange ?? setOwnTab;
  useEffect(()=>setOwnTab(initialTab),[initialTab]);

  const [services, setServices] = useState<SalonServiceDraft[]>(() =>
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
            isActive: true,
          },
        ]
  );

  const staffLimit = ownerStaffLimit(salon.requestedPlan);
  const [staff, setStaff] = useState<StaffMember[]>(() =>
    salon.staff.map((m) => ({
      ...m,
      isActive: m.isActive !== false,
      allowOutsideSalonHours:
        m.allowOutsideSalonHours === true ||
        salon.allowOutsideSalonHours === true,
      weeklySchedule: normalizeStaffWeeklySchedule(
        m.weeklySchedule,
        initialWorkingHours
      ),
    }))
  );

  const [workingHours, setWorkingHours] = useState(initialWorkingHours);
  const [selectedScheduleStaffId, setSelectedScheduleStaffId] = useState<
    string | null
  >(() => salon.staff[0]?.id ?? null);

  const [validation, setValidation] =
    useState<SalonSchedulingValidationResult | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const clearStatus = () => {
    setSaveError(null);
    setSaveSuccess(false);
  };

  // --- Services Handlers ---
  const handleAddService = () => {
    if (services.length >= 20) return;
    clearStatus();
    setServices((prev) => [
      ...prev,
      {
        id: `srv-${Date.now().toString(36)}-${prev.length + 1}`,
        category: DATA.d06c0b90642,
        name: '',
        description: '',
        durationMinutes: 45,
        priceAzn: 30,
        isActive: true,
      },
    ]);
  };

  const handleUpdateService = (
    index: number,
    patch: Partial<SalonServiceDraft>
  ) => {
    clearStatus();
    setServices((prev) =>
      prev.map((srv, idx) => (idx === index ? { ...srv, ...patch } : srv))
    );
  };

  const handleRemoveService = (index: number) => {
    if (services.length <= 1) return;
    clearStatus();
    setServices((prev) => prev.filter((_, idx) => idx !== index));
  };

  // --- Staff Handlers ---
  const handleAddStaff = () => {
    if (staff.length >= staffLimit) return;
    clearStatus();
    const nextMember = createEmptyStaffMember(
      salon.id,
      workingHours,
      `${Date.now().toString(36)}-${staff.length + 1}`
    );
    setStaff((prev) => [...prev, nextMember]);
    setSelectedScheduleStaffId(nextMember.id);
  };

  const handleUpdateStaff = (
    staffId: string,
    patch: Partial<StaffMember>
  ) => {
    clearStatus();
    setStaff((prev) =>
      prev.map((m) => (m.id === staffId ? { ...m, ...patch } : m))
    );
  };

  const handleRemoveStaff = (staffId: string) => {
    clearStatus();
    setStaff((prev) => {
      const next = prev.filter((m) => m.id !== staffId);
      if (selectedScheduleStaffId === staffId) {
        setSelectedScheduleStaffId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  // --- Weekly Schedule Handlers ---
  const handleUpdateStaffDay = (
    staffId: string,
    dayIndex: number,
    patch: Partial<StaffWorkingDay>
  ) => {
    clearStatus();
    setStaff((prev) =>
      prev.map((m) => {
        if (m.id !== staffId) return m;
        const schedule = normalizeStaffWeeklySchedule(
          m.weeklySchedule,
          workingHours
        );
        return {
          ...m,
          weeklySchedule: schedule.map((day, idx) =>
            idx === dayIndex ? { ...day, ...patch } : day
          ),
        };
      })
    );
  };

  const handleCopyMondayToOpenDays = (staffId: string) => {
    clearStatus();
    setStaff((prev) =>
      prev.map((m) => {
        if (m.id !== staffId) return m;
        const schedule = normalizeStaffWeeklySchedule(
          m.weeklySchedule,
          workingHours
        );
        const monday = schedule[0];
        if (!monday) return m;
        return {
          ...m,
          weeklySchedule: schedule.map((day, idx) =>
            idx === 0 || day.isDayOff
              ? day
              : {
                  ...day,
                  startTime: monday.startTime,
                  endTime: monday.endTime,
                  hasBreak: monday.hasBreak,
                  breakStart: monday.breakStart,
                  breakEnd: monday.breakEnd,
                }
          ),
        };
      })
    );
  };

  const handleSalonWorkingHourChange = (
    index: number,
    patch: { hours?: string; isClosed?: boolean }
  ) => {
    clearStatus();
    setWorkingHours((prev) =>
      prev.map((wh, idx) => (idx === index ? { ...wh, ...patch } : wh))
    );
  };

  const handleToggleAllOutsideSalonHours = (allowed: boolean) => {
    clearStatus();
    setStaff((prev) =>
      prev.map((m) => ({
        ...m,
        allowOutsideSalonHours: allowed,
      }))
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(false);

    const check = validateSalonSchedulingDraft({
      services,
      staff,
      workingHours,
    });
    setValidation(check);

    if (!check.isValid) {
      if (check.servicesError) {
        setActiveTab('services');
      } else if (Object.keys(check.staffErrors).length > 0) {
        const firstStaffErr = Object.values(check.staffErrors)[0];
        if (firstStaffErr?.schedule && !firstStaffErr.fullName && !firstStaffErr.role) {
          setSelectedScheduleStaffId(firstStaffErr.staffId);
          setActiveTab('schedules');
        } else {
          setActiveTab('staff');
        }
      } else if (check.workingHoursError) {
        setActiveTab('schedules');
      }
      setSaveError(
        tx("mySalons.m5b35a57a84")
      );
      return;
    }

    setIsSaving(true);
    try {
      await updateSalonSchedulingInFirestore(salon.id, {
        services,
        staff,
        workingHours,
        cancellationNoticeHours,
      });
      await onSaved();
      setSaveSuccess(true);
    } catch {
      setSaveError(
        tx("mySalons.m1b5028b22e")
      );
    } finally {
      setIsSaving(false);
    }
  };

  const activeServicesCount = services.filter((s) => s.isActive !== false).length;
  const activeStaffCount = staff.filter((m) => m.isActive !== false).length;
  const scheduleStaff =
    staff.find((m) => m.id === selectedScheduleStaffId) ?? staff[0] ?? null;

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
      className={onTabChange?"space-y-5":"border-t border-[color:var(--sb-border)] bg-[var(--sb-bg)] p-6 space-y-6"}
    >
      {/* Header */}
      {!onTabChange&&<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[color:var(--sb-border)]">
        <div>
          
          <Reveal as="h3" className="text-lg sm:text-xl font-bold text-[color:var(--sb-ink)] sb-heading-small">
            <span className="sb-name">{salon.name}</span> {" " + tx("mySalons.m021c8f7c6b")}</Reveal>
        </div>

        <Button variant="ghost"
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{tx("mySalons.m16e8726c6c")}</span>
        </Button>
      </div>}

      {/* Sub-navigation Tabs */}
      <div hidden={Boolean(onTabChange)} data-button-group
        role="tablist"
        aria-label={tx("mySalons.m15b79bef48")}
        className="flex flex-wrap gap-2"
      >
        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === 'services'}
          onClick={() => setActiveTab('services')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-[18px] border transition-colors cursor-pointer ${
            activeTab === 'services'
              ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)]'
              : 'bg-[var(--sb-card)] text-[color:var(--sb-ink)] border-[color:var(--sb-border)] '
          }`}
        >
          <Scissors className="w-4 h-4" aria-hidden="true" />
          <span>
            {tx("mySalons.m7deff58ce1")}{activeServicesCount}/{services.length})
          </span>
        </Button>

        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === 'staff'}
          onClick={() => setActiveTab('staff')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-[18px] border transition-colors cursor-pointer ${
            activeTab === 'staff'
              ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)]'
              : 'bg-[var(--sb-card)] text-[color:var(--sb-ink)] border-[color:var(--sb-border)] '
          }`}
        >
          <Users className="w-4 h-4" aria-hidden="true" />
          <span>
            {tx("mySalons.m9ff7fedbd2")}{activeStaffCount}/{staff.length})
          </span>
        </Button>

        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === 'schedules'}
          onClick={() => setActiveTab('schedules')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-[18px] border transition-colors cursor-pointer ${
            activeTab === 'schedules'
              ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)]'
              : 'bg-[var(--sb-card)] text-[color:var(--sb-ink)] border-[color:var(--sb-border)] '
          }`}
        >
          <CalendarClock className="w-4 h-4" aria-hidden="true" />
          <span>{tx("mySalons.mc63e4a6d9c")}</span>
        </Button>
      </div>

      {/* Feedback Alerts */}
      {saveError && (
        <div
          role="alert"
          className="bg-[var(--sb-black)]/10 border border-[color:var(--sb-border)] rounded-[18px] p-3.5 flex items-start gap-2.5 text-xs sm:text-sm font-medium text-[color:var(--danger)]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{systemText(saveError)}</span>
        </div>
      )}

      {saveSuccess && (
        <div
          role="status"
          className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-3.5 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[color:var(--sb-ink)]"
        >
          <CheckCircle2
            className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0"
            aria-hidden="true"
          />
          <span>
            {tx("mySalons.m134a78ff84")}</span>
        </div>
      )}

      {/* TAB 1: Services Management */}
      {activeTab === 'services' && (
        <section role="tabpanel" key={activeTab} data-motion-key={activeTab} aria-label={tx("mySalons.m8e3fa86ed6")} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-[color:var(--sb-ink)]">
                {tx("mySalons.m54a0666265")}</h4>
              
            </div>
            <Button variant="secondary"
              type="button"
              disabled={services.length >= 20}
              onClick={handleAddService}
              className="inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tx("mySalons.m149c681667")}</span>
            </Button>
          </div>

          {validation?.servicesError && (
            <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)]">
              {systemText(validation.servicesError)}
            </p>
          )}

          <div className="space-y-3">
            {services.map((srv, idx) => {
              const isActive = srv.isActive !== false;
              return (
                <div
                  key={srv.id}
                  className={`border rounded-[18px] p-4 space-y-3 transition-colors ${
                    isActive
                      ? 'bg-[var(--sb-card)] border-[color:var(--sb-border)]'
                      : 'bg-[var(--sb-soft)]/60 border-[color:var(--sb-border)] opacity-85'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[color:var(--sb-border)]">
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-sm border ${
                        isActive
                          ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)]'
                          : 'bg-[var(--sb-bg)] text-[color:var(--sb-muted)] border-[color:var(--sb-border)]'
                      }`}
                    >
                      {isActive ? tx("mySalons.m7254160f72") : tx("mySalons.mafde7813ce")}
                    </span>

                    <div className="flex items-center gap-2">
                      <Button variant="secondary"
                        type="button"
                        onClick={() =>
                          handleUpdateService(idx, { isActive: !isActive })
                        }
                        className=""
                      >
                        {isActive ? tx("mySalons.m9250335fcd") : tx("mySalons.m974d0e52f4")}
                      </Button>

                      {services.length > 1 && (
                        <Button variant="ghost" iconOnly
                          type="button"
                          aria-label={tx("mySalons.m96686a5192", {v0:srv.name || tx("mySalons.m7ff0213a1c")})}
                          onClick={() => handleRemoveService(idx)}
                          className=""
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                        {tx("mySalons.m0b7fe85fae")}</label>
                      <input
                        type="text"
                        maxLength={100}
                        value={srv.name}
                        onChange={(e) =>
                          handleUpdateService(idx, { name: e.target.value })
                        }
                        placeholder={tx("mySalons.m25d714a0f9")}
                        className="w-full h-9 px-3 text-xs sm:text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                        {tx("mySalons.m6efb264b84")}</label>
                      <input
                        type="text"
                        maxLength={60}
                        value={serviceDisplayText(srv.category)}
                        onChange={(e) =>
                          handleUpdateService(idx, { category: e.target.value })
                        }
                        placeholder={tx("mySalons.mf4c828136a")}
                        className="w-full h-9 px-3 text-xs sm:text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                        {tx("mySalons.mf05ca435fb")}</label>
                      <input
                        type="number"
                        min={10}
                        max={360}
                        value={srv.durationMinutes}
                        onChange={(e) =>
                          handleUpdateService(idx, {
                            durationMinutes: Number(e.target.value),
                          })
                        }
                        className="w-full h-9 px-3 text-xs sm:text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                        {tx("mySalons.m597d749b20")}</label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={srv.priceAzn}
                        onChange={(e) =>
                          handleUpdateService(idx, {
                            priceAzn: Number(e.target.value),
                          })
                        }
                        className="w-full h-9 px-3 text-xs sm:text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                      {tx("mySalons.mcee4e4b0e9")}</label>
                    <input
                      type="text"
                      maxLength={300}
                      value={serviceDisplayText(srv.description)}
                      onChange={(e) =>
                        handleUpdateService(idx, {
                          description: e.target.value,
                        })
                      }
                      placeholder={tx("mySalons.md2e96977c9")}
                      className="w-full h-9 px-3 text-xs bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 2: Staff Members Management */}
      {activeTab === 'staff' && (
        <section role="tabpanel" key={activeTab} data-motion-key={activeTab} aria-label={tx("mySalons.mbabfe9f4ce")} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-[color:var(--sb-ink)]">
                {tx("mySalons.mc6808b6484")}</h4>
              
            </div>
            <Button variant="primary"
              type="button"
              disabled={staff.length >= staffLimit}
              onClick={handleAddStaff}
              className="inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tx("mySalons.mf8ffeafd59")}</span>
            </Button>
          </div>

          {validation?.staffErrors.__limit?.schedule && (
            <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)]">
              {systemText(validation.staffErrors.__limit.schedule)}
            </p>
          )}

          {staff.length === 0 ? (
            <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-[color:var(--sb-ink)]">
                {tx("mySalons.m8e5a1afabf")}</p>
              <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("mySalons.m00663e762e")}</p>
              <Button variant="primary"
                type="button"
                onClick={handleAddStaff}
                className="inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tx("mySalons.m5428cbd59b")}</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {staff.map((member) => {
                const isActive = member.isActive !== false;
                const err = validation?.staffErrors[member.id];
                return (
                  <div
                    key={member.id}
                    className={`border rounded-[18px] p-4 space-y-3 transition-colors ${
                      isActive
                        ? 'bg-[var(--sb-card)] border-[color:var(--sb-border)]'
                        : 'bg-[var(--sb-soft)]/60 border-[color:var(--sb-border)] opacity-85'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[color:var(--sb-border)]">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-sm border ${
                          isActive
                            ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)]'
                            : 'bg-[var(--sb-bg)] text-[color:var(--sb-muted)] border-[color:var(--sb-border)]'
                        }`}
                      >
                        {isActive ? (
                          <UserCheck className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <UserX className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{isActive ? tx("mySalons.m102b971328") : tx("mySalons.m068e9f60d3")}</span>
                      </span>

                      <div data-button-group className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary"
                          type="button"
                          onClick={() => {
                            setSelectedScheduleStaffId(member.id);
                            setActiveTab('schedules');
                          }}
                          className="inline-flex items-center gap-1"
                        >
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{tx("mySalons.mc63e4a6d9c")}</span>
                        </Button>

                        <Button variant="secondary"
                          type="button"
                          onClick={() =>
                            handleUpdateStaff(member.id, {
                              isActive: !isActive,
                            })
                          }
                          className=""
                        >
                          {isActive ? tx("mySalons.m9250335fcd") : tx("mySalons.m974d0e52f4")}
                        </Button>

                        <Button variant="ghost" iconOnly
                          type="button"
                          aria-label={tx("mySalons.m96686a5192", {v0:member.fullName || tx("mySalons.ma01259da10")})}
                          onClick={() => handleRemoveStaff(member.id)}
                          className=""
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                          {tx("mySalons.m3ecec291ac")}</label>
                        <input
                          type="text"
                          maxLength={80}
                          value={member.fullName}
                          onChange={(e) =>
                            handleUpdateStaff(member.id, {
                              fullName: e.target.value,
                            })
                          }
                          placeholder={tx("mySalons.mfa0f8b357b")}
                          className="w-full h-9 px-3 text-xs sm:text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                        />
                        {err?.fullName && (
                          <p className="text-[11px] text-[color:var(--sb-error)] mt-1">
                            {err.fullName}
                          </p>
                        )}
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                          {tx("mySalons.md217d4321e")}</label>
                        <input
                          type="text"
                          maxLength={80}
                          value={member.role}
                          onChange={(e) =>
                            handleUpdateStaff(member.id, {
                              role: e.target.value,
                            })
                          }
                          placeholder={tx("mySalons.m6a1d2582a2")}
                          className="w-full h-9 px-3 text-xs sm:text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                        />
                        {err?.role && (
                          <p className="text-[11px] text-[color:var(--sb-error)] mt-1">
                            {err.role}
                          </p>
                        )}
                      </div>

                      <label className="sm:col-span-12 block min-w-0">
                        <span>{tx('staffPublic.bio')}</span>
                        <textarea rows={3} maxLength={600} value={member.bio??''}
                          onChange={event=>handleUpdateStaff(member.id,{bio:event.target.value})}
                          className="w-full min-w-0 rounded-lg border border-[color:var(--sb-border)] px-3 py-2"/>
                      </label>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-[color:var(--sb-muted)] mb-1">
                          {tx("mySalons.m5e275c1ed3")}</label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={member.experienceYears}
                          onChange={(e) =>
                            handleUpdateStaff(member.id, {
                              experienceYears: Number(e.target.value),
                            })
                          }
                          className="w-full h-9 px-3 text-xs sm:text-sm bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)] tabular-nums"
                        />
                        {err?.experienceYears && (
                          <p className="text-[11px] text-[color:var(--sb-error)] mt-1">
                            {err.experienceYears}
                          </p>
                        )}
                      </div>
                    </div>

                    {err?.schedule && (
                      <p className="text-xs text-[color:var(--sb-error)]">{err.schedule}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Weekly Working Hours, Breaks & Days Off */}
      {activeTab === 'schedules' && (
        <section role="tabpanel" key={activeTab} data-motion-key={activeTab} aria-label={tx("mySalons.mc2be35a6d0")} className="space-y-6">
          {/* Staff Weekly Working Hours, Breaks & Days Off */}
          <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[color:var(--sb-border)]">
              <div>
                <h4 className="text-sm font-bold text-[color:var(--sb-ink)]">
                  {tx("mySalons.mb330daf1e3")}</h4>
                <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("mySalons.m3fd98ff85a")}</p>
              </div>
              {staff.length === 0 && (
                <Button variant="primary"
                  type="button"
                  onClick={() => {
                    handleAddStaff();
                  }}
                  className="inline-flex items-center gap-1.5 self-start"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tx("mySalons.m5428cbd59b")}</span>
                </Button>
              )}
            </div>

            {staff.length === 0 ? (
              <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("mySalons.mbaf1eb0866")}</p>
            ) : (
              <div className="space-y-4">
                {/* Staff selector */}
                <div className="flex flex-wrap gap-2">
                  {staff.map((m) => {
                    const isSelected = scheduleStaff?.id === m.id;
                    return (
                      <Button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedScheduleStaffId(m.id)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-[18px] border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)]'
                            : 'bg-[var(--sb-bg)] text-[color:var(--sb-ink)] border-[color:var(--sb-border)] '
                        }`}
                      >
                        {m.fullName.trim() || tx("mySalons.mb535933d2e")}
                        {m.isActive === false ? tx("mySalons.m5222d2070d") : ''}
                      </Button>
                    );
                  })}
                </div>

                {staff.length > 0 && (
                  <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-3.5 space-y-2">
                    <label className="flex items-start gap-2.5 text-xs text-[color:var(--sb-ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          staff.length > 0 &&
                          staff.every((m) => m.allowOutsideSalonHours === true)
                        }
                        onChange={(e) =>
                          handleToggleAllOutsideSalonHours(e.target.checked)
                        }
                        className="mt-0.5 w-3.5 h-3.5 accent-[#392B26]"
                      />
                      <span>
                        <span className="font-semibold block">
                          {tx("mySalons.m37a24d5162")}</span>
                        <span className="text-[11px] text-[color:var(--sb-muted)]">
                          {tx("mySalons.m0c1a41b8a6")}</span>
                      </span>
                    </label>
                  </div>
                )}

                {scheduleStaff && (() => {
                  const outsideDays = findStaffShiftsOutsideSalonHours(
                    scheduleStaff,
                    workingHours
                  );
                  const outsideAllowed =
                    scheduleStaff.allowOutsideSalonHours === true;

                  return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[color:var(--sb-accent)]">
                        {scheduleStaff.fullName.trim() || tx("mySalons.m49e6197566")} {" " + tx("mySalons.mb83fb51aeb")}</p>
                      <Button variant="secondary"
                        type="button"
                        onClick={() =>
                          handleCopyMondayToOpenDays(scheduleStaff.id)
                        }
                        className="underline"
                      >
                        {tx("mySalons.m279fce5456")}</Button>
                    </div>

                    <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-3 space-y-2">
                      <label className="flex items-start gap-2 text-xs text-[color:var(--sb-ink)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={outsideAllowed}
                          onChange={(e) =>
                            handleUpdateStaff(scheduleStaff.id, {
                              allowOutsideSalonHours: e.target.checked,
                            })
                          }
                          className="mt-0.5 w-3.5 h-3.5 accent-[#D44D3F]"
                        />
                        <span>
                          <span className="font-semibold">
                            {tx("mySalons.md0a3ec1dbd")}</span>
                          <span className="block text-[11px] text-[color:var(--sb-muted)]">
                            {tx("mySalons.m844c108861")}</span>
                        </span>
                      </label>

                      {outsideDays.length > 0 && (
                        <div
                          className={`text-[11px] rounded px-2.5 py-2 border ${
                            outsideAllowed
                              ? 'bg-[var(--sb-card)] border-[color:var(--sb-border)] text-[color:var(--sb-muted)]'
                              : 'bg-[#FFF5EE] border-[color:var(--sb-border)] text-[color:var(--sb-ink)]'
                          }`}
                        >
                          {outsideAllowed ? (
                            <span>
                              {tx("mySalons.mc8353a440f")}{' '}
                              {outsideDays
                                .map(
                                  (d) =>
                                    tx("mySalons.m48f4527268", {v0:d.dayLabel,v1:d.staffHours,v2:d.salonHours})
                                )
                                .join('; ')}
                              .
                            </span>
                          ) : (
                            <span>
                              {tx("mySalons.mae1e0a965a")}{outsideDays
                                .map(
                                  (d) =>
                                    tx("mySalons.mac8a7353c9", {v0:d.dayLabel,v1:d.staffHours,v2:d.salonHours})
                                )
                                .join('; ')}
                              {tx("mySalons.m5dde64018c")}</span>
                          )}
                        </div>
                      )}
                    </div>

                    {validation?.staffErrors[scheduleStaff.id]?.schedule && (
                      <p
                        role="alert"
                        className="text-xs font-medium text-[color:var(--sb-error)]"
                      >
                        {validation.staffErrors[scheduleStaff.id].schedule}
                      </p>
                    )}

                    <div className="divide-y divide-[#392B26]/10 border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-bg)]">
                      {normalizeStaffWeeklySchedule(
                        scheduleStaff.weeklySchedule,
                        workingHours
                      ).map((day, dayIdx) => (
                        <div
                          key={day.dayKey}
                          className="p-3 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="font-bold text-[color:var(--sb-ink)] min-w-[125px]">
                              {systemText(day.dayLabel)}
                            </span>

                            <div className="flex flex-wrap items-center gap-4">
                              <label className="inline-flex items-center gap-1.5 text-[color:var(--sb-muted)] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={day.isDayOff}
                                  onChange={(e) =>
                                    handleUpdateStaffDay(
                                      scheduleStaff.id,
                                      dayIdx,
                                      { isDayOff: e.target.checked }
                                    )
                                  }
                                  className="w-3.5 h-3.5 accent-[#D44D3F]"
                                />
                                <span>{tx("mySalons.m631f9d704e")}</span>
                              </label>

                              {!day.isDayOff && (
                                <label className="inline-flex items-center gap-1.5 text-[color:var(--sb-muted)] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={day.hasBreak}
                                    onChange={(e) =>
                                      handleUpdateStaffDay(
                                        scheduleStaff.id,
                                        dayIdx,
                                        { hasBreak: e.target.checked }
                                      )
                                    }
                                    className="w-3.5 h-3.5 accent-[#392B26]"
                                  />
                                  <span>{tx("mySalons.mc6e35f6200")}</span>
                                </label>
                              )}
                            </div>
                          </div>

                          <fieldset disabled={day.isDayOff} className="sb-staff-time-range">
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[color:var(--sb-muted)]">{tx("mySalons.m8c30970a94")}</span>
                                <input
                                  type="time"
                                  aria-label={tx("mySalons.ma91852b0a2", {v0: day.dayLabel})}
                                  value={day.startTime}
                                  onChange={(e) =>
                                    handleUpdateStaffDay(
                                      scheduleStaff.id,
                                      dayIdx,
                                      { startTime: e.target.value }
                                    )
                                  }
                                  className="h-8 px-2 bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded text-xs tabular-nums"
                                />
                                <span className="text-[color:var(--sb-muted)]">–</span>
                                <input
                                  type="time"
                                  aria-label={tx("mySalons.me58ff0bdde", {v0: day.dayLabel})}
                                  value={day.endTime}
                                  onChange={(e) =>
                                    handleUpdateStaffDay(
                                      scheduleStaff.id,
                                      dayIdx,
                                      { endTime: e.target.value }
                                    )
                                  }
                                  className="h-8 px-2 bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded text-xs tabular-nums"
                                />
                              </div>

                              {day.hasBreak && (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[color:var(--sb-accent)] font-medium">
                                    {tx("mySalons.mcde6943df6")}</span>
                                  <input
                                    type="time"
                                    aria-label={tx("mySalons.m4473f7b6d5", {v0: day.dayLabel})}
                                    value={day.breakStart}
                                    onChange={(e) =>
                                      handleUpdateStaffDay(
                                        scheduleStaff.id,
                                        dayIdx,
                                        { breakStart: e.target.value }
                                      )
                                    }
                                    className="h-8 px-2 bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded text-xs tabular-nums"
                                  />
                                  <span className="text-[color:var(--sb-muted)]">–</span>
                                  <input
                                    type="time"
                                    aria-label={tx("mySalons.mc591816127", {v0: day.dayLabel})}
                                    value={day.breakEnd}
                                    onChange={(e) =>
                                      handleUpdateStaffDay(
                                        scheduleStaff.id,
                                        dayIdx,
                                        { breakEnd: e.target.value }
                                      )
                                    }
                                    className="h-8 px-2 bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded text-xs tabular-nums"
                                  />
                                </div>
                              )}
                            </div>
                          </fieldset>
                        </div>
                      ))}
                    </div>
                  </div>
                  );
                })()}
              </div>
            )}
          </div>

          {scheduleStaff && <StaffTimeOffEditor
            key={scheduleStaff.id}
            salonId={salon.id}
            member={scheduleStaff}
            bookings={bookings}
            bookingsLoading={bookingsLoading}
            bookingsError={bookingsError}
            disabled={isSaving}
            onChange={timeOff => handleUpdateStaff(scheduleStaff.id, {timeOff})}
          />}

          <section className="p-4 border border-[color:var(--sb-border)] bg-[var(--sb-card)] rounded-[18px] space-y-3 sb-panel" aria-label={tx("mySalons.mc133c94c14")}>
            <h4 className="text-sm font-bold text-[color:var(--sb-ink)]">{tx("mySalons.m30ae379f6f")}</h4>
            <label className="block text-xs text-[color:var(--sb-ink)]">{tx("mySalons.m6910f52eaa")}<select value={cancellationNoticeHours} onChange={e=>{clearStatus();setCancellationNoticeHours(Number(e.target.value));}} disabled={isSaving} className="block w-full sm:w-auto mt-2 p-2 border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-bg)] text-sm">
                {CANCELLATION_NOTICE_HOURS.map(hours=><option key={hours} value={hours}>{hours===0?tx("mySalons.m09b347f271"):tx("mySalons.mcd7cdeb6fc", {v0: hours})}</option>)}
              </select>
            </label>
            <p className="sb-copy text-xs text-[color:var(--sb-muted)]">{tx("mySalons.m8c5f50de16")}</p>
          </section>

          {/* Salon-level general weekly working hours */}
          <div className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-4 sm:p-5 space-y-3">
            <div>
              <h4 className="text-sm font-bold text-[color:var(--sb-ink)]">
                {tx("mySalons.me5a2204b2e")}</h4>
              
            </div>

            {validation?.workingHoursError && (
              <p role="alert" className="text-xs font-medium text-[color:var(--sb-error)]">
                {systemText(validation.workingHoursError)}
              </p>
            )}

            <div className="divide-y divide-[#392B26]/10 border border-[color:var(--sb-border)] rounded-[18px] bg-[var(--sb-bg)]">
              {workingHours.map((wh, index) => (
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
                          handleSalonWorkingHourChange(index, {
                            isClosed: e.target.checked,
                          })
                        }
                        className="w-3.5 h-3.5 accent-[#392B26]"
                      />
                      <span>{tx("mySalons.md3134d26e7")}</span>
                    </label>
                    <TimeRangeFields value={wh.hours} disabled={Boolean(wh.isClosed)} label={systemText(wh.dayLabel)} onChange={hours=>handleSalonWorkingHourChange(index,{hours})}/>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Save Footer */}
      <div data-button-group className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[color:var(--sb-border)]">
        <Button variant="ghost"
          type="button"
          disabled={isSaving}
          onClick={onClose}
          className="disabled:opacity-50"
        >
          {tx("mySalons.mc1cf914661")}</Button>
        <Button variant="primary" loading={isSaving}
          type="submit"
          disabled={isSaving}
          className="disabled:opacity-60"
        >
          {isSaving ? tx("mySalons.mcac6f16d6e") : tx("mySalons.m37b8d8efe4")}
        </Button>
      </div>
    </form>
  );
}

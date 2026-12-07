import {Button} from './ui/Button.jsx';
import {formatMoney} from '../i18n/core';
import {activeLocale} from '../i18n/core';
import {systemText} from "../i18n/core";
import { i18n } from '../i18n/core';
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { Reveal } from './Reveal';
import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Code2,
  Database,
  Download,
  Eye,
  FileJson,
  HardDriveDownload,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { FIREBASE_DATABASE_ID } from '../firebase';
import {
  BookingsBackupFetchError,
  fetchBookingsAndSlotLocksForBackup,
  fetchFullRawSalonsForBackupAndPreview,
} from '../services/adminService';
import {
  NON_ATOMIC_BACKUP_NOTICE_AZ,
  formatBackupByteSizeAz,
  mapBookingsBackupErrorAz,
  minutesToHHMM,
  prepareBackupAndMigrationPreview,
  prepareBookingsAndSlotLocksBackup,
  type PreparedBackupAndPreview,
  type PreparedBookingsBackup,
  type SalonMigrationPreviewItem,
} from '../utils/migrationBackup';
import { mapReadinessCheckErrorAz } from '../utils/migrationReadiness';
import { STAFF_WEEK_DAYS } from '../utils/salonScheduling';

interface MigrationBackupAndPreviewPanelProps {
  isVerifiedAdmin: boolean;
}

export function MigrationBackupAndPreviewPanel({
  isVerifiedAdmin,
}: MigrationBackupAndPreviewPanelProps) {
  useSiteLanguage();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<PreparedBackupAndPreview | null>(
    null
  );
  const [selectedSalonId, setSelectedSalonId] = useState<string | null>(null);
  const [showRawJsonComparison, setShowRawJsonComparison] = useState(false);
  const [downloadedAtLabel, setDownloadedAtLabel] = useState<string | null>(
    null
  );
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsErrorMsg, setBookingsErrorMsg] = useState<string | null>(null);
  const [bookingsPrepared, setBookingsPrepared] =
    useState<PreparedBookingsBackup | null>(null);
  const [bookingsDownloadedAtLabel, setBookingsDownloadedAtLabel] = useState<
    string | null
  >(null);

  const selectedPreview: SalonMigrationPreviewItem | null = useMemo(() => {
    if (!prepared || prepared.previews.length === 0) return null;
    if (selectedSalonId) {
      return (
        prepared.previews.find((p) => p.salonId === selectedSalonId) ??
        prepared.previews[0]
      );
    }
    return prepared.previews[0];
  }, [i18n.language, prepared, selectedSalonId]);

  if (!isVerifiedAdmin) {
    return null;
  }

  const handlePrepareBackupAndPreview = async () => {
    if (!isVerifiedAdmin || loading) return;
    setLoading(true);
    setErrorMsg(null);
    setDownloadedAtLabel(null);

    try {
      const rawDocs = await fetchFullRawSalonsForBackupAndPreview();
      const result = prepareBackupAndMigrationPreview(rawDocs, {
        databaseId: FIREBASE_DATABASE_ID,
      });
      setPrepared(result);
      setSelectedSalonId(result.previews[0]?.salonId ?? null);
    } catch (error) {
      setPrepared(null);
      setSelectedSalonId(null);
      setErrorMsg(mapReadinessCheckErrorAz(error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadJsonBackup = () => {
    if (!isVerifiedAdmin || !prepared) return;

    const blob = new Blob([prepared.jsonString], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = prepared.suggestedFileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

    setDownloadedAtLabel(
      new Date().toLocaleTimeString(activeLocale(), {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  };

  const handlePrepareBookingsBackup = async () => {
    if (!isVerifiedAdmin || bookingsLoading) return;
    setBookingsLoading(true);
    setBookingsErrorMsg(null);
    setBookingsDownloadedAtLabel(null);
    setBookingsPrepared(null);

    try {
      const rawCollections = await fetchBookingsAndSlotLocksForBackup();
      const result = prepareBookingsAndSlotLocksBackup(rawCollections, {
        databaseId: FIREBASE_DATABASE_ID,
      });
      setBookingsPrepared(result);
    } catch (error) {
      setBookingsPrepared(null);
      if (error instanceof BookingsBackupFetchError) {
        setBookingsErrorMsg(error.message);
      } else {
        setBookingsErrorMsg(mapBookingsBackupErrorAz(error).message);
      }
    } finally {
      setBookingsLoading(false);
    }
  };

  const handleDownloadBookingsJsonBackup = () => {
    if (
      !isVerifiedAdmin ||
      !bookingsPrepared ||
      !bookingsPrepared.integrity.isValid
    ) {
      return;
    }

    const blob = new Blob([bookingsPrepared.jsonString], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = bookingsPrepared.suggestedFileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

    setBookingsDownloadedAtLabel(
      new Date().toLocaleTimeString(activeLocale(), {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  };

  const preservationItems = selectedPreview
    ? [
        {
          label: tx("admin.m37df888394"),
          ok: selectedPreview.preservation.servicesPreserved,
        },
        {
          label: tx("admin.m2a4a711a38"),
          ok: selectedPreview.preservation.staffPreserved,
        },
        {
          label: tx("admin.m5381f1b5f8"),
          ok: selectedPreview.preservation.pricesPreserved,
        },
        {
          label: tx("admin.md1933b73e9"),
          ok: selectedPreview.preservation.durationsPreserved,
        },
        {
          label: tx("admin.md8e830b8f8"),
          ok: selectedPreview.preservation.schedulesPreserved,
        },
        {
          label: tx("admin.m6833d13af9"),
          ok: selectedPreview.preservation.qualificationsPreserved,
        },
        {
          label: tx("admin.m07991158a3"),
          ok: selectedPreview.preservation.outsideHoursPermissionsPreserved,
        },
      ]
    : [];

  return (
    <section
      aria-labelledby="migration-backup-heading"
      className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-5 sm:p-6 space-y-5 sb-panel"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--sb-accent)]">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {tx("admin.mf336b562ec")}</span>
          </div>
          <Reveal as="h3"
            id="migration-backup-heading"
            className="text-lg font-bold text-[color:var(--sb-ink)] sb-heading-small"
          >
            {tx("admin.mbe79c9b3c9")}</Reveal>
          <p className="sb-copy text-xs sm:text-sm text-[color:var(--sb-muted)] max-w-2xl">{tx("admin.m4394725c30")}</p>
        </div>

        <div data-button-group className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full">
          <Button variant="primary"
            type="button"
            onClick={() => void handlePrepareBackupAndPreview()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 sb-spinner-icon" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {loading
                ? tx("admin.m4478ea27e8")
                : prepared
                ? tx("admin.m23e3830c73")
                : tx("admin.m9ec30f455b")}
            </span>
          </Button>

          <Button variant="primary"
            type="button"
            onClick={handleDownloadJsonBackup}
            disabled={!prepared || loading}
            className="inline-flex items-center justify-center gap-2 disabled:opacity-45"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{tx("admin.m54252f0ffd")}</span>
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="bg-[var(--sb-black)]/10 border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-start gap-3 text-xs sm:text-sm text-[color:var(--danger)]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">
              {tx("admin.mcc69afd12a")}</p>
            <p>{systemText(errorMsg)}</p>
          </div>
        </div>
      )}

      {prepared && (
        <div className="space-y-5 pt-4 border-t border-[color:var(--sb-border)]">
          {/* Local download confirmation */}
          {downloadedAtLabel && (
            <div
              role="status"
              className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-3.5 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[color:var(--sb-ink)]"
            >
              <HardDriveDownload
                className="w-4 h-4 text-[color:var(--success)] shrink-0"
                aria-hidden="true"
              />
              <span>
                {tx("admin.mecf3075e64")}{prepared.suggestedFileName}{tx("admin.m11f4557568")}{' '}
                <span className="tabular-nums font-semibold">
                  {downloadedAtLabel}
                </span>{' '}
                {tx("admin.m1c63b61e82")}</span>
            </div>
          )}

          {/* Backup summary metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
              <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                {tx("admin.mc86d4a337f")}</p>
              <p className="text-2xl font-bold text-[color:var(--sb-ink)] tabular-nums">
                {prepared.bundle.documentCount}
              </p>
              <p className="text-[11px] text-[color:var(--sb-muted)] font-mono">
                {tx("admin.m2515d0480c") + " "}{formatBackupByteSizeAz(prepared.byteSize)}
              </p>
            </div>

            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
              <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                {tx("admin.mcd3a75b625")}</p>
              <p className="text-2xl font-bold text-[color:var(--success)] tabular-nums">
                {prepared.bundle.integritySummary.readySalonsCount}
              </p>
              <p className="text-[11px] text-[color:var(--sb-muted)]">
                {tx("admin.m5f402791a0")}</p>
            </div>

            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
              <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                {tx("admin.md93ef9651e")}</p>
              <p
                className={`text-2xl font-bold tabular-nums ${
                  prepared.bundle.integritySummary.preservationErrorsCount > 0 ||
                  prepared.bundle.integritySummary.attentionRequiredCount > 0
                    ? 'text-[color:var(--danger)]'
                    : 'text-[color:var(--sb-ink)]'
                }`}
              >
                {systemText(prepared.bundle.integritySummary.preservationErrorsCount)}
              </p>
              <p className="text-[11px] text-[color:var(--sb-muted)]">
                {tx("admin.mdcd47b6db9")}{' '}
                {prepared.bundle.integritySummary.attentionRequiredCount}
              </p>
            </div>

            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
              <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                {tx("admin.m701a6df9aa")}</p>
              <p className="text-xs font-mono font-semibold text-[color:var(--sb-ink)] break-all pt-1">
                {prepared.bundle.exportedAtIso}
              </p>
              <p className="text-[11px] text-[color:var(--sb-muted)] font-mono">
                {prepared.bundle.schemaVersion}
              </p>
            </div>
          </div>

          {prepared.previews.length === 0 ? (
            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-5 text-sm text-[color:var(--sb-muted)]">
              {tx("admin.mf1b411ec61")}</div>
          ) : (
            selectedPreview && (
              <div className="space-y-4">
                {/* Salon selector & raw JSON toggle */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-3.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label
                      htmlFor="backup-preview-salon-select"
                      className="text-xs font-semibold text-[color:var(--sb-ink)]"
                    >
                      {tx("admin.md4934b55ee")}</label>
                    <select
                      id="backup-preview-salon-select"
                      value={selectedPreview.salonId}
                      onChange={(e) => setSelectedSalonId(e.target.value)}
                      className="h-9 px-3 text-xs sm:text-sm font-semibold bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] text-[color:var(--sb-ink)]"
                    >
                      {prepared.previews.map((p) => (
                        <option key={p.salonId} value={p.salonId}>
                          {p.salonName} ({p.salonId}) —{' '}
                          {p.status === 'ready' ? tx("admin.m3ab7b8cf18") : tx("admin.mb34e6b1b60")}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button variant="secondary"
                    type="button"
                    onClick={() => setShowRawJsonComparison((v) => !v)}
                    className="inline-flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {showRawJsonComparison
                        ? tx("admin.md2c356d4f7")
                        : tx("admin.md1093b4a25")}
                    </span>
                  </Button>
                </div>

                {/* Data Preservation Verification Strip */}
                <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileJson
                        className="w-4 h-4 text-[color:var(--sb-accent)]"
                        aria-hidden="true"
                      />
                      <h4 className="text-sm font-bold text-[color:var(--sb-ink)]">
                        {tx("admin.ma612e38605")}{' '}
                        {selectedPreview.salonName}
                      </h4>
                    </div>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-sm border ${
                        selectedPreview.status === 'ready'
                          ? 'bg-[var(--sb-black)] text-[color:var(--sb-on-dark)] border-[color:var(--sb-border)]'
                          : 'bg-[var(--sb-black)]/10 text-[color:var(--danger)] border-[color:var(--sb-border)]'
                      }`}
                    >
                      {selectedPreview.status === 'ready'
                        ? tx("admin.mbfa42a2cc7")
                        : tx("admin.m2918c8932c")}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {preservationItems.map((check) => (
                      <div
                        key={check.label}
                        className={`flex items-center gap-2 px-3 py-2 rounded-sm border text-xs ${
                          check.ok
                            ? 'bg-[var(--sb-card)] border-[color:var(--sb-border)] text-[color:var(--sb-ink)]'
                            : 'bg-[var(--sb-black)]/10 border-[color:var(--sb-border)] text-[color:var(--danger)]'
                        }`}
                      >
                        {check.ok ? (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-[color:var(--success)] shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertTriangle
                            className="w-3.5 h-3.5 text-[color:var(--danger)] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="font-medium">{systemText(check.label)}</span>
                      </div>
                    ))}
                  </div>

                  {/* Validation errors if any data would be lost or altered */}
                  {(selectedPreview.preservation.issues.length > 0 ||
                    selectedPreview.transformErrors.length > 0 ||
                    selectedPreview.transformWarnings.length > 0) && (
                    <div
                      role="alert"
                      className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-3.5 space-y-2"
                    >
                      <p className="text-xs font-bold text-[color:var(--danger)]">
                        {tx("admin.m3e632c54c2")}{selectedPreview.preservation.issues.length +
                          selectedPreview.transformErrors.length +
                          selectedPreview.transformWarnings.length}
                        ):
                      </p>
                      <ul className="space-y-1.5 text-xs text-[color:var(--sb-ink)]">
                        {selectedPreview.preservation.issues.map((iss, idx) => (
                          <li
                            key={`pres-${iss.code}-${idx}`}
                            className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm px-2.5 py-1.5"
                          >
                            <code className="font-mono text-[11px] text-[color:var(--danger)] mr-2">
                              [{iss.code}]
                            </code>
                            <span className="font-mono text-[11px] text-[color:var(--sb-muted)] mr-2">
                              {iss.path}:
                            </span>
                            <span>{systemText(iss.message)}</span>
                          </li>
                        ))}
                        {selectedPreview.transformErrors.map((err, idx) => (
                          <li
                            key={`terr-${err.code}-${idx}`}
                            className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm px-2.5 py-1.5"
                          >
                            <code className="font-mono text-[11px] text-[color:var(--danger)] mr-2">
                              [{err.code}]
                            </code>
                            <span className="font-mono text-[11px] text-[color:var(--sb-muted)] mr-2">
                              {err.path}:
                            </span>
                            <span>{systemText(err.message)}</span>
                          </li>
                        ))}
                        {selectedPreview.transformWarnings.map((warn, idx) => (
                          <li
                            key={`twarn-${warn.code}-${idx}`}
                            className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm px-2.5 py-1.5"
                          >
                            <code className="font-mono text-[11px] text-[color:var(--warning)] mr-2">
                              [{warn.code}]
                            </code>
                            <span className="font-mono text-[11px] text-[color:var(--sb-muted)] mr-2">
                              {warn.path}:
                            </span>
                            <span>{systemText(warn.message)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Side-by-side Read-Only Migration Preview */}
                {showRawJsonComparison ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[color:var(--sb-border)]">
                        <h5 className="text-xs font-bold text-[color:var(--sb-ink)]">
                          {tx("admin.me9f9494c3d")}</h5>
                        <span className="text-[11px] font-mono text-[color:var(--sb-muted)]">
                          {tx("admin.mb0b38ea70a")}{selectedPreview.salonId}
                        </span>
                      </div>
                      <pre className="text-[11px] font-mono text-[color:var(--sb-ink)] bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm p-3 overflow-x-auto max-h-96">
                        {JSON.stringify(selectedPreview.existing, null, 2)}
                      </pre>
                    </div>

                    <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[color:var(--sb-border)]">
                        <h5 className="text-xs font-bold text-[color:var(--sb-ink)]">
                          {tx("admin.m4e71e00063")}</h5>
                        <span className="text-[11px] font-mono text-[color:var(--success)]">
                          {tx("admin.m2664ce22ee")}</span>
                      </div>
                      <pre className="text-[11px] font-mono text-[color:var(--sb-ink)] bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm p-3 overflow-x-auto max-h-96">
                        {JSON.stringify(selectedPreview.proposed, null, 2)}
                      </pre>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* LEFT: Existing Arrays */}
                    <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--sb-border)]">
                        <div>
                          <p className="text-[11px] font-semibold text-[color:var(--sb-accent)]">
                            {tx("admin.m8c29788cb2")}</p>
                          <h5 className="text-sm font-bold text-[color:var(--sb-ink)]">
                            {tx("admin.m9752ac25e7")}</h5>
                        </div>
                        <Database
                          className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[color:var(--sb-ink)]">
                          {tx("admin.m7deff58ce1")}{selectedPreview.existing.serviceCount})
                        </p>
                        <div className="space-y-1.5">
                          {(
                            (selectedPreview.existing.services as Array<
                              Record<string, unknown>
                            >) || []
                          ).map((srv, idx) => (
                            <div
                              key={`${String(srv?.id ?? idx)}`}
                              className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm p-2.5 text-xs flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[color:var(--sb-ink)] truncate">
                                  {String(srv?.name ?? tx("admin.m1a4f72ecd1"))}
                                </p>
                                <p className="text-[11px] font-mono text-[color:var(--sb-muted)]">
                                  {tx("admin.m3ea36adcd1") + " "}{String(srv?.id ?? '—')} ·{' '}
                                  {srv?.isActive === false
                                    ? tx("common.m477e7791d5")
                                    : tx("common.m8163454f37")}
                                </p>
                              </div>
                              <p className="font-semibold text-[color:var(--sb-ink)] tabular-nums shrink-0">
                                {String(srv?.durationMinutes ?? '—')} {" " + tx("admin.m259fd99862")}{' '}
                                {String(srv?.priceAzn ?? '—')} {" " + tx("admin.m6a780a2e12")}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-[color:var(--sb-border)]">
                        <p className="text-xs font-semibold text-[color:var(--sb-ink)]">
                          {tx("admin.m9ff7fedbd2")}{selectedPreview.existing.staffCount})
                        </p>
                        <div className="space-y-2">
                          {(
                            (selectedPreview.existing.staff as Array<
                              Record<string, unknown>
                            >) || []
                          ).map((st, idx) => {
                            const rawSched = Array.isArray(st?.weeklySchedule)
                              ? (st.weeklySchedule as Array<
                                  Record<string, unknown>
                                >)
                              : [];
                            const rawQuals = Array.isArray(
                              st?.qualifiedServiceIds
                            )
                              ? (st.qualifiedServiceIds as string[])
                              : [];
                            return (
                              <div
                                key={`${String(st?.id ?? idx)}`}
                                className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm p-2.5 text-xs space-y-1.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-[color:var(--sb-ink)]">
                                    {String(st?.fullName ?? tx("admin.mb535933d2e"))}
                                  </span>
                                  <span className="text-[11px] font-mono text-[color:var(--sb-muted)]">
                                    {tx("admin.m3ea36adcd1") + " "}{String(st?.id ?? '—')}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[color:var(--sb-muted)]">
                                  {tx("admin.m36a9da6900")}{' '}
                                  <span className="font-semibold text-[color:var(--sb-ink)]">
                                    {st?.allowOutsideSalonHours === true
                                      ? tx("admin.mc722f8977e")
                                      : st?.allowOutsideSalonHours === false
                                      ? tx("common.m2861e2d22d")
                                      : tx("admin.med60d90f11")}
                                  </span>{' '}
                                  {tx("admin.mccf38de76f")}{' '}
                                  <span className="font-mono">
                                    {rawQuals.length > 0
                                      ? rawQuals.join(', ')
                                      : tx("admin.ma5efb5619f")}
                                  </span>
                                </p>
                                <p className="text-[11px] font-mono text-[color:var(--sb-muted)]">
                                  {tx("admin.m9195ae37d9") + " "}{rawSched.length} {" " + tx("admin.m5e934779b2")}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* RIGHT: Proposed Keyed Maps */}
                    <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--sb-border)]">
                        <div>
                          <p className="text-[11px] font-semibold text-[color:var(--success)]">
                            {tx("admin.m82ee40274b")}</p>
                          <h5 className="text-sm font-bold text-[color:var(--sb-ink)]">
                            {tx("admin.m9f884ab026")}</h5>
                        </div>
                        <FileJson
                          className="w-4 h-4 text-[color:var(--success)] shrink-0"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[color:var(--sb-ink)]">
                          {tx("admin.m45ba81173b")}{Object.keys(selectedPreview.proposed.servicesById).length}
                          )
                        </p>
                        <div className="space-y-1.5">
                          {Object.entries(
                            selectedPreview.proposed.servicesById
                          ).map(([srvId, srv]) => (
                            <div
                              key={srvId}
                              className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm p-2.5 text-xs flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[color:var(--sb-ink)] truncate">
                                  <span className="sb-name">{srv.name}</span>
                                </p>
                                <p className="text-[11px] font-mono text-[color:var(--success)]">
                                  {tx("admin.md3cf874ef7")}{srvId}{tx("admin.m31d27d3664")}{' '}
                                  {srv.isActive ? tx("common.m8163454f37") : tx("common.m477e7791d5")}
                                </p>
                              </div>
                              <p className="font-semibold text-[color:var(--sb-ink)] tabular-nums shrink-0">
                                {srv.durationMinutes} {" " + tx("admin.m259fd99862") + " "}{formatMoney(srv.priceAzn)}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-[color:var(--sb-border)]">
                        <p className="text-xs font-semibold text-[color:var(--sb-ink)]">
                          {tx("admin.m9f7fb8f973")}{Object.keys(selectedPreview.proposed.staffById).length}
                          )
                        </p>
                        <div className="space-y-2">
                          {Object.entries(
                            selectedPreview.proposed.staffById
                          ).map(([staffId, st]) => (
                            <div
                              key={staffId}
                              className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm p-2.5 text-xs space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-[color:var(--sb-ink)]">
                                  {st.fullName}
                                </span>
                                <span className="text-[11px] font-mono text-[color:var(--success)]">
                                  {tx("admin.md3cf874ef7")}{staffId}{tx("admin.m4975582300")}</span>
                              </div>
                              <p className="text-[11px] text-[color:var(--sb-muted)]">
                                {tx("admin.m16ba758126")}{' '}
                                <span className="font-mono font-semibold text-[color:var(--sb-ink)]">
                                  {String(st.allowOutsideSalonHours)}
                                </span>{' '}
                                {tx("admin.m4ad0e94317")}{' '}
                                <span className="font-mono">
                                  {st.qualifiedServiceIds.length > 0
                                    ? st.qualifiedServiceIds.join(', ')
                                    : '[]'}
                                </span>
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] font-mono bg-[var(--sb-bg)] p-2 rounded-sm border border-[color:var(--sb-border)]">
                                {STAFF_WEEK_DAYS.map((dayMeta) => {
                                  const d = st.scheduleByDay[dayMeta.dayKey];
                                  return (
                                    <div
                                      key={dayMeta.dayKey}
                                      className="flex items-center justify-between gap-1 text-[color:var(--sb-ink)]"
                                    >
                                      <span className="text-[color:var(--sb-muted)]">
                                        {systemText(dayMeta.shortLabel)}:
                                      </span>
                                      <span>
                                        {d.isDayOff
                                          ? tx("admin.md3134d26e7")
                                          : `${minutesToHHMM(d.startMin)}–${minutesToHHMM(
                                              d.endMin
                                            )} (${d.startMin}..${d.endMin})`}
                                        {!d.isDayOff && d.hasBreak
                                          ? ` [F:${minutesToHHMM(
                                              d.breakStartMin
                                            )}–${minutesToHHMM(d.breakEndMin)}]`
                                          : ''}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* Bookings & SlotLocks Strictly Read-Only Backup Subsection */}
      <div className="pt-5 border-t border-[color:var(--sb-border)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--sb-accent)]">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {tx("admin.ma0c0712c9a")}</span>
            </div>
            <h4 className="text-base sm:text-lg font-bold text-[color:var(--sb-ink)]">
              {tx("admin.mbd207d1b02")}</h4>
            <p className="text-xs sm:text-sm text-[color:var(--sb-muted)] max-w-2xl">{tx("admin.m748664f859")}</p>
          </div>

          <div data-button-group className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full">
            <Button variant="primary"
              type="button"
              onClick={() => void handlePrepareBookingsBackup()}
              disabled={bookingsLoading}
              className="inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {bookingsLoading ? (
                <RefreshCw
                  className="w-4 h-4 sb-spinner-icon"
                  aria-hidden="true"
                />
              ) : (
                <CalendarClock className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {bookingsLoading
                  ? 'Oxunur...'
                  : tx("admin.ma3b8d70fb9")}
              </span>
            </Button>

            <Button variant="primary"
              type="button"
              onClick={handleDownloadBookingsJsonBackup}
              disabled={
                !bookingsPrepared ||
                !bookingsPrepared.integrity.isValid ||
                bookingsLoading
              }
              className="inline-flex items-center justify-center gap-2 disabled:opacity-45"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{tx("admin.mebd7be6389")}</span>
            </Button>
          </div>
        </div>

        <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-3.5 flex items-start gap-2.5 text-xs text-[color:var(--sb-muted)]">
          <AlertTriangle
            className="w-4 h-4 text-[color:var(--sb-accent)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p>{NON_ATOMIC_BACKUP_NOTICE_AZ}</p>
        </div>

        {bookingsErrorMsg && (
          <div
            role="alert"
            className="bg-[var(--sb-black)]/10 border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-start gap-3 text-xs sm:text-sm text-[color:var(--danger)]"
          >
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold">
                {tx("admin.m3d376c9e78")}</p>
              <p>{systemText(bookingsErrorMsg)}</p>
            </div>
          </div>
        )}

        {bookingsPrepared && (
          <div className="space-y-4">
            {bookingsDownloadedAtLabel && (
              <div
                role="status"
                className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-3.5 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[color:var(--sb-ink)]"
              >
                <HardDriveDownload
                  className="w-4 h-4 text-[color:var(--success)] shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {tx("admin.mc02c830008")}{bookingsPrepared.suggestedFileName}{tx("admin.m11f4557568")}{' '}
                  <span className="tabular-nums font-semibold">
                    {bookingsDownloadedAtLabel}
                  </span>{' '}
                  {tx("admin.md62060a984")}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
                <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                  {tx("admin.m8e724c27cd")}</p>
                <p className="text-2xl font-bold text-[color:var(--sb-ink)] tabular-nums">
                  {bookingsPrepared.bundle.collections.bookings.documentCount}
                </p>
                <p className="text-[11px] text-[color:var(--sb-muted)] tabular-nums">
                  {tx("admin.m7e4c1458cd") + " "}{bookingsPrepared.integrity.validBookingsCount}/
                  {bookingsPrepared.integrity.bookingsCheckedCount}
                </p>
              </div>

              <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
                <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                  {tx("admin.mfbeebd503c")}</p>
                <p className="text-2xl font-bold text-[color:var(--sb-ink)] tabular-nums">
                  {bookingsPrepared.bundle.collections.slotLocks.documentCount}
                </p>
                <p className="text-[11px] text-[color:var(--sb-muted)] tabular-nums">
                  {tx("admin.m7e4c1458cd") + " "}{bookingsPrepared.integrity.validSlotLocksCount}/
                  {bookingsPrepared.integrity.slotLocksCheckedCount}
                </p>
              </div>

              <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
                <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                  {tx("admin.m2282508efc")}</p>
                <p
                  className={`text-sm font-bold pt-1 ${
                    bookingsPrepared.integrity.isValid
                      ? 'text-[color:var(--success)]'
                      : 'text-[color:var(--danger)]'
                  }`}
                >
                  {bookingsPrepared.integrity.isValid
                    ? tx("admin.m9bfd2259af")
                    : tx("admin.m319a0fd387", {v0: bookingsPrepared.integrity.errors.length})}
                </p>
                <p className="text-[11px] text-[color:var(--sb-muted)] tabular-nums">
                  {tx("admin.maae5c8eb85")}{' '}
                  {bookingsPrepared.integrity.unmatchedLockReferencesCount}
                </p>
              </div>

              <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
                <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                  {tx("admin.m1e56a0830e")}</p>
                <p className="text-sm font-bold text-[color:var(--sb-ink)] font-mono pt-1">
                  {formatBackupByteSizeAz(bookingsPrepared.byteSize)}
                </p>
                <p className="text-[11px] font-mono text-[color:var(--sb-muted)] break-all">
                  {bookingsPrepared.bundle.exportedAtIso}
                </p>
              </div>
            </div>

            {(!bookingsPrepared.integrity.isValid ||
              bookingsPrepared.integrity.warnings.length > 0) && (
              <div
                role={bookingsPrepared.integrity.isValid ? 'status' : 'alert'}
                className={`rounded-[18px] p-3.5 space-y-2 border ${
                  bookingsPrepared.integrity.isValid
                    ? 'bg-[var(--sb-bg)] border-[color:var(--sb-border)]'
                    : 'bg-[var(--sb-black)]/10 border-[color:var(--sb-border)]'
                }`}
              >
                <p
                  className={`text-xs font-bold ${
                    bookingsPrepared.integrity.isValid
                      ? 'text-[color:var(--warning)]'
                      : 'text-[color:var(--danger)]'
                  }`}
                >
                  {bookingsPrepared.integrity.isValid
                    ? tx("admin.md2604974e0", {v0: bookingsPrepared.integrity.warnings.length})
                    : tx("admin.m3fd6db718c", {v0: bookingsPrepared.integrity.errors.length})}
                </p>
                <ul className="space-y-1.5 text-xs text-[color:var(--sb-ink)]">
                  {[
                    ...bookingsPrepared.integrity.errors,
                    ...bookingsPrepared.integrity.warnings,
                  ].map((iss, idx) => (
                    <li
                      key={`${iss.collection}-${iss.code}-${idx}`}
                      className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm px-2.5 py-1.5"
                    >
                      <code className="font-mono text-[11px] text-[color:var(--danger)] mr-2">
                        [{iss.code}]
                      </code>
                      <span className="font-mono text-[11px] text-[color:var(--sb-muted)] mr-2">
                        {iss.path}:
                      </span>
                      <span>{systemText(iss.message)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

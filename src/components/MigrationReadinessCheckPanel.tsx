import {Button} from './ui/Button.jsx';
import {systemText} from "../i18n/core";
import { useSiteLanguage } from "../i18n/react";
import { tx } from "../i18n/core";
import { Reveal } from './Reveal';
import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Database,
  RefreshCw,
} from 'lucide-react';
import { fetchRawSalonsForReadinessCheck } from '../services/adminService';
import {
  READINESS_ISSUE_CATEGORY_META,
  READINESS_ISSUE_CATEGORY_ORDER,
  inspectSalonsMigrationReadiness,
  mapReadinessCheckErrorAz,
  type MigrationReadinessReport,
} from '../utils/migrationReadiness';

interface MigrationReadinessCheckPanelProps {
  isVerifiedAdmin: boolean;
}

export function MigrationReadinessCheckPanel({
  isVerifiedAdmin,
}: MigrationReadinessCheckPanelProps) {
  useSiteLanguage();
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<MigrationReadinessReport | null>(null);

  if (!isVerifiedAdmin) {
    return null;
  }

  const handleStartCheck = async () => {
    if (!isVerifiedAdmin || checking) return;
    setChecking(true);
    setErrorMsg(null);

    try {
      const rawSalons = await fetchRawSalonsForReadinessCheck();
      const result = inspectSalonsMigrationReadiness(rawSalons);
      setReport(result);
    } catch (error) {
      // Never retain stale or fake results if Firestore read fails
      setReport(null);
      setErrorMsg(mapReadinessCheckErrorAz(error).message);
    } finally {
      setChecking(false);
    }
  };

  const activeCategories = report
    ? READINESS_ISSUE_CATEGORY_ORDER.filter(
        (cat) => report.affectedSalonsByCategory[cat] > 0
      )
    : [];

  return (
    <section
      aria-labelledby="migration-readiness-heading"
      className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-[18px] p-5 sm:p-6 space-y-5 sb-panel"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--sb-accent)]">
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx("admin.mc25bbee6dd")}</span>
          </div>
          <Reveal as="h3"
            id="migration-readiness-heading"
            className="text-lg font-bold text-[color:var(--sb-ink)] sb-heading-small"
          >
            {tx("admin.m467f8801c3")}</Reveal>
          <p className="sb-copy text-xs sm:text-sm text-[color:var(--sb-muted)] max-w-2xl">{tx("admin.m19c8492734")}</p>
        </div>

        <Button variant="primary"
          type="button"
          onClick={() => void handleStartCheck()}
          disabled={checking}
          className="inline-flex items-center justify-center gap-2 disabled:opacity-60 shrink-0"
        >
          {checking ? (
            <RefreshCw className="w-4 h-4 sb-spinner-icon" aria-hidden="true" />
          ) : (
            <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{checking ? tx("admin.mb497d3de94") : tx("admin.md3246c54a2")}</span>
        </Button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="bg-[var(--sb-black)]/10 border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-start gap-3 text-xs sm:text-sm text-[color:var(--danger)]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">{tx("admin.mab3f3421cb")}</p>
            <p>{systemText(errorMsg)}</p>
          </div>
        </div>
      )}

      {report && (
        <div className="space-y-5 pt-4 border-t border-[color:var(--sb-border)]">
          {/* Summary counts */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-3 ${
              report.failedInspectionCount > 0 ? 'xl:grid-cols-4' : ''
            } gap-3`}
          >
            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
              <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                {tx("admin.mdc054e960e")}</p>
              <p className="text-2xl font-bold text-[color:var(--sb-ink)] tabular-nums">
                {report.inspectedCount}
              </p>
            </div>

            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
              <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                {tx("admin.ma6d680e4d5")}</p>
              <p className="text-2xl font-bold text-[color:var(--success)] tabular-nums">
                {report.readyCount}
              </p>
            </div>

            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
              <p className="text-xs font-semibold text-[color:var(--sb-muted)]">
                {tx("admin.m0fb8ba9901")}</p>
              <p
                className={`text-2xl font-bold tabular-nums ${
                  report.manualReviewCount > 0
                    ? 'text-[color:var(--danger)]'
                    : 'text-[color:var(--sb-ink)]'
                }`}
              >
                {report.manualReviewCount}
              </p>
            </div>

            {report.failedInspectionCount > 0 && (
              <div className="bg-[var(--sb-black)]/8 border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-1">
                <p className="text-xs font-semibold text-[color:var(--danger)]">
                  {tx("admin.me5161b8d9a")}</p>
                <p className="text-2xl font-bold text-[color:var(--danger)] tabular-nums">
                  {report.failedInspectionCount}
                </p>
              </div>
            )}
          </div>

          {report.inspectedCount === 0 ? (
            <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-5 text-sm text-[color:var(--sb-muted)]">
              {tx("admin.mfc0186cc92")}</div>
          ) : report.affectedSalons.length === 0 ? (
            <div
              role="status"
              className="bg-[var(--sb-soft)] border border-[color:var(--sb-border)] rounded-[18px] p-4 flex items-center gap-3 text-xs sm:text-sm font-medium text-[color:var(--sb-ink)]"
            >
              <CheckCircle2
                className="w-4 h-4 text-[color:var(--success)] shrink-0"
                aria-hidden="true"
              />
              <span>
                {tx("admin.mb88891c814")}{report.readyCount}{tx("admin.me45df95fd6")}</span>
            </div>
          ) : (
            <div className="space-y-4">
              {activeCategories.length > 0 && (
                <div className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-[color:var(--sb-ink)]">
                    {tx("admin.m7a87ad733b")}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {activeCategories.map((cat) => (
                      <div
                        key={cat}
                        className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium text-[color:var(--sb-ink)]">
                          {systemText(READINESS_ISSUE_CATEGORY_META[cat].label)}
                        </span>
                        <span className="font-bold text-[color:var(--danger)] tabular-nums shrink-0">
                          {report.affectedSalonsByCategory[cat]} {" " + tx("admin.m1a26b7dee6")}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[color:var(--sb-ink)]">
                  {tx("admin.mb2bf747e58")}{report.affectedSalons.length})
                </h4>

                {report.affectedSalons.map((item) => (
                  <Reveal still as="article"
                    key={item.salonId}
                    className="bg-[var(--sb-bg)] border border-[color:var(--sb-border)] rounded-[18px] p-4 space-y-3 sb-panel"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--sb-border)]">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <AlertTriangle
                            className="w-4 h-4 text-[color:var(--danger)] shrink-0"
                            aria-hidden="true"
                          />
                          <h5 className="text-sm font-bold text-[color:var(--sb-ink)] truncate">
                            {item.salonName}
                          </h5>
                        </div>
                        <p className="text-xs text-[color:var(--sb-muted)] font-mono break-all">
                          {tx("admin.m3ea36adcd1") + " "}{item.salonId}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                        {item.errorCount > 0 && (
                          <span className="font-semibold px-2.5 py-0.5 rounded-sm border bg-[var(--sb-black)]/10 border-[color:var(--sb-border)] text-[color:var(--danger)] tabular-nums">
                            {systemText(item.errorCount)} {" " + tx("admin.m853449ffa1")}</span>
                        )}
                        {item.warningCount > 0 && (
                          <span className="font-semibold px-2.5 py-0.5 rounded-sm border bg-[var(--sb-soft)] border-[color:var(--sb-border)] text-[color:var(--warning)] tabular-nums">
                            {item.warningCount} {" " + tx("admin.m30935fd750")}</span>
                        )}
                      </div>
                    </div>

                    {item.inspectionFailureMessage ? (
                      <p className="text-xs text-[color:var(--danger)]">
                        {systemText(item.inspectionFailureMessage)}
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {item.issues.map((issue, idx) => (
                          <li
                            key={`${item.salonId}-${issue.code}-${issue.path}-${idx}`}
                            className="bg-[var(--sb-card)] border border-[color:var(--sb-border)] rounded-sm p-3 space-y-1"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span
                                className={`font-semibold px-2 py-0.5 rounded-sm border ${
                                  issue.severity === 'error'
                                    ? 'bg-[var(--sb-black)]/10 border-[color:var(--sb-border)] text-[color:var(--danger)]'
                                    : 'bg-[var(--sb-soft)] border-[color:var(--sb-border)] text-[color:var(--warning)]'
                                }`}
                              >
                                {systemText(issue.categoryLabel)}
                              </span>
                              <code className="font-mono text-[color:var(--sb-ink)] bg-[var(--sb-bg)] px-1.5 py-0.5 rounded-sm border border-[color:var(--sb-border)]">
                                {issue.code}
                              </code>
                              <span className="font-mono text-[color:var(--sb-muted)]">
                                {issue.path}
                              </span>
                            </div>
                            <p className="text-xs text-[color:var(--sb-ink)] leading-relaxed">
                              {issue.explanationAz}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Reveal>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

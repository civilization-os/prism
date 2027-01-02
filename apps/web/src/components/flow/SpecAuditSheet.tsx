import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  XCircle,
} from "lucide-react";
import {
  auditSpecCompleteness,
  type AuditEditorSection,
  type Feature,
} from "@prism/core";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../ui/sheet";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";

interface SpecAuditSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  feature: Feature;
  onJumpToFix: (section: AuditEditorSection) => void;
  onSyncVerifications?: () => Promise<void>;
  syncingVerifications?: boolean;
}

export function SpecAuditSheet({
  open,
  onOpenChange,
  feature,
  onJumpToFix,
  onSyncVerifications,
  syncingVerifications = false,
}: SpecAuditSheetProps) {
  const report = auditSpecCompleteness(feature.spec);
  const questions = feature.spec.openQuestions ?? [];

  const gradeVariant =
    report.grade === "ready"
      ? "success"
      : report.grade === "needs_polish"
        ? "warning"
        : "danger";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full max-w-[460px]">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4" style={{ color: "var(--accent-cobalt)" }} />
            <span>需求工程就绪度体检</span>
          </SheetTitle>
          <SheetDescription>
            自动扫描 8 个关键工程维度，确保研发与 Coding Agent 拿到即可直接开工、无关键歧义。
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Score Hero Card */}
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{ background: "var(--bg-canvas)", borderColor: "var(--border-strong)" }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-ink-muted">工程就绪总分</div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-3xl font-bold font-mono tabular-nums text-ink">
                    {report.score}
                  </span>
                  <span className="text-xs font-mono text-ink-muted">/ 100</span>
                </div>
              </div>
              <div className="text-right space-y-1">
                <Badge variant={gradeVariant}>{report.gradeLabel}</Badge>
                <div className="text-[11px] text-ink-muted font-mono">
                  {report.passedCount}/{report.totalCount} 项已达标
                </div>
              </div>
            </div>

            <div className="h-2 rounded-full overflow-hidden surface-subtle">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${report.score}%`,
                  background:
                    report.grade === "ready"
                      ? "var(--accent-emerald)"
                      : report.grade === "needs_polish"
                        ? "var(--accent-amber)"
                        : "var(--accent-crimson)",
                }}
              />
            </div>

            {onSyncVerifications && (
              <div className="pt-1 flex items-center justify-between gap-2 border-t" style={{ borderColor: "var(--border)" }}>
                <span className="text-[11px] text-ink-secondary">
                  将蓝图场景批量转为 Given/When/Then 验证点
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={syncingVerifications}
                  onClick={() => void onSyncVerifications()}
                >
                  {syncingVerifications ? "同步中…" : "同步验证点"}
                </Button>
              </div>
            )}
          </div>

          {/* 8-Dimension Audit Checklist */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-ink-muted">
              8 维工程完备度清单
            </div>
            {report.items.map((item) => {
              const Icon =
                item.status === "pass"
                  ? CheckCircle2
                  : item.status === "warning"
                    ? AlertTriangle
                    : XCircle;
              const toneColor =
                item.status === "pass"
                  ? "var(--accent-emerald)"
                  : item.status === "warning"
                    ? "var(--accent-amber)"
                    : "var(--accent-crimson)";

              return (
                <div
                  key={item.id}
                  className="rounded-xl border p-3 space-y-1.5"
                  style={{
                    background: "var(--bg-canvas)",
                    borderColor:
                      item.status === "pass"
                        ? "var(--border)"
                        : `color-mix(in srgb, ${toneColor} 35%, var(--border))`,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" style={{ color: toneColor }} />
                      <span className="font-semibold text-ink">{item.title}</span>
                    </div>
                    <span className="font-mono text-[11px] text-ink-muted shrink-0 tabular-nums">
                      {item.earned}/{item.weight}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-ink-secondary m-0 pl-6 leading-relaxed">
                    {item.detail}
                  </p>
                  {item.suggestion && (
                    <div className="pl-6 pt-1 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-ink-muted leading-snug">
                        建议：{item.suggestion}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="shrink-0 h-6 px-2 text-[11px]"
                        style={{ color: "var(--accent-cobalt)" }}
                        onClick={() => {
                          onOpenChange(false);
                          onJumpToFix(item.editorSection);
                        }}
                      >
                        去补全 <ArrowRight className="w-3 h-3" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Open Questions & Decisions Snapshot */}
          {questions.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-ink-muted flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>待拍板问题与决策记录 ({questions.length})</span>
              </div>
              <div className="space-y-2">
                {questions.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl border p-3 space-y-1"
                    style={{ background: "var(--bg-canvas)", borderColor: "var(--border)" }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={q.status === "resolved" ? "success" : "warning"}>
                        {q.status === "resolved" ? "已拍板" : "待拍板"}
                      </Badge>
                      {q.owner && (
                        <span className="text-[10.5px] font-mono text-ink-muted">
                          责任方：{q.owner}
                        </span>
                      )}
                    </div>
                    <div className="font-medium text-ink leading-snug">{q.question}</div>
                    {q.resolution && (
                      <div className="text-[11px] text-ink-secondary leading-relaxed">
                        结论：{q.resolution}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

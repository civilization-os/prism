import { useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  BookMarked,
  Check,
  Copy,
  Eye,
  Lock,
  Plus,
  Snowflake,
  Tag,
  Trash2,
} from "lucide-react";
import type {
  Entity,
  EntityType,
  Feature,
  Release,
  ReleaseGateSummary,
  UpsertEntityInput,
  UpsertReleaseInput,
} from "@prism/core";
import { PrismSelect } from "../common/PrismSelect";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";

interface EntitiesReleasesViewProps {
  entities: Entity[];
  releases: Release[];
  releaseGates: ReleaseGateSummary[];
  features: Feature[];
  onUpsertEntity: (input: UpsertEntityInput) => Promise<void>;
  onDeleteEntity: (id: string) => Promise<void>;
  onUpsertRelease: (input: UpsertReleaseInput) => Promise<void>;
  onFreezeRelease: (id: string) => Promise<void>;
}

export function EntitiesReleasesView({
  entities,
  releases,
  releaseGates,
  features,
  onUpsertEntity,
  onDeleteEntity,
  onUpsertRelease,
  onFreezeRelease,
}: EntitiesReleasesViewProps) {
  const [entType, setEntType] = useState<EntityType>("service");
  const [entName, setEntName] = useState("");
  const [entNote, setEntNote] = useState("");

  const [relVersion, setRelVersion] = useState("");
  const [relDate, setRelDate] = useState("");
  const [confirmForceFreezeId, setConfirmForceFreezeId] = useState<string | null>(null);
  const [snapshotRelease, setSnapshotRelease] = useState<Release | null>(null);
  const [copiedSnapshot, setCopiedSnapshot] = useState(false);

  const gateMap = new Map(releaseGates.map((g) => [g.release.id, g]));

  return (
    <div className="flex-1 overflow-y-auto p-6 surface-canvas">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Global Entity Dictionary */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <BookMarked className="w-4 h-4" style={{ color: "var(--accent-cobalt)" }} />
              <h2 className="text-sm font-semibold m-0 text-ink">
                全局实体字典 ({entities.length})
              </h2>
            </div>
            <p className="text-xs text-ink-secondary m-0">
              统一团队的服务名、仓库路径、环境标识与表名；编辑 Spec 节点或创建验证点时会自动联想补全。
            </p>

            <div className="grid grid-cols-12 gap-2 text-xs">
              <PrismSelect
                ariaLabel="实体类型"
                value={entType}
                onChange={(val) => setEntType(val as EntityType)}
                className="col-span-3"
                options={[
                  { value: "service", label: "service" },
                  { value: "repo", label: "repo" },
                  { value: "env", label: "env" },
                  { value: "table", label: "table" },
                ]}
              />
              <Input
                type="text"
                value={entName}
                onChange={(e) => setEntName(e.target.value)}
                aria-label="实体名称"
                placeholder="实体名，如 coupon-api"
                className="col-span-4 font-mono"
              />
              <Input
                type="text"
                value={entNote}
                onChange={(e) => setEntNote(e.target.value)}
                aria-label="实体地址或仓库路径"
                placeholder="URL / 仓库路径"
                className="col-span-3"
              />
              <Button
                type="button"
                className="col-span-2"
                onClick={async () => {
                  if (!entName.trim()) return;
                  await onUpsertEntity({
                    type: entType,
                    name: entName.trim(),
                    meta: entNote.trim() ? { note: entNote.trim() } : {},
                  });
                  setEntName("");
                  setEntNote("");
                }}
              >
                <Plus className="w-3.5 h-3.5" /> 添加
              </Button>
            </div>

            <div className="divide-y rounded-xl border" style={{ borderColor: "var(--border)" }}>
              {entities.length === 0 ? (
                <div className="p-5 text-center text-xs text-ink-muted">
                  实体字典为空（零预置脏数据）
                </div>
              ) : (
                entities.map((e) => (
                  <div
                    key={e.id}
                    className="px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded surface-subtle text-ink-secondary shrink-0">
                          {e.type}
                        </span>
                        <span className="font-mono font-semibold text-ink truncate">{e.name}</span>
                      </div>
                      {Object.keys(e.meta).length > 0 && (
                        <div
                          className="text-[11px] font-mono text-ink-muted mt-1 break-all leading-relaxed"
                          title={JSON.stringify(e.meta, null, 2)}
                        >
                          {JSON.stringify(e.meta)}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteEntity(e.id)}
                      aria-label={`删除 ${e.name}`}
                      className="p-1 text-ink-muted hover:text-[var(--accent-crimson)] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Lightweight Release Gate with Progress Bars & Frozen Snapshot Viewer */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4" style={{ color: "var(--accent-emerald)" }} />
              <h2 className="text-sm font-semibold m-0 text-ink">
                轻量版本门禁 (Release Gate)
              </h2>
            </div>
            <p className="text-xs text-ink-secondary m-0">
              实时汇总版本下全部任务进度与验证通过率作为封板门禁；封板后生成不可变的可回溯快照。
            </p>

            <div className="grid grid-cols-12 gap-2 text-xs">
              <Input
                type="text"
                value={relVersion}
                onChange={(e) => setRelVersion(e.target.value)}
                aria-label="发布版本号"
                placeholder="版本号，如 v1.4.0"
                className="col-span-5 font-mono"
              />
              <Input
                type="date"
                value={relDate}
                onChange={(e) => setRelDate(e.target.value)}
                aria-label="目标发版日期"
                className="col-span-4 font-mono"
              />
              <Button
                type="button"
                className="col-span-3 bg-[var(--accent-emerald)] hover:opacity-90"
                onClick={async () => {
                  if (!relVersion.trim()) return;
                  await onUpsertRelease({
                    version: relVersion.trim(),
                    status: "active",
                    targetDate: relDate || null,
                  });
                  setRelVersion("");
                  setRelDate("");
                }}
              >
                <Plus className="w-3.5 h-3.5" /> 新建版本
              </Button>
            </div>

            <div className="space-y-3">
              {releases.length === 0 ? (
                <div
                  className="p-5 text-center text-xs text-ink-muted rounded-xl border"
                  style={{ borderColor: "var(--border)" }}
                >
                  暂无发布版本
                </div>
              ) : (
                releases.map((rel) => {
                  const gate = gateMap.get(rel.id);
                  const relFeatures = features.filter((f) => f.releaseId === rel.id);
                  const isFrozen = rel.status === "frozen";
                  const awaitingConfirm = confirmForceFreezeId === rel.id;
                  return (
                    <div
                      key={rel.id}
                      className="rounded-xl p-3.5 border space-y-2.5 text-xs"
                      style={{ borderColor: "var(--border)", background: "var(--bg-canvas)" }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-ink">{rel.version}</span>
                          <Badge
                            variant={
                              isFrozen
                                ? "primary"
                                : gate?.gateReady
                                  ? "success"
                                  : "warning"
                            }
                          >
                            {isFrozen ? "已封板冻结" : gate?.gateReady ? "门禁绿灯 · 可封板" : "门禁未就绪"}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isFrozen && rel.frozenSnapshot && (
                            <button
                              type="button"
                              onClick={() => setSnapshotRelease(rel)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer"
                              style={{ borderColor: "var(--border-strong)" }}
                            >
                              <Eye className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                              查看冻结快照
                            </button>
                          )}
                          {!isFrozen ? (
                            awaitingConfirm ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmForceFreezeId(null);
                                    void onFreezeRelease(rel.id);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white cursor-pointer"
                                  style={{ background: "var(--accent-amber)" }}
                                >
                                  确认强制封板
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmForceFreezeId(null)}
                                  className="px-2 py-1 rounded-lg text-[11px] surface-subtle text-ink-secondary cursor-pointer"
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  if (gate && !gate.gateReady) {
                                    setConfirmForceFreezeId(rel.id);
                                  } else {
                                    void onFreezeRelease(rel.id);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border hover:bg-[var(--bg-subtle)] text-ink cursor-pointer"
                                style={{ borderColor: "var(--border-strong)" }}
                              >
                                <Snowflake className="w-3.5 h-3.5" style={{ color: "var(--accent-cobalt)" }} />
                                封板并冻结快照
                              </button>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                              <Lock className="w-3 h-3" /> 已归档
                            </span>
                          )}
                        </div>
                      </div>

                      {awaitingConfirm && (
                        <div
                          role="alert"
                          className="rounded-lg px-3 py-2 text-[11px] border"
                          style={{
                            background: "color-mix(in oklab, var(--accent-amber) 12%, transparent)",
                            borderColor: "color-mix(in oklab, var(--accent-amber) 40%, transparent)",
                            color: "var(--accent-amber)",
                          }}
                        >
                          当前版本仍有未通过的验证点或未完成任务，确定跳过门禁强制封板并冻结快照吗？
                        </div>
                      )}

                      <div className="text-ink-secondary">
                        目标发版日：{rel.targetDate ?? "未定"} · 关联功能点：{relFeatures.length} 个
                      </div>

                      {gate && (
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div>
                            <div className="flex justify-between text-[11px] text-ink-muted mb-1 tabular-nums">
                              <span>任务完成度</span>
                              <span className="font-mono font-semibold text-ink">
                                {gate.doneTasks}/{gate.totalTasks} ({gate.taskProgressPct}%)
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full surface-subtle overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${gate.taskProgressPct}%`,
                                  backgroundColor: "var(--accent-cobalt)",
                                }}
                              />
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between text-[11px] text-ink-muted mb-1 tabular-nums">
                              <span>验证点通过率</span>
                              <span className="font-mono font-semibold text-ink">
                                {gate.passedVerifications}/{gate.totalVerifications} ({gate.verificationPassRatePct}%)
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full surface-subtle overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${gate.verificationPassRatePct}%`,
                                  backgroundColor:
                                    gate.failedVerifications > 0
                                      ? "var(--accent-crimson)"
                                      : "var(--accent-emerald)",
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {gate && gate.blockers.length > 0 && (
                        <div
                          className="rounded-lg p-2 space-y-1 text-[11px]"
                          style={{
                            background: "color-mix(in srgb, var(--accent-crimson) 10%, transparent)",
                            color: "var(--accent-crimson)",
                          }}
                        >
                          {gate.blockers.map((b, i) => (
                            <div key={i} className="flex items-center gap-1.5">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>{b}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Frozen Snapshot Audit Dialog (Radix Dialog) */}
      <Dialog
        open={Boolean(snapshotRelease)}
        onOpenChange={(next) => {
          if (!next) {
            setSnapshotRelease(null);
            setCopiedSnapshot(false);
          }
        }}
      >
        <DialogContent className="w-[min(92vw,720px)] max-w-[720px]">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 pr-2">
              <DialogTitle className="flex items-center gap-2">
                <Snowflake className="w-4 h-4" style={{ color: "var(--accent-cobalt)" }} />
                <span>版本封板快照审计 · {snapshotRelease?.version}</span>
              </DialogTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const text = JSON.stringify(snapshotRelease?.frozenSnapshot ?? {}, null, 2);
                  void navigator.clipboard.writeText(text).then(() => {
                    setCopiedSnapshot(true);
                    toast.success("已复制版本冻结快照 JSON");
                    setTimeout(() => setCopiedSnapshot(false), 1800);
                  });
                }}
              >
                {copiedSnapshot ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSnapshot ? "已复制" : "复制 JSON"}
              </Button>
            </div>
            <DialogDescription>
              不可变封板快照包含该版本冻结时的需求、任务与验证通过记录。
            </DialogDescription>
          </DialogHeader>
          <div className="p-5 overflow-y-auto flex-1">
            <pre
              className="rounded-xl p-3.5 font-mono text-[11px] overflow-x-auto m-0 text-ink-secondary leading-relaxed"
              style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)" }}
            >
              {JSON.stringify(snapshotRelease?.frozenSnapshot ?? {}, null, 2)}
            </pre>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

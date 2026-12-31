import { useEffect, useRef, useState } from "react";
import { X, Zap } from "lucide-react";
import { workHoursToTimestamp } from "@prism/core";

interface AdhocInterruptModalProps {
  open: boolean;
  assignees: string[];
  baselineStartAt: number;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    assignee: string;
    estimateHours: number;
    startAt: number;
    reason: string;
  }) => Promise<void>;
}

export function AdhocInterruptModal({
  open,
  assignees,
  baselineStartAt,
  onClose,
  onSubmit,
}: AdhocInterruptModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState("P0 线上紧急 Bug 止血");
  const [assignee, setAssignee] = useState(assignees[0] ?? "Liam");
  const [startHourOffset, setStartHourOffset] = useState(8);
  const [estimateHours, setEstimateHours] = useState(4);
  const [reason, setReason] = useState("生产环境突发告警，需立即插入工时处理");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (assignees.length > 0 && !assignees.includes(assignee)) {
        setAssignee(assignees[0]);
      }
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, assignees, assignee]);

  const handleConfirm = async () => {
    if (!title.trim() || !assignee.trim()) return;
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        assignee: assignee.trim(),
        estimateHours: Math.max(1, estimateHours),
        startAt: workHoursToTimestamp(baselineStartAt, Math.max(0, startHourOffset), 8),
        reason: reason.trim(),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="prism-modal"
      style={{ maxWidth: 480 }}
      aria-labelledby="adhoc-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className="flex items-center justify-between px-5 py-3.5 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4" style={{ color: "var(--accent-amber)" }} />
          <h1 id="adhoc-modal-title" className="text-sm font-semibold m-0 text-ink">
            插入突发插单块 (Ad-hoc Interrupt)
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="p-1 rounded-lg hover:bg-[var(--bg-subtle)] text-ink-secondary cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 space-y-3.5 text-xs">
        <p className="m-0 text-ink-secondary leading-relaxed">
          突发块将直接锁定至目标负责人的时间轨，物理切分/挤压其重叠任务，并触发下游 DAG 依赖自动多米诺顺延与关键帧归档。
        </p>

        <label className="block">
          <span className="font-medium text-ink-secondary block mb-1">突发事项标题 *</span>
          <input
            type="text"
            value={title}
            autoFocus
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
            style={{ borderColor: "var(--border-strong)" }}
          />
        </label>

        <div className="grid grid-cols-3 gap-2.5">
          <label className="block">
            <span className="font-medium text-ink-secondary block mb-1">受影响负责人</span>
            <input
              type="text"
              list="prism-assignees-datalist"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
              style={{ borderColor: "var(--border-strong)" }}
            />
            <datalist id="prism-assignees-datalist">
              {assignees.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </label>

          <label className="block">
            <span className="font-medium text-ink-secondary block mb-1">插入时刻 (第几工时)</span>
            <input
              type="number"
              min={0}
              max={120}
              value={startHourOffset}
              onChange={(e) => setStartHourOffset(Number(e.target.value))}
              className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink font-mono"
              style={{ borderColor: "var(--border-strong)" }}
            />
          </label>

          <label className="block">
            <span className="font-medium text-ink-secondary block mb-1">占用工时 (h)</span>
            <input
              type="number"
              min={1}
              max={40}
              value={estimateHours}
              onChange={(e) => setEstimateHours(Number(e.target.value))}
              className="w-full px-2.5 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink font-mono"
              style={{ borderColor: "var(--border-strong)" }}
            />
          </label>
        </div>

        <label className="block">
          <span className="font-medium text-ink-secondary block mb-1">插单原因说明</span>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border bg-[var(--bg-canvas)] text-ink"
            style={{ borderColor: "var(--border-strong)" }}
          />
        </label>
      </div>

      <div
        className="flex items-center justify-end gap-2 px-5 py-3 border-t"
        style={{ borderColor: "var(--border)" }}
      >
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1.5 text-xs font-medium rounded-lg surface-subtle text-ink-secondary cursor-pointer"
        >
          取消
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleConfirm()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg text-white cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: "var(--accent-amber)" }}
        >
          <Zap className="w-3.5 h-3.5" />
          {submitting ? "计算多米诺顺延..." : "写入突发块并挤压排期"}
        </button>
      </div>
    </dialog>
  );
}

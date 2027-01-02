import { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import { workHoursToTimestamp } from "@prism/core";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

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
  const [title, setTitle] = useState("P0 线上紧急 Bug 止血");
  const [assignee, setAssignee] = useState(assignees[0] ?? "Liam");
  const [startHourOffset, setStartHourOffset] = useState(8);
  const [estimateHours, setEstimateHours] = useState(4);
  const [reason, setReason] = useState("生产环境突发告警，需立即插入工时处理");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && assignees.length > 0 && !assignees.includes(assignee)) {
      setAssignee(assignees[0]);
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
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-[min(92vw,480px)] max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="w-4 h-4" style={{ color: "var(--accent-amber)" }} />
            <span>插入临时任务</span>
          </DialogTitle>
          <DialogDescription>
            临时任务将插入指定负责人的时间轨，自动切分并顺延重叠任务，同步更新下游依赖排期。
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 space-y-3.5 text-xs">
          <label className="block">
            <span className="font-medium text-ink-secondary block mb-1">任务标题 *</span>
            <Input
              type="text"
              value={title}
              autoFocus
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block">
              <span className="font-medium text-ink-secondary block mb-1">受影响负责人</span>
              <Input
                type="text"
                list="prism-assignees-datalist"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
              />
              <datalist id="prism-assignees-datalist">
                {assignees.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </label>

            <label className="block">
              <span className="font-medium text-ink-secondary block mb-1">插入时刻 (工时)</span>
              <Input
                type="number"
                min={0}
                max={120}
                value={startHourOffset}
                onChange={(e) => setStartHourOffset(Number(e.target.value))}
                className="font-mono"
              />
            </label>

            <label className="block">
              <span className="font-medium text-ink-secondary block mb-1">占用工时 (h)</span>
              <Input
                type="number"
                min={1}
                max={40}
                value={estimateHours}
                onChange={(e) => setEstimateHours(Number(e.target.value))}
                className="font-mono"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-medium text-ink-secondary block mb-1">插入原因说明</span>
            <Input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button
            type="button"
            variant="warning"
            disabled={submitting}
            onClick={() => void handleConfirm()}
          >
            <Zap className="w-3.5 h-3.5" />
            {submitting ? "更新排期中..." : "确认插入并更新排期"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

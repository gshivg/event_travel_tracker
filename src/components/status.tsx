import { LABELS, type StayStatus, type TaskPriority, type TaskStatus, type TransferStatus } from "@/lib/types";
import { Badge, type Tone } from "./ui";

const taskTone: Record<TaskStatus, Tone> = { todo: "neutral", in_progress: "blue", blocked: "red", done: "green" };
const prioTone: Record<TaskPriority, Tone> = { low: "neutral", medium: "neutral", high: "amber", urgent: "red" };
const transferTone: Record<TransferStatus, Tone> = {
  planned: "neutral",
  dispatched: "blue",
  at_pickup: "violet",
  in_transit: "amber",
  completed: "green",
  cancelled: "red",
};
const stayTone: Record<StayStatus, Tone> = { planned: "neutral", booked: "blue", checked_in: "green", checked_out: "neutral", cancelled: "red" };

export const TaskStatusBadge = ({ s }: { s: TaskStatus }) => <Badge tone={taskTone[s]}>{LABELS.taskStatus[s]}</Badge>;
export const PriorityBadge = ({ p }: { p: TaskPriority }) =>
  p === "medium" || p === "low" ? null : <Badge tone={prioTone[p]}>{LABELS.taskPriority[p]}</Badge>;
export const TransferStatusBadge = ({ s }: { s: TransferStatus }) => <Badge tone={transferTone[s]}>{LABELS.transferStatus[s]}</Badge>;
export const StayStatusBadge = ({ s }: { s: StayStatus }) => <Badge tone={stayTone[s]}>{LABELS.stayStatus[s]}</Badge>;

export function FlightStatusBadge({ s }: { s: string | null }) {
  if (!s) return null;
  const l = s.toLowerCase();
  const tone: Tone = l.includes("cancel") ? "red" : l.includes("delay") ? "amber" : l.includes("land") ? "green" : l.includes("active") || l.includes("en-route") ? "blue" : "neutral";
  return <Badge tone={tone}>{s}</Badge>;
}

export const opts = <K extends string>(rec: Record<K, string>) =>
  (Object.entries(rec) as [K, string][]).map(([value, label]) => ({ value, label }));

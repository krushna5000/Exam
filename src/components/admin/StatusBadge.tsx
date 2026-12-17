import { Badge } from "@/components/ui/badge";

const variants: Record<string, "info" | "success" | "secondary"> = {
  scheduled: "info",
  active: "success",
  completed: "secondary",
};
const labels: Record<string, string> = { scheduled: "Scheduled", active: "Active", completed: "Completed" };

export default function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant={variants[status] ?? "secondary"}>
      {status === "active" && <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />}
      {labels[status] ?? status}
    </Badge>
  );
}

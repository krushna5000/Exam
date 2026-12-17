"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { formatIST } from "@/lib/time";
import type { DriveRow } from "@/lib/admin-data";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import StatusBadge from "./StatusBadge";
import DriveActions from "./DriveActions";

const tabs = [
  ["", "Overview"], ["/students", "Students"],
  ["/questions", "Questions"], ["/leaderboard", "Leaderboard"],
];

export default function DriveHeader({ drive }: { drive: DriveRow }) {
  const pathname = usePathname();
  const base = `/admin/drives/${drive.id}`;
  const scheduledStartLocal = formatIST(drive.scheduled_start, "yyyy-MM-dd'T'HH:mm");

  return (
    <div className="mb-6 space-y-4">
      <Link
        href="/admin/drives"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>All drives</span>
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{drive.name}</h1>
            <StatusBadge status={drive.status} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {drive.domains.map((d) => (
              <Badge key={d.id} variant="outline" className="rounded-md font-normal">
                {d.name} ({d.id})
              </Badge>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            {drive.college} · {formatIST(drive.scheduled_start, "dd MMM yyyy, hh:mm a")} IST · {drive.duration_minutes} min
          </p>
        </div>

        <DriveActions
          drive={drive}
          scheduledStartLocal={scheduledStartLocal}
          redirectAfterDelete="/admin/drives"
        />
      </div>

      <nav className="flex gap-6 overflow-x-auto border-b border-border text-sm">
        {tabs.map(([href, label]) => {
          const target = `${base}${href}`;
          const active = pathname === target;
          return (
            <Link
              key={label}
              href={target}
              className={cn(
                "-mb-px whitespace-nowrap border-b-2 pb-2.5 transition-colors",
                active
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:border-zinc-300 hover:text-foreground"
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

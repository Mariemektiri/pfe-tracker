import type { ApplicationStatus } from "@/generated/prisma/enums";
import { statusInfo } from "@/lib/application-status";

export function StatusDot({ status }: { status: ApplicationStatus }) {
  return (
    <span
      aria-hidden
      className={`block size-2.5 shrink-0 rounded-full ${statusInfo(status).dot}`}
    />
  );
}

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-sunken py-1 pr-3 pl-2 text-sm font-medium whitespace-nowrap">
      <StatusDot status={status} />
      {statusInfo(status).label}
    </span>
  );
}

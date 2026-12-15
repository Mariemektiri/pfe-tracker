import type { ApplicationStatus } from "@/generated/prisma/enums";
import { statusInfo } from "@/lib/application-status";

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const { label, dot } = statusInfo(status);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden className={`size-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

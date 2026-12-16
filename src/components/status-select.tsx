import type { ApplicationStatus } from "@/generated/prisma/enums";
import { STATUSES } from "@/lib/application-status";
import { field } from "./ui";

export function StatusSelect({
  value,
  onChange,
  label,
  className = field,
}: {
  value: ApplicationStatus;
  onChange: (status: ApplicationStatus) => void;
  label: string;
  className?: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as ApplicationStatus)}
      className={className}
    >
      {STATUSES.map((status) => (
        <option key={status.value} value={status.value}>
          {status.label}
        </option>
      ))}
    </select>
  );
}

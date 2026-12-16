import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { mutedText } from "./ui";

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong px-6 py-12 text-center">
      <Icon aria-hidden className="size-7 text-brand" strokeWidth={1.75} />
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className={`max-w-md ${mutedText}`}>{children}</p>
      {action}
    </div>
  );
}

import type { ReactNode } from "react";
import { card } from "./ui";

// Bloc d'une fiche : un titre, une action facultative, un contenu.
export function Section({
  title,
  action,
  id,
  children,
}: {
  title: string;
  action?: ReactNode;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={`flex scroll-mt-6 flex-col gap-4 p-5 sm:p-6 ${card}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

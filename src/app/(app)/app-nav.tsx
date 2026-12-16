"use client";

import {
  Building2,
  CalendarDays,
  FileText,
  LayoutDashboard,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const LINKS: {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
}[] = [
  {
    href: "/dashboard",
    label: "Tableau de bord",
    short: "Tableau",
    icon: LayoutDashboard,
  },
  {
    href: "/applications",
    label: "Candidatures",
    short: "Candidatures",
    icon: Building2,
  },
  {
    href: "/interviews",
    label: "Entretiens",
    short: "Entretiens",
    icon: CalendarDays,
  },
  { href: "/cv", label: "Mes CV", short: "Mes CV", icon: FileText },
];

type Variant = "top" | "bottom";

// En haut sur grand écran, en bas sur téléphone, à portée du pouce.
export function AppNav({ variant }: { variant: Variant }) {
  // L'adresse d'une fiche n'est connue qu'à la visite : en attendant, les liens
  // s'affichent sans indiquer la page active.
  return (
    <Suspense fallback={<NavList variant={variant} pathname="" />}>
      <ActiveNavList variant={variant} />
    </Suspense>
  );
}

function ActiveNavList({ variant }: { variant: Variant }) {
  return <NavList variant={variant} pathname={usePathname()} />;
}

function NavList({
  variant,
  pathname,
}: {
  variant: Variant;
  pathname: string;
}) {
  const isTop = variant === "top";
  return (
    <ul className={isTop ? "flex h-full gap-1" : "grid grid-cols-4"}>
      {LINKS.map(({ href, label, short, icon: Icon }) => {
        const isActive = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <li key={href} className={isTop ? "h-full" : ""}>
            <Link
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`flex items-center font-medium transition-colors ${
                isTop
                  ? "h-full gap-2 border-y-2 border-t-transparent px-3 text-sm"
                  : "flex-col gap-1 border-t-2 py-2 text-xs"
              } ${
                isActive
                  ? "border-b-brand text-brand not-md:border-t-brand"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              <Icon aria-hidden className={isTop ? "size-4" : "size-5"} />
              {isTop ? label : short}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

"use client";

import { useTransition } from "react";
import { secondaryButton } from "@/components/ui";
import { logout } from "./logout-action";

export function LogoutButton() {
  const [pending, startTransition] = useTransition();
  return (
    <button
      disabled={pending}
      className={secondaryButton}
      onClick={() =>
        startTransition(async () => {
          await logout();
          // Rechargement complet : Next.js garde les pages visitées en mémoire,
          // et un brouillon ne doit pas rester visible pour l'utilisateur suivant.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/");
        })
      }
    >
      Se déconnecter
    </button>
  );
}

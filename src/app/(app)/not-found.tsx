import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { primaryButton } from "@/components/ui";

export default function NotFound() {
  return (
    <EmptyState
      icon={SearchX}
      title="Élément introuvable"
      action={
        <Link href="/dashboard" className={primaryButton}>
          Retour au tableau de bord
        </Link>
      }
    >
      Il n&apos;existe pas ou a été supprimé.
    </EmptyState>
  );
}

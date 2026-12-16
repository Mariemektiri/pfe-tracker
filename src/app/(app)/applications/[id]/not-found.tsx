import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { primaryButton } from "@/components/ui";

export default function ApplicationNotFound() {
  return (
    <EmptyState
      icon={SearchX}
      title="Candidature introuvable"
      action={
        <Link href="/applications" className={primaryButton}>
          Voir mes candidatures
        </Link>
      }
    >
      Elle n&apos;existe pas ou a été supprimée.
    </EmptyState>
  );
}

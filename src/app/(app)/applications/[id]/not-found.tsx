import Link from "next/link";
import { mutedText, primaryButton } from "@/components/ui";

export default function ApplicationNotFound() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-2xl font-semibold">Candidature introuvable</h1>
      <p className={mutedText}>Elle n&apos;existe pas ou a été supprimée.</p>
      <Link href="/applications" className={primaryButton}>
        Voir mes candidatures
      </Link>
    </div>
  );
}

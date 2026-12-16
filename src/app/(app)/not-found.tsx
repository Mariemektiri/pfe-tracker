import Link from "next/link";
import { mutedText, primaryButton } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-2xl font-semibold">Élément introuvable</h1>
      <p className={mutedText}>Il n&apos;existe pas ou a été supprimé.</p>
      <Link href="/dashboard" className={primaryButton}>
        Retour au tableau de bord
      </Link>
    </div>
  );
}

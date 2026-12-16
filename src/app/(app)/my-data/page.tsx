import type { Metadata } from "next";
import { mutedText, primaryButton } from "@/components/ui";
import { getAccountSummary } from "@/lib/data/account";
import { requireUser } from "@/lib/session";
import { DeleteAccountForm } from "./delete-account-form";

export const metadata: Metadata = { title: "Mes données | PFE Tracker" };

export default async function MyDataPage() {
  const user = await requireUser();
  const { email, hasPassword, applications, cvVersions } =
    await getAccountSummary(user.id);

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Mes données</h1>

      <section className="flex max-w-2xl flex-col items-start gap-3">
        <h2 className="font-semibold">Exporter</h2>
        <p className={mutedText}>
          Un fichier JSON avec votre profil, vos candidatures ({applications}),
          leurs entretiens, leur historique et leurs analyses, et vos CV (
          {cvVersions}). Il contient des données personnelles : gardez-le en
          lieu sûr.
        </p>
        <a href="/api/me/export" download className={primaryButton}>
          Télécharger mes données
        </a>
      </section>

      <section className="flex max-w-2xl flex-col gap-3">
        <h2 className="font-semibold">Supprimer mon compte</h2>
        <p className={mutedText}>
          Votre compte et toutes les données ci-dessus seront effacés tout de
          suite, sans retour possible. Téléchargez-les avant si vous voulez les
          garder.
        </p>
        <DeleteAccountForm email={email} hasPassword={hasPassword} />
      </section>

      <section className="flex max-w-2xl flex-col gap-3">
        <h2 className="font-semibold">Qui reçoit vos données</h2>
        <ul className={`list-disc pl-5 ${mutedText}`}>
          <li>
            Anthropic : le CV et l&apos;offre, si vous lancez une analyse.
          </li>
          <li>
            Resend : votre adresse et le contenu des e-mails que nous vous
            envoyons.
          </li>
          <li>
            Les hébergeurs de l&apos;application et de la base de données.
          </li>
        </ul>
      </section>
    </>
  );
}

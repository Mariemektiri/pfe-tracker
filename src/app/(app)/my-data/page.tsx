import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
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
      <PageHeader
        title="Mes données"
        back={{ href: "/settings", label: "Préférences" }}
      />
      <div className="flex max-w-3xl flex-col gap-5">
        <Section title="Exporter">
          <p className={mutedText}>
            Un fichier JSON avec votre profil, vos candidatures ({applications}
            ), leurs entretiens, leur historique et leurs analyses, et vos CV (
            {cvVersions}). Les PDF envoyés s&apos;ouvrent un par un depuis « Mes
            CV ». Ce fichier contient des données personnelles : gardez-le en
            lieu sûr.
          </p>
          <a
            href="/api/me/export"
            download
            className={`self-start ${primaryButton}`}
          >
            Télécharger mes données
          </a>
        </Section>

        <Section title="Supprimer mon compte">
          <p className={mutedText}>
            Votre compte et toutes les données ci-dessus seront effacés tout de
            suite, sans retour possible. Téléchargez-les avant si vous voulez
            les garder.
          </p>
          <DeleteAccountForm email={email} hasPassword={hasPassword} />
        </Section>

        <Section title="Qui reçoit vos données">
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
        </Section>
      </div>
    </>
  );
}

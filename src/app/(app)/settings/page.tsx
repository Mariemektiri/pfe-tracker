import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { mutedText, secondaryButton } from "@/components/ui";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { requireUser } from "@/lib/session";
import { RemindersForm } from "./reminders-form";
import { TimeZoneForm } from "./time-zone-form";

export const metadata: Metadata = { title: "Préférences | PFE Tracker" };

export default async function SettingsPage() {
  const user = await requireUser();
  const timeZone = user.timeZone ?? DEFAULT_TIME_ZONE;
  // Le navigateur peut employer un ancien nom, absent de la liste du serveur.
  const timeZones = [
    ...new Set([...Intl.supportedValuesOf("timeZone"), timeZone]),
  ].sort();

  return (
    <>
      <PageHeader title="Préférences" />
      <div className="flex max-w-3xl flex-col gap-5">
        <Section title="Rappels par e-mail">
          {user.demoExpiresAt ? (
            <p className={mutedText}>
              Le rappel quotidien par e-mail n&apos;existe pas dans la
              démonstration.
            </p>
          ) : (
            <>
              <p className={`${mutedText} wrap-anywhere`}>
                Adresse e-mail : {user.email} (
                {user.emailVerified ? "confirmée" : "à confirmer"})
              </p>
              <RemindersForm enabled={user.emailReminders} />
            </>
          )}
        </Section>
        <Section title="Fuseau horaire">
          <TimeZoneForm
            // Reprend le fuseau détecté si la détection se termine sur cette page.
            key={String(Boolean(user.timeZone))}
            timeZone={timeZone}
            timeZones={timeZones}
          />
        </Section>
        <Section title="Mes données">
          <p className={mutedText}>
            Téléchargez tout ce que contient votre compte, ou supprimez-le.
          </p>
          <Link href="/my-data" className={`self-start ${secondaryButton}`}>
            Exporter ou supprimer
          </Link>
        </Section>
      </div>
    </>
  );
}

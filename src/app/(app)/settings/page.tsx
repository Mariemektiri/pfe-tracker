import type { Metadata } from "next";
import Link from "next/link";
import { mutedText } from "@/components/ui";
import { getUserSettings } from "@/lib/data/users";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { requireUser } from "@/lib/session";
import { RemindersForm } from "./reminders-form";
import { TimeZoneForm } from "./time-zone-form";

export const metadata: Metadata = { title: "Préférences | PFE Tracker" };

export default async function SettingsPage() {
  const user = await requireUser();
  const settings = await getUserSettings(user.id);
  const timeZone = settings?.timeZone ?? DEFAULT_TIME_ZONE;
  // Le navigateur peut employer un ancien nom, absent de la liste du serveur.
  const timeZones = [
    ...new Set([...Intl.supportedValuesOf("timeZone"), timeZone]),
  ].sort();

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Préférences</h1>
      {settings?.demoExpiresAt ? (
        <p className={mutedText}>
          Le rappel quotidien par e-mail n&apos;existe pas dans la démonstration.
        </p>
      ) : (
        <>
          <p className={`${mutedText} wrap-anywhere`}>
            Adresse e-mail : {settings?.email} (
            {settings?.emailVerified ? "confirmée" : "à confirmer"})
          </p>
          <RemindersForm enabled={settings?.emailReminders ?? false} />
        </>
      )}
      <TimeZoneForm
        // Reprend le fuseau détecté si la détection se termine sur cette page.
        key={String(Boolean(settings?.timeZone))}
        timeZone={timeZone}
        timeZones={timeZones}
      />
      <Link href="/my-data" className="self-start text-sm underline">
        Mes données : exporter ou supprimer mon compte
      </Link>
    </>
  );
}

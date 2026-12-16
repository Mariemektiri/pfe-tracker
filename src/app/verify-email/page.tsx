import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { signedTokenSchema } from "@/lib/schemas";
import { VerifyForm } from "./verify-form";

export const metadata: Metadata = {
  title: "Confirmation de l'adresse | PFE Tracker",
  referrer: "no-referrer", // Le lien contient un jeton.
};

export default function VerifyEmailPage({
  searchParams,
}: PageProps<"/verify-email">) {
  return (
    <AuthShell>
      <h1 className="text-2xl font-bold">Confirmation de votre adresse</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <TokenForm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

// Ouvrir le lien ne suffit pas : certains antivirus visitent les liens des
// e-mails, et confirmeraient un compte créé par quelqu'un d'autre.
async function TokenForm({
  searchParams,
}: Pick<PageProps<"/verify-email">, "searchParams">) {
  const token = signedTokenSchema.safeParse((await searchParams).token);
  return <VerifyForm token={token.data ?? ""} />;
}

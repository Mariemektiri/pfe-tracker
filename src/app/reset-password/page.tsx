import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { signedTokenSchema } from "@/lib/schemas";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = {
  title: "Nouveau mot de passe | PFE Tracker",
  referrer: "no-referrer", // Le lien contient un jeton.
};

export default function ResetPasswordPage({
  searchParams,
}: PageProps<"/reset-password">) {
  return (
    <AuthShell>
      <h1 className="text-2xl font-bold">Nouveau mot de passe</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <TokenForm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function TokenForm({
  searchParams,
}: Pick<PageProps<"/reset-password">, "searchParams">) {
  const token = signedTokenSchema.safeParse((await searchParams).token);
  return <ResetForm token={token.data ?? ""} />;
}

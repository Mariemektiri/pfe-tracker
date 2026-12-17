import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { errorText, secondaryButton, textLink } from "@/components/ui";
import { isGoogleConfigured } from "@/lib/data/account";
import { loginParamsSchema } from "@/lib/schemas";
import { getSessionUser } from "@/lib/session";
import { DemoButton } from "../demo-button";
import { AuthForm } from "./auth-form";

export const metadata: Metadata = { title: "Connexion | PFE Tracker" };

function errorMessage(code: string) {
  if (code === "DemoUnavailable") {
    return "La démonstration n'est pas disponible pour le moment. Réessayez dans une heure.";
  }
  return code === "OAuthAccountNotLinked"
    ? "Un compte avec mot de passe existe déjà pour cette adresse. Connectez-vous avec votre mot de passe."
    : "La connexion a échoué. Réessayez.";
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell>
      <Suspense fallback={<p>Chargement…</p>}>
        <LoginPanel searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function LoginPanel({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  // Ici et pas dans le proxy : lui ne sait pas si la session a été coupée, et
  // renverrait sans fin vers le tableau de bord.
  if (await getSessionUser()) redirect("/dashboard");
  const hasGoogle = await isGoogleConfigured();

  const { mode, callbackUrl, error, reset } = loginParamsSchema.parse(
    await searchParams,
  );

  return (
    <>
      <h1 className="text-2xl font-bold">
        {mode === "register" ? "Créer un compte" : "Connexion"}
      </h1>
      {error && (
        <p role="alert" className={errorText}>
          {errorMessage(error)}
        </p>
      )}
      {reset && (
        <p role="status" className="text-sm">
          Votre mot de passe est changé. Connectez-vous avec le nouveau.
        </p>
      )}
      <AuthForm key={mode} mode={mode} callbackUrl={callbackUrl} />
      {mode === "login" && (
        <Link
          href="/forgot-password"
          className={`self-start text-sm ${textLink}`}
        >
          Mot de passe oublié ?
        </Link>
      )}
      <p className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        ou
      </p>
      {hasGoogle && (
        // Navigation complète, vers l'API puis vers Google.
        <form action="/api/auth/signin/google">
          {callbackUrl && (
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
          )}
          <button className={`w-full ${secondaryButton}`}>
            Continuer avec Google
          </button>
        </form>
      )}
      <DemoButton />
      <Link
        className={`self-start text-sm ${textLink}`}
        href={{
          pathname: "/login",
          query: {
            ...(mode === "login" && { mode: "register" }),
            ...(callbackUrl && { callbackUrl }),
          },
        }}
      >
        {mode === "register"
          ? "J'ai déjà un compte"
          : "Pas encore de compte ? En créer un"}
      </Link>
    </>
  );
}

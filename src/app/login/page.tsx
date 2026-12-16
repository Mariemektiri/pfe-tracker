import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSessionUser } from "@/lib/session";
import { loginWithGoogle } from "./actions";
import { AuthForm } from "./auth-form";

export const metadata: Metadata = { title: "Connexion | PFE Tracker" };

function errorMessage(code: string) {
  return code === "OAuthAccountNotLinked"
    ? "Un compte avec mot de passe existe déjà pour cette adresse. Connectez-vous avec votre mot de passe."
    : "La connexion a échoué. Réessayez.";
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <Suspense fallback={<p>Chargement…</p>}>
        <LoginPanel searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginPanel({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  // Ici et pas dans le proxy : lui ne sait pas si la session a été coupée, et
  // renverrait sans fin vers le tableau de bord.
  if (await getSessionUser()) redirect("/dashboard");

  const params = await searchParams;
  const mode = params.mode === "register" ? "register" : "login";
  const callbackUrl =
    typeof params.callbackUrl === "string" ? params.callbackUrl : "";
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        {mode === "register" ? "Créer un compte" : "Connexion"}
      </h1>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {errorMessage(error)}
        </p>
      )}
      {params.reset === "1" && (
        <p role="status" className="text-sm">
          Votre mot de passe est changé. Connectez-vous avec le nouveau.
        </p>
      )}
      <AuthForm key={mode} mode={mode} callbackUrl={callbackUrl} />
      {mode === "login" && (
        <Link href="/forgot-password" className="text-sm underline">
          Mot de passe oublié ?
        </Link>
      )}
      <form action={loginWithGoogle}>
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <button className="w-full rounded-md border border-zinc-300 px-4 py-2 font-medium dark:border-zinc-700">
          Continuer avec Google
        </button>
      </form>
      <Link
        className="text-sm underline"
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

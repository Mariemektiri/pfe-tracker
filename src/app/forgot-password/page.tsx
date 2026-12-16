import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = {
  title: "Mot de passe oublié | PFE Tracker",
};

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">
        Mot de passe oublié
      </h1>
      <ForgotForm />
      <Link href="/login" className="text-sm underline">
        Retour à la connexion
      </Link>
    </main>
  );
}

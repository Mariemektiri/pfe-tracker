import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { textLink } from "@/components/ui";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = {
  title: "Mot de passe oublié | PFE Tracker",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <h1 className="text-2xl font-bold">Mot de passe oublié</h1>
      <ForgotForm />
      <Link href="/login" className={`self-start text-sm ${textLink}`}>
        Retour à la connexion
      </Link>
    </AuthShell>
  );
}

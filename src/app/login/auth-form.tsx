"use client";

import { useActionState } from "react";
import { errorText, field, primaryButton } from "@/components/ui";
import { login, register } from "./actions";

export function AuthForm({
  mode,
  callbackUrl,
}: {
  mode: "login" | "register";
  callbackUrl: string;
}) {
  const isRegister = mode === "register";
  const [state, formAction, pending] = useActionState(
    isRegister ? register : login,
    null,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      {isRegister && (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Nom
          <input
            name="name"
            required
            maxLength={100}
            autoComplete="name"
            className={field}
          />
        </label>
      )}
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        E-mail
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Mot de passe{isRegister && " (12 caractères minimum)"}
        <input
          name="password"
          type="password"
          required
          minLength={isRegister ? 12 : undefined}
          autoComplete={isRegister ? "new-password" : "current-password"}
          className={field}
        />
      </label>
      {state && (
        <p role="alert" className={errorText}>
          {state.error}
        </p>
      )}
      <button disabled={pending} className={primaryButton}>
        {isRegister ? "Créer mon compte" : "Se connecter"}
      </button>
    </form>
  );
}

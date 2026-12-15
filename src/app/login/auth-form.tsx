"use client";

import { useActionState } from "react";
import { login, register } from "./actions";

const inputClass =
  "rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700";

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
        <label className="flex flex-col gap-1 text-sm">
          Nom
          <input
            name="name"
            required
            maxLength={100}
            autoComplete="name"
            className={inputClass}
          />
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm">
        E-mail
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Mot de passe{isRegister && " (12 caractères minimum)"}
        <input
          name="password"
          type="password"
          required
          minLength={isRegister ? 12 : undefined}
          autoComplete={isRegister ? "new-password" : "current-password"}
          className={inputClass}
        />
      </label>
      {state && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-60"
      >
        {isRegister ? "Créer mon compte" : "Se connecter"}
      </button>
    </form>
  );
}

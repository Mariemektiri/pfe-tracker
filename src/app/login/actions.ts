"use server";

import { redirect } from "next/navigation";
import { callApi } from "@/lib/api";
import { errorText } from "@/lib/save";
import { internalPathSchema, registerSchema } from "@/lib/schemas";
import { openSession } from "@/lib/session";

export type FormState = { error: string } | null;

async function openSessionWith(
  path: "/api/auth/login" | "/api/auth/register",
  json: object,
  callbackUrl: FormDataEntryValue | null,
): Promise<FormState> {
  try {
    await openSession(await callApi(path, { method: "POST", json }));
  } catch (error) {
    return {
      error: errorText(error, {
        // Adresse mal écrite : même réponse que pour une adresse inconnue.
        INVALID_INPUT: "E-mail ou mot de passe incorrect.",
      }),
    };
  }
  const target = internalPathSchema.safeParse(callbackUrl);
  redirect(target.success ? target.data : "/dashboard");
}

export async function login(_state: FormState, formData: FormData) {
  const json = {
    email: formData.get("email"),
    password: formData.get("password"),
  };
  return openSessionWith("/api/auth/login", json, formData.get("callbackUrl"));
}

export async function register(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return openSessionWith(
    "/api/auth/register",
    parsed.data,
    formData.get("callbackUrl"),
  );
}

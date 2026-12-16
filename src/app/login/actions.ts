"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { headers } from "next/headers";
import { after } from "next/server";
import { signIn } from "@/auth";
import { Prisma } from "@/generated/prisma/client";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { consume, getClientIp } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/schemas";
import { sendVerificationEmail } from "@/lib/verify-email";

export type FormState = { error: string } | null;

// Chemin interne uniquement, pour ne pas rediriger vers un autre site.
function safeRedirect(value: FormDataEntryValue | null) {
  const path = typeof value === "string" ? value : "";
  return /^\/(?![/\\])/.test(path) ? path : "/dashboard";
}

async function signInWithPassword(formData: FormData): Promise<FormState> {
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: safeRedirect(formData.get("callbackUrl")),
    });
    return null;
  } catch (error) {
    if (
      error instanceof CredentialsSignin &&
      error.code === "too_many_attempts"
    ) {
      return {
        error:
          "Trop de tentatives. Réessayez dans 15 minutes, ou choisissez un nouveau mot de passe.",
      };
    }
    if (error instanceof AuthError && error.type === "CredentialsSignin") {
      return { error: "E-mail ou mot de passe incorrect." };
    }
    throw error; // Une connexion réussie passe ici : `redirect` lève une exception.
  }
}

export async function login(_state: FormState, formData: FormData) {
  return signInWithPassword(formData);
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

  if (!(await consume("register-ip", getClientIp(await headers())))) {
    return {
      error: "Trop d'inscriptions depuis ce réseau. Réessayez dans une heure.",
    };
  }

  const { name, email, password } = parsed.data;
  try {
    const user = await prisma.user.create({
      data: { name, email, passwordHash: await hashPassword(password) },
    });
    // Après la réponse : une panne d'envoi ne bloque pas l'inscription.
    after(() => sendVerificationEmail(user.id));
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { error: "Un compte existe déjà avec cette adresse e-mail." };
    }
    throw error;
  }
  return signInWithPassword(formData);
}

export async function loginWithGoogle(formData: FormData) {
  await signIn("google", {
    redirectTo: safeRedirect(formData.get("callbackUrl")),
  });
}

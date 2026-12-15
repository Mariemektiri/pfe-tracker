"use server";

import { hash } from "bcryptjs";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { registerSchema } from "@/lib/schemas";

const BCRYPT_COST = 12;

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

  const { name, email, password } = parsed.data;
  try {
    await prisma.user.create({
      data: { name, email, passwordHash: await hash(password, BCRYPT_COST) },
    });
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

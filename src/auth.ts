import { PrismaAdapter } from "@auth/prisma-adapter";
import { compare } from "bcryptjs";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { authConfig } from "@/auth.config";
import { createDemoUser } from "@/lib/data/demo";
import { prisma } from "@/lib/prisma";
import {
  consume,
  consumeLoginAttempt,
  forgiveLoginAttempt,
  getClientIp,
} from "@/lib/rate-limit";
import { loginSchema, timeZoneSchema } from "@/lib/schemas";

// Hash d'un mot de passe aléatoire inconnu, de même coût que les vrais.
const DUMMY_HASH =
  "$2b$12$UnXius.DRha4VyO07bwVfO6eIFj8eSWR8WxghBclKT5xfqfTSA5wa";

// `code` est transmis à la page de connexion.
class TooManyAttempts extends CredentialsSignin {
  code = "too_many_attempts";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  events: {
    // Google a déjà vérifié l'adresse : pas besoin de la confirmer ici.
    async signIn({ user, account, profile }) {
      if (account?.provider !== "google" || !profile?.email_verified) return;
      await prisma.user.updateMany({
        where: {
          id: user.id,
          email: profile.email?.toLowerCase(),
          emailVerified: null,
        },
        data: { emailVerified: new Date() },
      });
    },
  },
  providers: [
    Google({
      // L'application n'appelle aucun service Google : garder ses jetons en base
      // serait un risque inutile.
      account: () => ({}),
      profile: (profile) => ({
        id: profile.sub,
        name: profile.name,
        email: profile.email.toLowerCase(),
        image: profile.picture,
      }),
    }),
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        // Compté avant la vérification : des essais simultanés ne passent pas.
        const ip = getClientIp(request.headers);
        if (!(await consumeLoginAttempt(parsed.data.email, ip))) {
          throw new TooManyAttempts();
        }

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email },
          select: {
            id: true,
            name: true,
            email: true,
            passwordHash: true,
            sessionVersion: true,
          },
        });
        // On compare toujours : sans cela, une réponse plus rapide révélerait
        // que l'adresse n'a pas de compte.
        const valid = await compare(
          parsed.data.password,
          user?.passwordHash ?? DUMMY_HASH,
        );
        if (!user?.passwordHash || !valid) return null;

        await forgiveLoginAttempt(parsed.data.email, ip);
        const { id, name, email, sessionVersion } = user;
        return { id, name, email, sessionVersion };
      },
    }),
    // Démonstration : aucun mot de passe, un compte neuf et temporaire par visiteur.
    Credentials({
      id: "demo",
      credentials: {},
      async authorize(_credentials, request) {
        const isAllowed =
          (await consume("demo-ip", getClientIp(request.headers))) &&
          (await consume("demo-total", "all"));
        if (!isAllowed) return null;

        // Ajouté par Vercel. Absent ou invalide : le navigateur le donnera ensuite.
        const timeZone = timeZoneSchema.safeParse(
          request.headers.get("x-vercel-ip-timezone"),
        );
        return createDemoUser(timeZone.data ?? null);
      },
    }),
  ],
});

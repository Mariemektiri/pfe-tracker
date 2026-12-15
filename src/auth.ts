import { PrismaAdapter } from "@auth/prisma-adapter";
import { compare } from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/schemas";

// Hash d'un mot de passe aléatoire inconnu, de même coût que les vrais.
const DUMMY_HASH = "$2b$12$UnXius.DRha4VyO07bwVfO6eIFj8eSWR8WxghBclKT5xfqfTSA5wa";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  providers: [
    Google({
      profile: (profile) => ({
        id: profile.sub,
        name: profile.name,
        email: profile.email.toLowerCase(),
        image: profile.picture,
      }),
    }),
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email },
          select: { id: true, name: true, email: true, passwordHash: true },
        });
        // On compare toujours : sans cela, une réponse plus rapide révélerait
        // que l'adresse n'a pas de compte.
        const valid = await compare(
          parsed.data.password,
          user?.passwordHash ?? DUMMY_HASH,
        );
        if (!user?.passwordHash || !valid) return null;

        return { id: user.id, name: user.name, email: user.email };
      },
    }),
  ],
});

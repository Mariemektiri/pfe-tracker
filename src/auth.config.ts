import type { NextAuthConfig } from "next-auth";

// Configuration partagée avec src/proxy.ts. Elle n'importe ni Prisma ni bcrypt :
// le proxy s'exécute à chaque requête et n'a besoin que de lire le cookie.
export const authConfig = {
  providers: [],
  pages: { signIn: "/login", error: "/login" },
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 jours sans activité
  },
  callbacks: {
    // `user` n'est présent qu'au moment de la connexion.
    jwt({ token, user }) {
      if (user) token.version = user.sessionVersion;
      return token;
    },
    // `sub` contient l'id de l'utilisateur en base, placé par Auth.js à la connexion.
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.user.sessionVersion = Number(token.version ?? 0);
      return session;
    },
  },
} satisfies NextAuthConfig;

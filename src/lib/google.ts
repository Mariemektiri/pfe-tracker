import "server-only";

// Sans ces deux valeurs, le bouton Google mènerait à une erreur : il est masqué.
export const isGoogleConfigured = () =>
  Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

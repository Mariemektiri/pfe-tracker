import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Jetons des liens envoyés par e-mail : id, expiration et signature. La signature
// couvre aussi `state`, qui n'est pas dans le lien : dès que cet état change en
// base, le lien ne vaut plus rien. Aucune table de jetons n'est utile.
type Purpose = "verify-email" | "reset-password";

function sign(purpose: Purpose, id: string, expiresAt: number, state: unknown) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET est absente.");
  return createHmac("sha256", secret)
    .update(JSON.stringify([purpose, id, expiresAt, state]))
    .digest("base64url");
}

export function createToken(
  purpose: Purpose,
  id: string,
  validityMs: number,
  state: unknown,
) {
  const expiresAt = Date.now() + validityMs;
  return `${id}.${expiresAt}.${sign(purpose, id, expiresAt, state)}`;
}

// L'id n'est pas encore vérifié : il sert à lire l'état, puis `isTokenValid` tranche.
export const getTokenId = (token: string) => token.split(".")[0];

export function isTokenValid(purpose: Purpose, token: string, state: unknown) {
  const [id, expiry, signature = ""] = token.split(".");
  const expiresAt = Number(expiry);
  if (!(expiresAt > Date.now())) return false;
  const expected = Buffer.from(sign(purpose, id, expiresAt, state));
  const received = Buffer.from(signature);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}

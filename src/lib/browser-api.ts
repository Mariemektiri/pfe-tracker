// Client de l'API pour le navigateur. Il appelle la même adresse que les pages :
// src/app/api transmet à Spring Boot, et src/proxy.ts renouvelle le jeton avant.
export async function browserApi<T>(path: `/api/${string}`): Promise<T> {
  const response = await fetch(path, {
    credentials: "include", // Envoie les cookies de session.
    cache: "no-store",
  });
  if (response.status === 401) {
    const { pathname, search } = window.location;
    // Rechargement complet : efface les pages privées gardées en mémoire.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(
      `/login?callbackUrl=${encodeURIComponent(pathname + search)}`,
    );
    return new Promise(() => {}); // La page est en train de changer.
  }
  if (!response.ok) throw new Error(`${path} : ${response.status}`);
  return response.json();
}

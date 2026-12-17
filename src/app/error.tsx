"use client";

import AppError from "./(app)/error";

// Les pages publiques n'ont pas d'en-tête : seule la marge change.
export default function PublicError(props: Parameters<typeof AppError>[0]) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16">
      <AppError {...props} />
    </main>
  );
}

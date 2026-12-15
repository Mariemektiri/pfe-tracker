"use client";

import { useEffect } from "react";
import { mutedText, primaryButton } from "@/components/ui";

export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <h1 className="text-2xl font-semibold">
        Impossible d&apos;afficher cette page
      </h1>
      <p className={mutedText}>
        Vos données n&apos;ont pas été modifiées. Réessayez dans un instant.
      </p>
      <button onClick={retry} className={primaryButton}>
        Réessayer
      </button>
    </div>
  );
}

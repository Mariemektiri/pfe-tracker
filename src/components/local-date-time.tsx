"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

// Seul le navigateur connaît le fuseau de l'utilisateur : le serveur affiche
// le jour en UTC, puis le navigateur le remplace par le jour et l'heure locale.
export function LocalDateTime({ date }: { date: Date }) {
  const isBrowser = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const text = isBrowser
    ? date.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })
    : date.toLocaleDateString("fr-FR", { dateStyle: "medium", timeZone: "UTC" });
  return <time dateTime={date.toISOString()}>{text}</time>;
}

"use client";

import { useEffect } from "react";
import { detectTimeZoneAction } from "./actions";

// Seul le navigateur connaît le fuseau de l'utilisateur.
export function DetectTimeZone() {
  useEffect(() => {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    // En cas d'échec, la détection recommence à la prochaine page.
    detectTimeZoneAction(timeZone).catch(() => {});
  }, []);
  return null;
}

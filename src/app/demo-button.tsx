"use client";

import { useFormStatus } from "react-dom";
import { secondaryButton } from "@/components/ui";
import { startDemo } from "./demo-action";

export function DemoButton() {
  return (
    <form action={startDemo}>
      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className={`w-full ${secondaryButton}`}>
      {pending ? "Préparation…" : "Essayer la démo sans compte"}
    </button>
  );
}

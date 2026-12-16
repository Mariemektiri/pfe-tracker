import { ShieldAlert } from "lucide-react";

export function NoInventionNotice() {
  return (
    <p className="flex max-w-3xl gap-3 rounded-xl bg-brand-soft p-4 text-sm">
      <ShieldAlert aria-hidden className="size-5 shrink-0 text-brand" />
      <span>
        <strong>L&apos;IA ne doit jamais inventer d&apos;expérience.</strong>{" "}
        Elle a pour consigne de s&apos;appuyer seulement sur votre CV, mais elle
        peut se tromper. Relisez tout, et ne gardez que ce qui est vrai et que
        vous pouvez défendre en entretien.
      </span>
    </p>
  );
}

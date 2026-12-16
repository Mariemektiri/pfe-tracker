// Classes partagées par les boutons, liens et champs.
const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-60";

export const primaryButton = `${button} bg-brand text-on-brand not-disabled:hover:bg-brand/90`;

export const secondaryButton = `${button} border border-line bg-surface text-ink not-disabled:hover:border-line-strong not-disabled:hover:bg-sunken`;

export const dangerButton = `${button} border border-line bg-surface text-danger not-disabled:hover:border-danger not-disabled:hover:bg-danger-soft`;

export const iconButton =
  "inline-flex size-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-sunken hover:text-ink disabled:opacity-60";

export const textLink =
  "font-medium text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand";

export const field =
  "min-h-10 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted aria-invalid:border-danger";

export const card = "rounded-xl border border-line bg-surface";

export const errorText = "text-sm text-danger";

export const mutedText = "text-sm text-muted";

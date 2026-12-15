// Classes partagées par les boutons, liens et champs.
const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

export const primaryButton = `inline-flex items-center justify-center rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-60 ${focus}`;

export const secondaryButton = `inline-flex items-center justify-center rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800 ${focus}`;

export const field = `w-full rounded-md border border-zinc-300 bg-background px-3 py-2 text-sm aria-invalid:border-red-600 dark:border-zinc-700 ${focus}`;

export const errorText = "text-sm text-red-700 dark:text-red-400";

export const mutedText = "text-sm text-zinc-600 dark:text-zinc-400";

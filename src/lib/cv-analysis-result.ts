import { z } from "zod";

const suggestion = z.object({
  current: z.string().nullable(),
  proposal: z.string(),
  reason: z.string(),
  cvQuotes: z.array(z.string()),
});

// Format imposé à l'IA. L'API garantit la structure, pas la vérité du contenu.
export const cvAnalysisSchema = z.object({
  notice: z.string().nullable(),
  highlighted: z.array(z.object({ skill: z.string(), cvQuote: z.string() })),
  missing: z.array(
    z.object({
      skill: z.string(),
      status: z.enum(["ABSENT", "BARELY_VISIBLE"]),
      cvQuote: z.string().nullable(),
      advice: z.string(),
    }),
  ),
  title: suggestion,
  profile: suggestion,
  questions: z.array(z.object({ question: z.string(), advice: z.string() })),
});

export type CvAnalysisResult = z.output<typeof cvAnalysisSchema>;

// Ignore la mise en forme Markdown, la casse, les espaces et les variantes
// typographiques, mais aucun mot.
const normalize = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/^[ \t]*(#+|>|[-*+•])[ \t]+/gm, "") // Titres, citations, listes
    .replace(/[*_`|]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/[«»“”]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

// Mot entier : « Java » ne se trouve ni dans « JavaScript », ni « C » dans « C++ ».
function containsWords(source: string, words: string) {
  const escaped = words.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}+#])`,
    "u",
  ).test(source);
}

// L'IA doit prouver ce qu'elle dit du CV par des extraits exacts. Cette fonction
// renvoie ceux qui n'y figurent pas : l'interface les signale.
export function findUnknownQuotes(
  { highlighted, missing, title, profile }: CvAnalysisResult,
  cv: string,
) {
  const source = normalize(cv);
  const quotes = [
    ...highlighted.map((item) => item.cvQuote),
    ...missing.flatMap((item) => item.cvQuote ?? []),
    ...title.cvQuotes,
    ...profile.cvQuotes,
  ];
  return [...new Set(quotes)].filter((quote) => {
    const text = normalize(quote);
    return !text || !containsWords(source, text);
  });
}

// Ce qui est enregistré en base.
export const storedAnalysisSchema = cvAnalysisSchema.extend({
  unknownQuotes: z.array(z.string()),
});

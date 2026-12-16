import assert from "node:assert/strict";
import { test } from "vitest";
import {
  type CvAnalysisResult,
  findUnknownQuotes,
} from "../../src/lib/cv-analysis-result";

const CV = `# Élève ingénieur
## Compétences
- **JavaScript**, C++, Docker
- Notions de Python
Projet d’équipe : application web
de réservation`;

const unknown = (...cvQuotes: string[]) => {
  const suggestion = { current: null, proposal: "", reason: "", cvQuotes: [] };
  const result: CvAnalysisResult = {
    notice: null,
    highlighted: [],
    missing: [],
    title: suggestion,
    profile: { ...suggestion, cvQuotes },
    questions: [],
  };
  return findUnknownQuotes(result, CV);
};

test("un extrait exact est reconnu malgré la mise en forme", () => {
  assert.deepEqual(
    unknown(
      "élève ingénieur",
      "JavaScript, C++, Docker",
      "C++",
      "Projet d'équipe : application web de réservation",
    ),
    [],
  );
});

test("un extrait inventé, modifié ou partiel est signalé", () => {
  const invented = [
    "Kubernetes",
    "Maîtrise de Python",
    "Java",
    "C",
    "Docker … Python",
    "",
  ];
  assert.deepEqual(unknown(...invented), invented);
});

test("un extrait peut contenir un tiret ou d'autres signes", () => {
  const quotes = ["back-end", "2023-2024", "CI/CD (GitHub) $ ^ [x]"];
  assert.deepEqual(unknown(...quotes), quotes);
});

test("les extraits de toutes les rubriques sont vérifiés", () => {
  const suggestion = {
    current: null,
    proposal: "",
    reason: "",
    cvQuotes: ["faux titre"],
  };
  assert.deepEqual(
    findUnknownQuotes(
      {
        notice: null,
        highlighted: [{ skill: "A", cvQuote: "faux A" }],
        missing: [
          {
            skill: "B",
            status: "BARELY_VISIBLE",
            cvQuote: "faux B",
            advice: "",
          },
          { skill: "C", status: "ABSENT", cvQuote: null, advice: "" },
        ],
        title: suggestion,
        profile: { ...suggestion, cvQuotes: ["faux profil"] },
        questions: [],
      },
      CV,
    ),
    ["faux A", "faux B", "faux titre", "faux profil"],
  );
});

import type { CvAnalysisResult } from "./cv-analysis-result";
import { buildTextPdf } from "./demo-pdf";
import {
  addDays,
  dayIn,
  FOLLOW_UP_DELAY_DAYS,
  parseDateTimeInput,
  toDayInput,
} from "./dates";
import type {
  ApplicationStatus,
  InterviewMode,
  InterviewType,
} from "@/generated/prisma/enums";

// Tout est inventé : personnes, entreprises, offres et CV. Les adresses en
// example.com sont réservées aux exemples et ne mènent à aucune vraie entreprise.

export const DEMO_USER_NAME = "Camille Exemple";

// Enregistré à la place du nom du modèle : aucune IA n'a été appelée.
export const DEMO_MODEL = "exemple-de-demonstration";

type DemoInterview = {
  inDays: number; // Négatif : déjà passé
  time: string;
  type: InterviewType;
  mode: InterviewMode;
  location?: string;
  notes?: string;
};

type DemoApplication = {
  company: string;
  position: string;
  // Le premier élément est l'ajout de la candidature. `[ancienneté en jours, statut]`.
  history: [number, ApplicationStatus][];
  followUpInDays?: number;
  offerUrl?: string;
  offerText?: string;
  contact?: string;
  notes?: string;
  interviews?: DemoInterview[];
  analysis?: CvAnalysisResult;
  cvUrl?: string;
  sentCv?: { fileName: string; title: string }; // CV web, avec un titre adapté
};

const WEB_CV = {
  name: "CV développement web",
  content: `# Camille Exemple
Élève ingénieur en informatique, 5e année

## Profil
Je cherche un stage de fin d'études de six mois en développement web.

## Compétences
- JavaScript, TypeScript, React
- Node.js, PostgreSQL
- Git, travail en équipe

## Projets
### Application de réservation de salles
Projet de quatre mois, en équipe de quatre étudiants.
- Création des écrans avec React
- API en Node.js et base PostgreSQL

### Site d'une association étudiante
- Mise en ligne avec Docker
- Textes et pages en français et en anglais

## Langues
Français, anglais (B2)`,
};

const DATA_CV = {
  name: "CV data",
  content: `# Camille Exemple
Élève ingénieur en informatique, 5e année

## Profil
Je cherche un stage de fin d'études de six mois en analyse de données.

## Compétences
- Python, pandas, SQL
- Statistiques descriptives
- Git

## Projets
### Analyse de la fréquentation d'une bibliothèque
Projet de deux mois, en binôme.
- Nettoyage des données avec pandas
- Graphiques et rapport de dix pages

## Langues
Français, anglais (B2)`,
};

const ANALYZED_OFFER = `Stage de fin d'études : développement web (6 mois)

Vous rejoignez l'équipe qui développe notre outil de gestion des bibliothèques.

Vos missions :
- créer de nouveaux écrans avec React et TypeScript ;
- faire évoluer notre API en Node.js ;
- écrire des tests automatiques ;
- participer aux mises en ligne avec Docker.

Profil recherché : dernière année d'école d'ingénieurs, bases en PostgreSQL, anglais professionnel. La connaissance de l'accessibilité web est un plus.

Offre fictive, créée pour la démonstration.`;

// Rédigée à la main avec les mêmes règles que l'IA : chaque extrait existe dans le CV.
const ANALYSIS: CvAnalysisResult = {
  notice: null,
  highlighted: [
    { skill: "React et TypeScript", cvQuote: "JavaScript, TypeScript, React" },
    { skill: "API en Node.js", cvQuote: "API en Node.js et base PostgreSQL" },
    { skill: "Anglais", cvQuote: "Français, anglais (B2)" },
  ],
  missing: [
    {
      skill: "Docker",
      status: "BARELY_VISIBLE",
      cvQuote: "Mise en ligne avec Docker",
      advice:
        "Vous l'avez utilisé dans un projet, mais il n'est pas dans vos compétences. Ajoutez-le à cette liste.",
    },
    {
      skill: "Tests automatiques",
      status: "ABSENT",
      cvQuote: null,
      advice:
        "Votre CV n'en parle pas. Si vous en avez écrit, indiquez dans quel projet. Sinon, ne l'ajoutez pas et préparez une réponse pour l'entretien.",
    },
    {
      skill: "Accessibilité web",
      status: "ABSENT",
      cvQuote: null,
      advice: "Elle est présentée comme un plus, pas comme une obligation.",
    },
  ],
  title: {
    current: "Élève ingénieur en informatique, 5e année",
    proposal:
      "Élève ingénieur en informatique, 5e année : développement web (React, Node.js)",
    reason: "L'offre demande ces deux technologies, que vous avez utilisées.",
    cvQuotes: [
      "Création des écrans avec React",
      "API en Node.js et base PostgreSQL",
    ],
  },
  profile: {
    current:
      "Je cherche un stage de fin d'études de six mois en développement web.",
    proposal:
      "Je cherche un stage de fin d'études de six mois en développement web. En équipe de quatre étudiants, j'ai participé à une application de réservation de salles avec React, Node.js et PostgreSQL. [à compléter : votre rôle dans l'équipe]",
    reason:
      "Votre projet le plus proche de l'offre est visible dès les premières lignes.",
    cvQuotes: [
      "Projet de quatre mois, en équipe de quatre étudiants.",
      "Application de réservation de salles",
    ],
  },
  questions: [
    {
      question: "Comment avez-vous réparti le travail dans votre équipe ?",
      advice: "Expliquez votre part, sans vous attribuer celle des autres.",
    },
    {
      question: "Pourquoi avoir choisi PostgreSQL pour ce projet ?",
      advice: "Dites aussi si ce choix était imposé.",
    },
    {
      question: "Comment vérifiez-vous que votre code fonctionne ?",
      advice:
        "L'offre demande des tests automatiques, absents de votre CV. Répondez avec ce que vous faites vraiment.",
    },
    {
      question: "Comment avez-vous mis en ligne le site de l'association ?",
      advice: "Décrivez les étapes et le rôle de Docker.",
    },
    {
      question: "Que feriez-vous pour rendre un formulaire accessible ?",
      advice: "Relisez les bases : libellés, contraste, navigation au clavier.",
    },
  ],
};

const APPLICATIONS: DemoApplication[] = [
  {
    company: "Exemplia Cloud",
    position: "Stage PFE ingénieur DevOps",
    history: [[1, "TO_APPLY"]],
    offerUrl: "https://example.com/offres/devops",
    notes: "Adapter le CV avant d'envoyer : parler du projet avec Docker.",
  },
  {
    company: "Fictéo Santé",
    position: "Stage PFE analyse de données",
    history: [[2, "TO_APPLY"]],
    offerUrl: "https://example.com/offres/donnees",
  },
  {
    company: "Démotech Énergie",
    position: "Stage PFE développement back-end",
    history: [
      [5, "TO_APPLY"],
      [3, "APPLIED"],
    ],
    followUpInDays: FOLLOW_UP_DELAY_DAYS - 3,
    cvUrl: "https://example.com/overleaf/demotech",
    sentCv: {
      fileName: "CV_Demotech_Energie.pdf",
      title: "Élève ingénieur en informatique : API et bases de données",
    },
    contact: "recrutement@example.com",
  },
  {
    company: "Prototypia Mobilité",
    position: "Stage PFE application mobile",
    history: [[9, "APPLIED"]],
    followUpInDays: -2, // En retard : surlignée
    cvUrl: "https://example.com/overleaf/prototypia",
    contact: "Sacha Modèle, sacha@example.com",
  },
  {
    company: "Maquette & Fils",
    position: "Stage PFE développement front-end",
    history: [
      [20, "APPLIED"],
      [11, "FOLLOWED_UP"],
    ],
    followUpInDays: 2,
    notes: "Réponse automatique reçue après la relance.",
  },
  {
    company: "Bibliofiction",
    position: "Stage PFE développement web",
    history: [
      [16, "TO_APPLY"],
      [15, "APPLIED"],
      [4, "INTERVIEW"],
    ],
    offerUrl: "https://example.com/offres/web",
    offerText: ANALYZED_OFFER,
    contact: "Alex Fictif, alex@example.com",
    notes: "Équipe de six personnes. Début du stage possible en février.",
    interviews: [
      {
        inDays: 1,
        time: "10:00",
        type: "HR",
        mode: "REMOTE",
        location: "https://example.com/visio",
        notes:
          "Présenter le projet de réservation de salles en deux minutes.\nDemander : taille de l'équipe, encadrement, sujet exact du stage.",
      },
    ],
    analysis: ANALYSIS,
    cvUrl: "https://example.com/overleaf/bibliofiction",
    sentCv: {
      fileName: "CV_Bibliofiction.pdf",
      title: "Élève ingénieur en informatique : React et Node.js",
    },
  },
  {
    company: "Illustria Jeux",
    position: "Stage PFE outils internes",
    history: [
      [25, "APPLIED"],
      [17, "FOLLOWED_UP"],
      [12, "INTERVIEW"],
    ],
    interviews: [
      {
        inDays: -6,
        time: "11:00",
        type: "HR",
        mode: "REMOTE",
        location: "https://example.com/visio",
        notes: "Bon échange. Ils veulent voir du code la prochaine fois.",
      },
      {
        inDays: 5,
        time: "14:00",
        type: "TECHNICAL",
        mode: "ONSITE",
        location: "1 rue de l'Exemple, Ville-Fictive",
        notes: "Revoir les requêtes SQL et préparer une démonstration.",
      },
    ],
  },
  {
    company: "Spécimen Industrie",
    position: "Stage PFE suivi de production",
    history: [
      [45, "APPLIED"],
      [38, "INTERVIEW"],
      [7, "OFFER"],
    ],
    notes: "Réponse attendue avant la fin du mois.",
    interviews: [
      { inDays: -35, time: "09:30", type: "HR", mode: "REMOTE" },
      { inDays: -28, time: "15:00", type: "TECHNICAL", mode: "ONSITE" },
    ],
  },
  {
    company: "Échantillon Finance",
    position: "Stage PFE sécurité applicative",
    history: [
      [40, "APPLIED"],
      [33, "INTERVIEW"],
      [21, "REJECTED"],
    ],
    notes: "Profil plus spécialisé recherché. Retour utile pour la suite.",
    interviews: [
      { inDays: -30, time: "16:00", type: "TECHNICAL", mode: "REMOTE" },
    ],
  },
  {
    company: "Placebo Robotique",
    position: "Stage PFE logiciel embarqué",
    history: [
      [30, "APPLIED"],
      [18, "REJECTED"],
    ],
  },
];

// Les dates sont calculées à partir de maintenant : la démonstration ne vieillit pas.
export function buildDemoData(timeZone: string, now = new Date()) {
  const today = dayIn(timeZone, now);
  return {
    cvVersions: [WEB_CV, DATA_CV],
    analyzedCv: WEB_CV,
    applications: APPLICATIONS.map(
      ({
        history,
        followUpInDays,
        interviews = [],
        analysis,
        sentCv,
        ...fields
      }) => {
        const appliedDaysAgo = history.find(
          ([, status]) => status === "APPLIED",
        )?.[0];
        const [, status] = history[history.length - 1];
        const statusChanges = history.map(([daysAgo, to], index) => ({
          from: index > 0 ? history[index - 1][1] : null,
          to,
          changedAt: addDays(now, -daysAgo),
        }));
        return {
          ...fields,
          status,
          appliedAt:
            appliedDaysAgo === undefined
              ? null
              : addDays(today, -appliedDaysAgo),
          followUpAt:
            followUpInDays === undefined
              ? null
              : addDays(today, followUpInDays),
          createdAt: statusChanges[0].changedAt,
          updatedAt: statusChanges[statusChanges.length - 1].changedAt,
          statusChanges,
          interviews: interviews.map(({ inDays, time, ...interview }) => ({
            ...interview,
            date: parseDateTimeInput(
              `${toDayInput(addDays(today, inDays))}T${time}`,
              timeZone,
            ),
          })),
          analysis: analysis ?? null,
          sentCv: sentCv
            ? {
                fileName: sentCv.fileName,
                pdf: buildTextPdf(
                  WEB_CV.content.replace(
                    "Élève ingénieur en informatique, 5e année",
                    sentCv.title,
                  ),
                ),
              }
            : null,
        };
      },
    ),
  };
}

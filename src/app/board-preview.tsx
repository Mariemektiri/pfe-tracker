import { Send } from "lucide-react";
import { StatusDot } from "@/components/status-badge";
import { card } from "@/components/ui";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import { statusInfo } from "@/lib/application-status";

// Aperçu du vrai tableau, avec des entreprises inventées.
const COLUMNS: {
  status: ApplicationStatus;
  cards: { company: string; position: string; note?: string; due?: boolean }[];
}[] = [
  {
    status: "APPLIED",
    cards: [
      {
        company: "Prototypia Mobilité",
        position: "Application mobile",
        note: "À relancer",
        due: true,
      },
      {
        company: "Démotech Énergie",
        position: "Back-end",
        note: "Relance dans 4 jours",
      },
    ],
  },
  {
    status: "INTERVIEW",
    cards: [
      {
        company: "Bibliofiction",
        position: "Développement web",
        note: "Demain à 10:00",
      },
      { company: "Illustria Jeux", position: "Outils internes" },
    ],
  },
  {
    status: "OFFER",
    cards: [
      {
        company: "Spécimen Industrie",
        position: "Suivi de production",
        note: "Offre reçue",
      },
    ],
  },
];

export function BoardPreview() {
  return (
    <div
      role="img"
      aria-label="Aperçu du tableau : des candidatures classées par statut, dont une à relancer"
      className="graph-paper flex flex-col gap-3 rounded-2xl border border-line bg-brand-soft p-4 sm:p-7"
    >
      <div
        className={`flex items-center gap-3 px-4 py-3 text-sm shadow-sm ${card}`}
      >
        <Send className="size-4 text-muted" />
        <span className="marker font-semibold">
          Relancer Prototypia Mobilité
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {COLUMNS.map(({ status, cards }) => (
          <div
            key={status}
            className="flex flex-col gap-2 rounded-xl border border-line bg-canvas p-2 max-sm:last:hidden"
          >
            <p className="flex items-center gap-2 px-1 py-0.5 text-sm font-semibold">
              <StatusDot status={status} />
              {statusInfo(status).label}
            </p>
            {cards.map(({ company, position, note, due }) => (
              <div
                key={company}
                className="flex flex-col gap-0.5 rounded-lg border border-line bg-surface p-2.5 text-xs"
              >
                <p className="text-sm leading-snug font-semibold">{company}</p>
                <p>{position}</p>
                {note && (
                  <p className="text-muted">
                    <span className={due ? "marker font-medium" : ""}>
                      {note}
                    </span>
                  </p>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

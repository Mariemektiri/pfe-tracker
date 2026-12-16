import { CalendarDays, Copy } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import {
  mutedText,
  primaryButton,
  secondaryButton,
  textLink,
} from "@/components/ui";
import { BoardPreview } from "./board-preview";
import { DemoButton } from "./demo-button";

export default function Home() {
  return (
    <>
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <Link href="/login" className={secondaryButton}>
          Se connecter
        </Link>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pt-10 pb-20 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:pt-16">
          <div className="flex flex-col gap-6">
            <h1 className="text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl">
              Votre recherche de PFE, du premier envoi à l&apos;offre
            </h1>
            <p className="max-w-lg text-lg leading-relaxed text-muted">
              Des dizaines de candidatures, plusieurs versions de CV, des
              relances à ne pas oublier. PFE Tracker les réunit et vous dit quoi
              faire aujourd&apos;hui.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/login?mode=register" className={primaryButton}>
                Créer un compte
              </Link>
              <DemoButton />
            </div>
            <p className={mutedText}>
              La démo ouvre un espace privé rempli de données fictives, supprimé
              après 24 heures.
            </p>
          </div>
          <BoardPreview />
        </section>

        <section className="border-y border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-x-10 gap-y-14 px-4 py-16 sm:px-6 md:grid-cols-3">
            <Feature
              title="Relancez au bon moment"
              text="Une relance est proposée 7 jours après chaque candidature. L'e-mail est déjà rédigé : relisez-le, copiez-le, envoyez-le."
            >
              <p className="font-medium">Relance : candidature « Stage PFE »</p>
              <p className="text-muted">
                Bonjour, je me permets de revenir vers vous au sujet de ma
                candidature…
              </p>
              <p className="flex items-center gap-1.5 font-semibold text-brand">
                <Copy className="size-3.5" /> Copier le message
              </p>
            </Feature>
            <Feature
              title="Arrivez prêt en entretien"
              text="Date, lieu ou lien vidéo, questions à poser : tout est dans la fiche. Un e-mail peut vous prévenir la veille."
            >
              <p className="flex items-center gap-2 font-medium">
                <CalendarDays className="size-4 text-brand" /> Demain à 10:00, à
                distance
              </p>
              <p className="text-muted">
                Présenter mon projet en deux minutes. Demander le sujet exact du
                stage et qui encadre.
              </p>
            </Feature>
            <Feature
              title="Comparez votre CV à l'offre"
              text="L'IA repère ce que votre CV montre déjà et ce qui manque. Elle a pour consigne de ne jamais inventer d'expérience."
            >
              <Skill
                name="React et TypeScript"
                state="mis en avant"
                isVisible
              />
              <Skill name="Docker" state="peu visible" />
              <Skill name="Tests automatiques" state="absents" />
            </Feature>
          </div>
        </section>

        <section className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-bold">Vos données restent à vous</h2>
          <p className="max-w-2xl leading-relaxed text-muted">
            Un CV est personnel. Chaque compte ne voit que ses propres
            candidatures. Vous pouvez tout télécharger, ou tout supprimer, quand
            vous voulez.
          </p>
          <Link href="/login?mode=register" className={textLink}>
            Commencer ma recherche
          </Link>
        </section>
      </main>

      <footer className="border-t border-line">
        <p className={`mx-auto max-w-6xl px-4 py-6 sm:px-6 ${mutedText}`}>
          PFE Tracker, pour les étudiants ingénieurs en recherche de stage de
          fin d&apos;études.
        </p>
      </footer>
    </>
  );
}

function Feature({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="leading-relaxed text-muted">{text}</p>
      <div
        aria-hidden
        className="mt-auto flex min-h-36 flex-col justify-center gap-2 rounded-xl border border-line bg-canvas p-4 text-sm"
      >
        {children}
      </div>
    </div>
  );
}

function Skill({
  name,
  state,
  isVisible = false,
}: {
  name: string;
  state: string;
  isVisible?: boolean;
}) {
  return (
    <p className="flex justify-between gap-3">
      <span className="font-medium">{name}</span>
      <span className={isVisible ? "text-success" : "text-muted"}>{state}</span>
    </p>
  );
}

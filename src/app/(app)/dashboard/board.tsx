"use client";

import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { StatusDot } from "@/components/status-badge";
import { StatusSelect } from "@/components/status-select";
import { errorText, mutedText } from "@/components/ui";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import { STATUSES, statusInfo } from "@/lib/application-status";
import type { ApplicationSummary } from "@/lib/data/applications";
import { formatDay } from "@/lib/dates";
import { moveApplicationAction } from "../applications/actions";
import { runAction } from "../applications/run-action";

type Move = { id: string; status: ApplicationStatus };

export function Board({
  applications,
}: {
  applications: ApplicationSummary[];
}) {
  // La carte bouge tout de suite. Si l'enregistrement échoue, React revient
  // automatiquement à la liste du serveur.
  const [items, applyMove] = useOptimistic(
    applications,
    (current, { id, status }: Move) => {
      const moved = current.find((item) => item.id === id);
      if (!moved) return current;
      return [
        { ...moved, status },
        ...current.filter((item) => item !== moved),
      ];
    },
  );
  const [error, setError] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const dragged = items.find((item) => item.id === draggedId);

  const sensors = useSensors(
    // Seuils : un simple clic ouvre la fiche, un glissement du doigt fait défiler.
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 8 },
    }),
  );

  function move(id: string, status: ApplicationStatus) {
    if (items.find((item) => item.id === id)?.status === status) return;
    setError(null);
    startTransition(async () => {
      applyMove({ id, status });
      const result = await runAction(() => moveApplicationAction(id, status));
      if (!result.ok) startTransition(() => setError(result.error));
    });
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setDraggedId(null);
    if (over) move(String(active.id), over.id as ApplicationStatus);
  }

  return (
    <section
      aria-labelledby="kanban-title"
      className="flex min-w-0 flex-col gap-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="kanban-title" className="text-lg font-semibold">
          Suivi des candidatures
        </h2>
        <p className={mutedText}>
          Glissez une carte d&apos;une colonne à l&apos;autre, ou utilisez son
          menu.
        </p>
      </div>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      <DndContext
        id="kanban"
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={({ active }) => setDraggedId(String(active.id))}
        onDragCancel={() => setDraggedId(null)}
        onDragEnd={handleDragEnd}
        accessibility={{
          announcements: {
            onDragStart: () => undefined,
            onDragOver: () => undefined,
            onDragCancel: () => "Déplacement annulé.",
            onDragEnd: ({ over }) =>
              over
                ? `Carte déplacée vers ${statusInfo(over.id as ApplicationStatus).label}.`
                : "Déplacement annulé.",
          },
        }}
      >
        <div className="-mx-4 grid auto-cols-[15rem] grid-flow-col gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:auto-cols-[minmax(11.75rem,1fr)]">
          {STATUSES.map(({ value }) => (
            <Column
              key={value}
              status={value}
              items={items.filter((item) => item.status === value)}
              draggedId={draggedId}
              onMove={move}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {dragged && (
            <div className="rotate-2 cursor-grabbing rounded-lg border border-brand bg-surface p-3 shadow-lg">
              <CardContent application={dragged} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </section>
  );
}

function Column({
  status,
  items,
  draggedId,
  onMove,
}: {
  status: ApplicationStatus;
  items: ApplicationSummary[];
  draggedId: string | null;
  onMove: (id: string, status: ApplicationStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const { label } = statusInfo(status);
  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      className={`flex min-h-48 flex-col gap-2 rounded-xl p-2 transition-colors ${
        isOver
          ? "bg-brand-soft outline-2 -outline-offset-2 outline-brand"
          : "bg-sunken"
      }`}
    >
      <h3 className="flex items-center gap-2 px-1.5 py-1 text-sm font-semibold">
        <StatusDot status={status} />
        {label}
        <span className="ml-auto font-medium text-muted tabular-nums">
          {items.length}
        </span>
      </h3>
      {items.length === 0 ? (
        <p className={`px-1.5 ${mutedText}`}>Aucune candidature</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <Card
              key={item.id}
              application={item}
              isDragged={item.id === draggedId}
              onMove={onMove}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Card({
  application,
  isDragged,
  onMove,
}: {
  application: ApplicationSummary;
  isDragged: boolean;
  onMove: (id: string, status: ApplicationStatus) => void;
}) {
  const { listeners, setNodeRef } = useDraggable({ id: application.id });
  return (
    <li
      ref={setNodeRef}
      {...listeners}
      className={`flex cursor-grab flex-col gap-2.5 rounded-lg border border-line bg-surface p-3 transition-shadow select-none hover:shadow-md ${
        isDragged ? "opacity-40" : ""
      }`}
    >
      <CardContent application={application} />
      {/* Équivalent du glisser-déposer au clavier et au lecteur d'écran. */}
      <div
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
      >
        <StatusSelect
          label={`Statut de ${application.company}, ${application.position}`}
          value={application.status}
          onChange={(status) => onMove(application.id, status)}
          className="min-h-8 w-full rounded-md border border-line bg-canvas px-2 text-xs font-medium hover:border-line-strong"
        />
      </div>
    </li>
  );
}

function CardContent({ application }: { application: ApplicationSummary }) {
  const { id, company, position, appliedAt, followUpAt, followUpDue } =
    application;
  return (
    <div className="flex flex-col gap-1 text-sm">
      <Link
        href={`/applications/${id}`}
        draggable={false}
        className="font-semibold wrap-anywhere hover:underline"
      >
        {company}
      </Link>
      <p className="wrap-anywhere">{position}</p>
      {appliedAt && (
        <p className={mutedText}>Envoyée le {formatDay(appliedAt)}</p>
      )}
      {followUpAt && (
        <p className={followUpDue ? "font-medium" : mutedText}>
          <span className={followUpDue ? "marker" : ""}>
            {followUpDue ? "À relancer depuis le" : "Relance le"}{" "}
            {formatDay(followUpAt)}
          </span>
        </p>
      )}
    </div>
  );
}

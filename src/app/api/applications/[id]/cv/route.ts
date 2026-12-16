import { notFound, withUser } from "@/lib/api";
import { getSentCv } from "@/lib/data/sent-cvs";

// Affiche le PDF. L'ajout et la suppression passent par des Server Actions.
export const GET = withUser<RouteContext<"/api/applications/[id]/cv">>(
  async (_request, userId, { params }) => {
    const { id } = await params;
    const cv = await getSentCv(userId, id);
    if (!cv) return notFound();
    return new Response(cv.pdf, {
      headers: {
        "Content-Type": "application/pdf",
        // Encodé : un nom avec des accents ou des guillemets reste sans danger.
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(
          cv.fileName,
        ).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
      },
    });
  },
);

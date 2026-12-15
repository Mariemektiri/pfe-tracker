import { notFound, readBody, withUser } from "@/lib/api";
import {
  deleteCvVersion,
  getCvVersion,
  updateCvVersion,
} from "@/lib/data/cv-versions";
import { cvVersionUpdateSchema } from "@/lib/schemas";

type Context = RouteContext<"/api/cv-versions/[id]">;

export const GET = withUser<Context>(async (_request, userId, { params }) => {
  const { id } = await params;
  const cvVersion = await getCvVersion(userId, id);
  return cvVersion ? Response.json(cvVersion) : notFound();
});

export const PATCH = withUser<Context>(async (request, userId, { params }) => {
  const { id } = await params;
  const data = await readBody(request, cvVersionUpdateSchema);
  const cvVersion = await updateCvVersion(userId, id, data);
  return cvVersion ? Response.json(cvVersion) : notFound();
});

export const DELETE = withUser<Context>(
  async (_request, userId, { params }) => {
    const { id } = await params;
    const deleted = await deleteCvVersion(userId, id);
    return deleted ? new Response(null, { status: 204 }) : notFound();
  },
);

import { notFound, readBody, withUser } from "@/lib/api";
import {
  deleteApplication,
  getApplication,
  updateApplication,
} from "@/lib/data/applications";
import { applicationUpdateSchema } from "@/lib/schemas";

type Context = RouteContext<"/api/applications/[id]">;

export const GET = withUser<Context>(async (_request, userId, { params }) => {
  const { id } = await params;
  const application = await getApplication(userId, id);
  return application ? Response.json(application) : notFound();
});

export const PATCH = withUser<Context>(async (request, userId, { params }) => {
  const { id } = await params;
  const data = await readBody(request, applicationUpdateSchema);
  const application = await updateApplication(userId, id, data);
  return application ? Response.json(application) : notFound();
});

export const DELETE = withUser<Context>(
  async (_request, userId, { params }) => {
    const { id } = await params;
    const deleted = await deleteApplication(userId, id);
    return deleted ? new Response(null, { status: 204 }) : notFound();
  },
);

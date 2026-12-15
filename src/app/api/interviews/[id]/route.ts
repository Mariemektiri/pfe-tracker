import { notFound, readBody, withUser } from "@/lib/api";
import { deleteInterview, updateInterview } from "@/lib/data/interviews";
import { interviewUpdateSchema } from "@/lib/schemas";

type Context = RouteContext<"/api/interviews/[id]">;

export const PATCH = withUser<Context>(async (request, userId, { params }) => {
  const { id } = await params;
  const data = await readBody(request, interviewUpdateSchema);
  const interview = await updateInterview(userId, id, data);
  return interview ? Response.json(interview) : notFound();
});

export const DELETE = withUser<Context>(
  async (_request, userId, { params }) => {
    const { id } = await params;
    const deleted = await deleteInterview(userId, id);
    return deleted ? new Response(null, { status: 204 }) : notFound();
  },
);

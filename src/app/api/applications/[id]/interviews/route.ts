import { notFound, readBody, withUser } from "@/lib/api";
import { createInterview, listInterviews } from "@/lib/data/interviews";
import { interviewCreateSchema } from "@/lib/schemas";

type Context = RouteContext<"/api/applications/[id]/interviews">;

export const GET = withUser<Context>(async (_request, userId, { params }) => {
  const { id } = await params;
  const interviews = await listInterviews(userId, id);
  return interviews ? Response.json(interviews) : notFound();
});

export const POST = withUser<Context>(async (request, userId, { params }) => {
  const { id } = await params;
  const data = await readBody(request, interviewCreateSchema);
  const interview = await createInterview(userId, id, data);
  return interview ? Response.json(interview, { status: 201 }) : notFound();
});

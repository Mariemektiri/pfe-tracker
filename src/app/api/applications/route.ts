import { readBody, withUser } from "@/lib/api";
import { createApplication, listApplications } from "@/lib/data/applications";
import {
  applicationCreateSchema,
  applicationFiltersSchema,
} from "@/lib/schemas";

export const GET = withUser(async (request, userId) => {
  const filters = applicationFiltersSchema.parse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  return Response.json(await listApplications(userId, filters));
});

export const POST = withUser(async (request, userId) => {
  const data = await readBody(request, applicationCreateSchema);
  return Response.json(await createApplication(userId, data), { status: 201 });
});

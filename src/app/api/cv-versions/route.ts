import { readBody, withUser } from "@/lib/api";
import { createCvVersion, listCvVersions } from "@/lib/data/cv-versions";
import { cvVersionCreateSchema } from "@/lib/schemas";

export const GET = withUser(async (_request, userId) =>
  Response.json(await listCvVersions(userId)),
);

export const POST = withUser(async (request, userId) => {
  const data = await readBody(request, cvVersionCreateSchema);
  return Response.json(await createCvVersion(userId, data), { status: 201 });
});

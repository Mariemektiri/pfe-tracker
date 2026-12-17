import "server-only";
import { apiPath, getJson, getJsonOrNull } from "@/lib/api";
import type { InterviewWithApplication } from "@/lib/types";

export const listUserInterviews = () =>
  getJson<{
    upcoming: InterviewWithApplication[];
    past: InterviewWithApplication[];
  }>("/api/interviews");

export const getInterview = (id: string) =>
  getJsonOrNull<InterviewWithApplication>(apiPath`/api/interviews/${id}`);

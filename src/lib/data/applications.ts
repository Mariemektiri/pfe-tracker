import "server-only";
import { apiPath, getJson, getJsonOrNull } from "@/lib/api";
import type { ApplicationFilters } from "@/lib/schemas";
import type {
  ApplicationDetail,
  ApplicationStats,
  ApplicationStatus,
  ApplicationSummary,
} from "@/lib/types";

export const AWAITING_REPLY: ApplicationStatus[] = ["APPLIED", "FOLLOWED_UP"];

export const listApplications = (filters: ApplicationFilters = {}) =>
  getJson<ApplicationSummary[]>(
    `/api/applications?${new URLSearchParams(filters)}`,
  );

export const getApplication = (id: string) =>
  getJsonOrNull<ApplicationDetail>(apiPath`/api/applications/${id}`);

export const getApplicationStats = () =>
  getJson<ApplicationStats>("/api/me/stats");

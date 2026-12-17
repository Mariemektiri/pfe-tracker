import "server-only";
import { apiPath, getJson, getJsonOrNull } from "@/lib/api";
import type {
  AnalysisQuota,
  ApplicationCv,
  CvAnalysis,
  CvVersion,
} from "@/lib/types";

export const listCvVersions = () => getJson<CvVersion[]>("/api/cv-versions");

export const getCvVersion = (id: string) =>
  getJsonOrNull<CvVersion>(apiPath`/api/cv-versions/${id}`);

// Les candidatures qui ont un PDF ou un lien, la plus récente d'abord.
export const listSentCvs = () => getJson<ApplicationCv[]>("/api/sent-cvs");

export const getCvAnalysis = (applicationId: string, id: string) =>
  getJsonOrNull<CvAnalysis>(
    apiPath`/api/applications/${applicationId}/analyses/${id}`,
  );

export const getAnalysisQuota = () =>
  getJson<AnalysisQuota>("/api/me/analysis-quota");

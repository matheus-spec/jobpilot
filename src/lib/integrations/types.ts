import type { SeniorityLevel, WorkMode } from "@prisma/client";

export type ExternalJob = {
  externalId: string;
  title: string;
  company: string;
  location?: string | null;
  workMode?: WorkMode | null;
  seniority?: SeniorityLevel | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency?: string;
  description: string;
  technologies?: string[];
  requiredSkills?: string[];
  desiredSkills?: string[];
  benefits?: string[];
  url?: string | null;
  publishedAt?: Date | null;
};

/**
 * Contract for every job source integration. Connectors must only use official
 * APIs, public feeds or authorized integrations — never scraping behind
 * protection mechanisms.
 */
export interface JobSourceConnector {
  readonly key: string;
  readonly label: string;
  readonly kind: "api" | "feed" | "manual";
  /** Human readable description of what has to be configured for this source. */
  readonly configHint: string;
  isConfigured(config: Record<string, string>): boolean;
  fetchJobs(config: Record<string, string>): Promise<ExternalJob[]>;
}

import type { ExternalJob, JobSourceConnector } from "@/lib/integrations/types";

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|div|h\d)>/gi, "\n")
    .replace(/<li>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type GreenhouseJob = {
  id: number;
  title: string;
  absolute_url: string;
  updated_at: string;
  content: string;
  location?: { name?: string };
};

/**
 * Greenhouse Job Board API — public, documented and free to consume:
 * https://developers.greenhouse.io/job-board.html
 */
export const greenhouseConnector: JobSourceConnector = {
  key: "greenhouse",
  label: "Greenhouse Job Board",
  kind: "api",
  configHint: 'Informe o "board token" público da empresa (ex.: para boards.greenhouse.io/acme use "acme").',
  isConfigured: (config) => Boolean(config.boardToken),
  async fetchJobs(config) {
    const boardToken = config.boardToken;
    const response = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(boardToken)}/jobs?content=true`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Greenhouse respondeu ${response.status}`);
    const payload = (await response.json()) as { jobs?: GreenhouseJob[] };
    const jobs = payload.jobs ?? [];

    return jobs.map<ExternalJob>((job) => ({
      externalId: String(job.id),
      title: job.title,
      company: config.companyName || boardToken,
      location: job.location?.name ?? null,
      description: stripHtml(decodeEntities(job.content)),
      url: job.absolute_url,
      publishedAt: job.updated_at ? new Date(job.updated_at) : null,
    }));
  },
};

type RemotiveJob = {
  id: number;
  title: string;
  company_name: string;
  candidate_required_location: string;
  description: string;
  url: string;
  publication_date: string;
  salary?: string;
  tags?: string[];
};

/** Remotive public API for remote jobs: https://remotive.com/api/remote-jobs */
export const remotiveConnector: JobSourceConnector = {
  key: "remotive",
  label: "Remotive (vagas remotas)",
  kind: "api",
  configHint: 'Opcional: informe "search" (termo de busca) e "limit" (padrão 20).',
  isConfigured: () => true,
  async fetchJobs(config) {
    const params = new URLSearchParams();
    if (config.search) params.set("search", config.search);
    params.set("limit", config.limit ?? "20");
    const response = await fetch(`https://remotive.com/api/remote-jobs?${params.toString()}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Remotive respondeu ${response.status}`);
    const payload = (await response.json()) as { jobs?: RemotiveJob[] };

    return (payload.jobs ?? []).map<ExternalJob>((job) => ({
      externalId: String(job.id),
      title: job.title,
      company: job.company_name,
      location: job.candidate_required_location,
      workMode: "REMOTE",
      description: stripHtml(job.description),
      technologies: job.tags ?? [],
      url: job.url,
      publishedAt: job.publication_date ? new Date(job.publication_date) : null,
    }));
  },
};

export const connectors: JobSourceConnector[] = [greenhouseConnector, remotiveConnector];

export function getConnector(key: string): JobSourceConnector | undefined {
  return connectors.find((connector) => connector.key === key);
}

import type { Prisma, WorkMode } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatDate, formatSalaryRange } from "@/lib/utils";

export type SearchResult = {
  interpretation: string;
  groups: { label: string; items: { title: string; subtitle: string; href: string }[] }[];
};

type Intent = {
  terms: string[];
  workMode: WorkMode | null;
  minSalary: number | null;
  minMatch: number | null;
  month: number | null;
  year: number | null;
  thisWeek: boolean;
  wants: ("jobs" | "applications" | "interviews" | "companies")[];
};

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const STOP_WORDS = new Set([
  "vagas", "vaga", "de", "do", "da", "com", "em", "para", "acima", "mais", "que", "minhas", "meus", "quais", "mostre",
  "empresas", "candidaturas", "entrevistas", "match", "tenho", "essa", "esta", "semana", "ja", "já", "me", "chamaram",
  "remoto", "remota", "hibrido", "híbrido", "presencial", "salario", "salário", "reais", "r$", "e", "o", "a",
]);

/** Rule-based intent parsing over the user's own data — no external calls, works offline. */
export function parseIntent(query: string): Intent {
  const normalized = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const salaryMatch = normalized.match(/(?:acima de|mais de|maior que|a partir de)\s*(?:r\$)?\s*([\d.]+)\s*(k|mil)?/);
  const rawSalary = salaryMatch ? Number(salaryMatch[1].replace(/\./g, "")) : null;
  const minSalary = rawSalary ? (salaryMatch?.[2] ? rawSalary * 1000 : rawSalary) : null;

  const matchPercent = normalized.match(/(\d{2,3})\s*%/);
  const monthIndex = MONTHS.findIndex((month) =>
    normalized.includes(month.normalize("NFD").replace(/[\u0300-\u036f]/g, "")),
  );

  const wants: Intent["wants"] = [];
  if (/candidatura/.test(normalized)) wants.push("applications");
  if (/entrevista/.test(normalized)) wants.push("interviews");
  if (/empresa|chamaram|responderam/.test(normalized)) wants.push("companies");
  if (/vaga|match|remoto|presencial|hibrido|salario/.test(normalized) || wants.length === 0) wants.push("jobs");

  return {
    terms: normalized
      .replace(/[^\w\s.+#]/g, " ")
      .split(/\s+/)
      .filter((term) => term.length > 2 && !STOP_WORDS.has(term) && !/^\d+$/.test(term)),
    workMode: /remot/.test(normalized) ? "REMOTE" : /hibrid/.test(normalized) ? "HYBRID" : /presencial/.test(normalized) ? "ONSITE" : null,
    minSalary,
    minMatch: matchPercent ? Number(matchPercent[1]) : null,
    month: monthIndex >= 0 ? monthIndex : null,
    year: Number(normalized.match(/\b(20\d{2})\b/)?.[1]) || null,
    thisWeek: /essa semana|esta semana|proxima semana|próxima semana/.test(normalized),
    wants,
  };
}

function describe(intent: Intent): string {
  const parts: string[] = [];
  if (intent.terms.length) parts.push(`termos: ${intent.terms.join(", ")}`);
  if (intent.workMode) parts.push(`modalidade ${intent.workMode.toLowerCase()}`);
  if (intent.minSalary) parts.push(`salário acima de ${intent.minSalary}`);
  if (intent.minMatch) parts.push(`match ≥ ${intent.minMatch}%`);
  if (intent.month !== null) parts.push(`mês de ${MONTHS[intent.month]}`);
  if (intent.thisWeek) parts.push("nos próximos 7 dias");
  return parts.length ? `Interpretei: ${parts.join(" · ")}.` : "Busca por texto livre.";
}

export async function runSearch(userId: string, query: string): Promise<SearchResult> {
  const intent = parseIntent(query);
  const groups: SearchResult["groups"] = [];

  const textFilter: Prisma.JobWhereInput = intent.terms.length
    ? {
        OR: intent.terms.flatMap((term) => [
          { title: { contains: term, mode: "insensitive" as const } },
          { company: { contains: term, mode: "insensitive" as const } },
          { technologies: { has: term } },
          { description: { contains: term, mode: "insensitive" as const } },
        ]),
      }
    : {};

  if (intent.wants.includes("jobs")) {
    const jobs = await prisma.job.findMany({
      where: {
        OR: [{ ownerId: userId }, { ownerId: null }],
        AND: [
          textFilter,
          intent.workMode ? { workMode: intent.workMode } : {},
          intent.minSalary ? { OR: [{ salaryMax: { gte: intent.minSalary } }, { salaryMin: { gte: intent.minSalary } }] } : {},
        ],
      },
      include: { matches: { where: { userId } } },
      take: 30,
    });

    const filtered = jobs
      .filter((job) => (intent.minMatch ? (job.matches[0]?.score ?? 0) >= intent.minMatch : true))
      .sort((a, b) => (b.matches[0]?.score ?? 0) - (a.matches[0]?.score ?? 0))
      .slice(0, 8);

    groups.push({
      label: "Vagas",
      items: filtered.map((job) => ({
        title: job.title,
        subtitle: `${job.company} · ${formatSalaryRange(job.salaryMin, job.salaryMax, job.currency)}${
          job.matches[0] ? ` · match ${job.matches[0].score}%` : ""
        }`,
        href: `/jobs/${job.id}`,
      })),
    });
  }

  if (intent.wants.includes("applications") || intent.wants.includes("companies")) {
    const applications = await prisma.application.findMany({
      where: {
        userId,
        ...(intent.terms.length
          ? {
              job: {
                OR: intent.terms.flatMap((term) => [
                  { title: { contains: term, mode: "insensitive" as const } },
                  { company: { contains: term, mode: "insensitive" as const } },
                ]),
              },
            }
          : {}),
      },
      include: { job: true },
      orderBy: { updatedAt: "desc" },
      take: 30,
    });

    const byMonth = applications.filter((application) => {
      if (intent.month === null) return true;
      const date = application.appliedAt ?? application.createdAt;
      return date.getMonth() === intent.month && (intent.year ? date.getFullYear() === intent.year : true);
    });

    const responded = intent.wants.includes("companies")
      ? byMonth.filter((application) =>
          ["SCREENING", "HR_INTERVIEW", "TECH_INTERVIEW", "FINAL_INTERVIEW", "OFFER", "HIRED"].includes(application.status),
        )
      : byMonth;

    groups.push({
      label: intent.wants.includes("companies") ? "Empresas que responderam" : "Candidaturas",
      items: responded.slice(0, 8).map((application) => ({
        title: `${application.job.company} — ${application.job.title}`,
        subtitle: `${application.status} · ${formatDate(application.appliedAt ?? application.createdAt)}`,
        href: `/applications/${application.id}`,
      })),
    });
  }

  if (intent.wants.includes("interviews")) {
    const weekEnd = new Date();
    weekEnd.setDate(weekEnd.getDate() + 7);
    const interviews = await prisma.interview.findMany({
      where: {
        userId,
        ...(intent.thisWeek ? { scheduledAt: { gte: new Date(), lte: weekEnd } } : {}),
      },
      orderBy: { startedAt: "desc" },
      take: 8,
    });

    groups.push({
      label: "Entrevistas",
      items: interviews.map((interview) => ({
        title: `${interview.role} · ${interview.type}`,
        subtitle: `${interview.status} · ${formatDate(interview.scheduledAt ?? interview.startedAt)}`,
        href: `/interviews/${interview.id}`,
      })),
    });
  }

  return { interpretation: describe(intent), groups };
}

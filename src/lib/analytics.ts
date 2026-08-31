import { prisma } from "@/lib/db";

export type DashboardMetrics = {
  compatibleJobs: number;
  totalJobs: number;
  applications: number;
  activeProcesses: number;
  interviews: number;
  averageMatch: number;
  responseRate: number;
  nextActions: { id: string; label: string; date: Date; href: string }[];
};

const ACTIVE_STATUSES = ["PREPARED", "SENT", "SCREENING", "HR_INTERVIEW", "TECH_INTERVIEW", "FINAL_INTERVIEW", "OFFER"] as const;
const RESPONDED_STATUSES = ["SCREENING", "HR_INTERVIEW", "TECH_INTERVIEW", "FINAL_INTERVIEW", "OFFER", "HIRED", "REJECTED"] as const;

export async function loadDashboardMetrics(userId: string): Promise<DashboardMetrics> {
  const [matches, applications, interviews] = await Promise.all([
    prisma.jobMatch.findMany({ where: { userId }, select: { score: true } }),
    prisma.application.findMany({
      where: { userId },
      include: { job: { select: { title: true, company: true } }, interviews: { select: { scheduledAt: true, id: true, type: true } } },
    }),
    prisma.interview.count({ where: { userId } }),
  ]);

  const sent = applications.filter((application) => application.appliedAt || application.status !== "INTERESTED");
  const responded = applications.filter((application) => RESPONDED_STATUSES.includes(application.status as never));

  const nextActions = [
    ...applications
      .filter((application) => application.nextActionAt)
      .map((application) => ({
        id: `${application.id}-next`,
        label: `Follow-up: ${application.job.title} (${application.job.company})`,
        date: application.nextActionAt as Date,
        href: `/applications/${application.id}`,
      })),
    ...applications.flatMap((application) =>
      application.interviews
        .filter((interview) => interview.scheduledAt)
        .map((interview) => ({
          id: interview.id,
          label: `Entrevista ${interview.type} — ${application.job.company}`,
          date: interview.scheduledAt as Date,
          href: `/interviews/${interview.id}`,
        })),
    ),
  ]
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 5);

  return {
    compatibleJobs: matches.filter((match) => match.score >= 70).length,
    totalJobs: matches.length,
    applications: applications.length,
    activeProcesses: applications.filter((application) => ACTIVE_STATUSES.includes(application.status as never)).length,
    interviews,
    averageMatch: matches.length ? Math.round(matches.reduce((sum, match) => sum + match.score, 0) / matches.length) : 0,
    responseRate: sent.length ? Math.round((responded.length / sent.length) * 100) : 0,
    nextActions,
  };
}

export type AnalyticsData = {
  statusDistribution: { name: string; value: number }[];
  matchDistribution: { range: string; count: number }[];
  applicationsPerMonth: { month: string; applications: number; responses: number }[];
  rolePerformance: { role: string; applications: number; responses: number; averageMatch: number }[];
  resumePerformance: { resume: string; applications: number; responses: number }[];
  interviewEvolution: { date: string; score: number }[];
  jobRecency: { bucket: string; count: number }[];
  languageDemand: { language: string; count: number }[];
};

const STATUS_LABELS: Record<string, string> = {
  INTERESTED: "Interesse",
  PREPARED: "Preparada",
  SENT: "Enviada",
  SCREENING: "Triagem",
  HR_INTERVIEW: "RH",
  TECH_INTERVIEW: "Técnica",
  FINAL_INTERVIEW: "Final",
  OFFER: "Proposta",
  HIRED: "Contratado",
  REJECTED: "Rejeitado",
  WITHDRAWN: "Desistência",
  NO_RESPONSE: "Sem resposta",
};

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export async function loadAnalytics(userId: string): Promise<AnalyticsData> {
  const [applications, matches, interviews] = await Promise.all([
    prisma.application.findMany({
      where: { userId },
      include: { job: true, resume: true },
    }),
    prisma.jobMatch.findMany({ where: { userId }, include: { job: true } }),
    prisma.interview.findMany({ where: { userId, status: "COMPLETED" }, include: { scores: true }, orderBy: { finishedAt: "asc" } }),
  ]);

  const responded = (status: string) => RESPONDED_STATUSES.includes(status as never);

  const statusCounts = new Map<string, number>();
  for (const application of applications) {
    statusCounts.set(application.status, (statusCounts.get(application.status) ?? 0) + 1);
  }

  const buckets = [
    { range: "0-49%", test: (score: number) => score < 50 },
    { range: "50-69%", test: (score: number) => score >= 50 && score < 70 },
    { range: "70-84%", test: (score: number) => score >= 70 && score < 85 },
    { range: "85-100%", test: (score: number) => score >= 85 },
  ];

  const perMonth = new Map<string, { applications: number; responses: number }>();
  for (const application of applications) {
    const key = monthKey(application.appliedAt ?? application.createdAt);
    const current = perMonth.get(key) ?? { applications: 0, responses: 0 };
    current.applications += 1;
    if (responded(application.status)) current.responses += 1;
    perMonth.set(key, current);
  }

  const perRole = new Map<string, { applications: number; responses: number; matchSum: number; matchCount: number }>();
  for (const application of applications) {
    const key = application.job.title;
    const current = perRole.get(key) ?? { applications: 0, responses: 0, matchSum: 0, matchCount: 0 };
    current.applications += 1;
    if (responded(application.status)) current.responses += 1;
    const match = matches.find((item) => item.jobId === application.jobId);
    if (match) {
      current.matchSum += match.score;
      current.matchCount += 1;
    }
    perRole.set(key, current);
  }

  const perResume = new Map<string, { applications: number; responses: number }>();
  for (const application of applications) {
    const key = application.resume?.name ?? "Sem currículo vinculado";
    const current = perResume.get(key) ?? { applications: 0, responses: 0 };
    current.applications += 1;
    if (responded(application.status)) current.responses += 1;
    perResume.set(key, current);
  }

  const now = Date.now();
  const recencyBuckets = [
    { bucket: "≤ 7 dias", max: 7 },
    { bucket: "8-30 dias", max: 30 },
    { bucket: "31-90 dias", max: 90 },
    { bucket: "> 90 dias", max: Number.POSITIVE_INFINITY },
  ];
  const jobRecency = recencyBuckets.map((bucket, index) => {
    const min = index === 0 ? 0 : recencyBuckets[index - 1].max;
    const count = matches.filter((match) => {
      const published = match.job.publishedAt ?? match.job.collectedAt;
      const days = (now - published.getTime()) / 86_400_000;
      return days > min && days <= bucket.max;
    }).length;
    return { bucket: bucket.bucket, count };
  });

  const languageCounts = new Map<string, number>();
  for (const match of matches) {
    if (!match.job.languageReq) continue;
    const language = match.job.languageReq.split(":")[0].trim();
    languageCounts.set(language, (languageCounts.get(language) ?? 0) + 1);
  }

  return {
    statusDistribution: [...statusCounts.entries()].map(([status, value]) => ({ name: STATUS_LABELS[status] ?? status, value })),
    matchDistribution: buckets.map((bucket) => ({ range: bucket.range, count: matches.filter((match) => bucket.test(match.score)).length })),
    applicationsPerMonth: [...perMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, values]) => ({ month, ...values })),
    rolePerformance: [...perRole.entries()]
      .map(([role, values]) => ({
        role,
        applications: values.applications,
        responses: values.responses,
        averageMatch: values.matchCount ? Math.round(values.matchSum / values.matchCount) : 0,
      }))
      .sort((a, b) => b.applications - a.applications)
      .slice(0, 8),
    resumePerformance: [...perResume.entries()].map(([resume, values]) => ({ resume, ...values })),
    interviewEvolution: interviews.map((interview) => ({
      date: (interview.finishedAt ?? interview.startedAt).toISOString().slice(0, 10),
      score: interview.scores.length
        ? Math.round(interview.scores.reduce((sum, score) => sum + score.score, 0) / interview.scores.length)
        : 0,
    })),
    jobRecency,
    languageDemand: [...languageCounts.entries()].map(([language, count]) => ({ language, count })),
  };
}

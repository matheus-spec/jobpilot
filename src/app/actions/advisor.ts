"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { candidateTechnologies, loadCandidate, profileCompleteness } from "@/lib/candidate";
import { loadDashboardMetrics } from "@/lib/analytics";
import { estimateCandidateSeniority } from "@/lib/match/engine";
import { getAiService } from "@/lib/ai";
import { formatSalaryRange } from "@/lib/utils";
import type { AdvisorAnswer } from "@/lib/ai/types";
import type { AdvisorContext } from "@/lib/ai/deterministic";

export type AdvisorResult = { error?: string; answer?: AdvisorAnswer; notice?: string };

const SENIORITY_ORDER = ["INTERN", "JUNIOR", "MID", "SENIOR", "LEAD", "MANAGER"];

async function buildContext(userId: string): Promise<AdvisorContext> {
  const [snapshot, metrics, matches, applications, resumes, plan] = await Promise.all([
    loadCandidate(userId),
    loadDashboardMetrics(userId),
    prisma.jobMatch.findMany({ where: { userId }, include: { job: true } }),
    prisma.application.findMany({ where: { userId }, include: { job: true } }),
    prisma.resume.findMany({ where: { userId }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } }),
    prisma.developmentPlan.findUnique({ where: { userId } }),
  ]);

  const seniority = estimateCandidateSeniority(snapshot);
  const seniorityIndex = SENIORITY_ORDER.indexOf(seniority);
  const aboveLevel = applications.filter((application) => {
    const jobIndex = application.job.seniority ? SENIORITY_ORDER.indexOf(application.job.seniority) : -1;
    return jobIndex > seniorityIndex;
  }).length;

  const salaries = matches.map((match) => match.job).filter((job) => job.salaryMin || job.salaryMax);
  const salaryEvidence = salaries.length
    ? `As vagas do seu radar com salário informado variam de ${formatSalaryRange(
        Math.min(...salaries.map((job) => job.salaryMin ?? job.salaryMax ?? 0)),
        Math.max(...salaries.map((job) => job.salaryMax ?? job.salaryMin ?? 0)),
      )}. Seu objetivo atual é ${formatSalaryRange(snapshot.goal?.minSalary, snapshot.goal?.desiredSalary)}.`
    : "Nenhuma vaga do seu radar informa salário, então não há base para estimar faixa salarial.";

  const topRoles = [...new Set(matches.sort((a, b) => b.score - a.score).map((match) => match.job.title))].slice(0, 5);
  const gapSkills = ((plan?.gaps as { items?: { skill: string }[] } | null)?.items ?? []).map((gap) => gap.skill).slice(0, 8);

  return {
    completeness: profileCompleteness(snapshot).score,
    applications: applications.length,
    interviews: metrics.interviews,
    responseRate: metrics.responseRate,
    averageMatch: metrics.averageMatch,
    lowMatchShare: matches.length ? Math.round((matches.filter((match) => match.score < 60).length / matches.length) * 100) : 0,
    aboveLevelShare: applications.length ? Math.round((aboveLevel / applications.length) * 100) : 0,
    seniority,
    topRoles,
    gapSkills: gapSkills.length ? gapSkills : candidateTechnologies(snapshot).slice(0, 5),
    salaryEvidence,
    resumeEvidence: resumes.length
      ? `Você tem ${resumes.length} currículo(s). Último ATS registrado: ${
          (resumes[0].versions[0]?.atsScore as { total?: number } | null)?.total ?? "não calculado"
        }.`
      : "Você ainda não criou nenhum currículo no JobPilot.",
  };
}

export async function askAdvisorAction(question: string, conversationId?: string): Promise<AdvisorResult & { conversationId?: string }> {
  const user = await requireUser();
  if (!question.trim()) return { error: "Escreva uma pergunta." };

  const snapshot = await loadCandidate(user.id);
  const context = await buildContext(user.id);
  const result = await getAiService().careerAdvisor.ask(question, snapshot, context);

  const existing = conversationId
    ? await prisma.aiConversation.findFirst({ where: { id: conversationId, userId: user.id } })
    : null;
  const history = (existing?.messages as { role: string; content: string }[] | null) ?? [];
  const messages = [...history, { role: "user", content: question }, { role: "assistant", content: result.data.answer }];

  const conversation = existing
    ? await prisma.aiConversation.update({
        where: { id: existing.id },
        data: { messages: messages as unknown as Prisma.InputJsonValue },
      })
    : await prisma.aiConversation.create({
        data: {
          userId: user.id,
          agent: "career_advisor",
          title: question.slice(0, 80),
          messages: messages as unknown as Prisma.InputJsonValue,
        },
      });

  revalidatePath("/advisor");
  return { answer: result.data, notice: result.notice, conversationId: conversation.id };
}

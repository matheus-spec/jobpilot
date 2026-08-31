"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FeedbackSignal, Job, Prisma, SeniorityLevel, WorkMode } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadCandidate } from "@/lib/candidate";
import { computeMatch, recommendationFor } from "@/lib/match/engine";
import { getAiService } from "@/lib/ai";
import { getConnector } from "@/lib/integrations";
import { syncNotifications } from "@/lib/notifications";
import { optionalDate, optionalNumber, optionalString, toStringArray } from "@/lib/utils";
import type { ActionState } from "@/app/actions/profile";
import { jobVisibilityFilter } from "@/lib/jobs";

async function recomputeMatchForJobs(userId: string, jobs: Job[]): Promise<void> {
  const snapshot = await loadCandidate(userId);
  for (const job of jobs) {
    const breakdown = computeMatch(snapshot, job);
    const recommendation = recommendationFor(breakdown);
    await prisma.jobMatch.upsert({
      where: { userId_jobId: { userId, jobId: job.id } },
      create: {
        userId,
        jobId: job.id,
        score: breakdown.score,
        breakdown: breakdown as unknown as Prisma.InputJsonValue,
        recommendation,
      },
      update: {
        score: breakdown.score,
        breakdown: breakdown as unknown as Prisma.InputJsonValue,
        recommendation,
        computedAt: new Date(),
      },
    });
  }
}

export async function recomputeMatchesAction(): Promise<ActionState> {
  const user = await requireUser();
  const jobs = await prisma.job.findMany({ where: jobVisibilityFilter(user.id) });
  if (!jobs.length) return { error: "Nenhuma vaga no radar. Importe vagas de uma fonte ou cadastre manualmente." };

  await recomputeMatchForJobs(user.id, jobs);
  await syncNotifications(user.id);
  revalidatePath("/jobs");
  revalidatePath("/dashboard");
  return { success: `Match recalculado para ${jobs.length} vaga(s).` };
}

export async function createJobAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const title = optionalString(formData.get("title"));
  const company = optionalString(formData.get("company"));
  const description = optionalString(formData.get("description"));
  if (!title || !company || !description) return { error: "Cargo, empresa e descrição são obrigatórios." };

  const job = await prisma.job.create({
    data: {
      ownerId: user.id,
      title,
      company,
      description,
      location: optionalString(formData.get("location")),
      workMode: (optionalString(formData.get("workMode")) as WorkMode | null) ?? null,
      seniority: (optionalString(formData.get("seniority")) as SeniorityLevel | null) ?? null,
      salaryMin: optionalNumber(formData.get("salaryMin")),
      salaryMax: optionalNumber(formData.get("salaryMax")),
      url: optionalString(formData.get("url")),
      technologies: toStringArray(formData.get("technologies")),
      requiredSkills: toStringArray(formData.get("requiredSkills")),
      desiredSkills: toStringArray(formData.get("desiredSkills")),
      benefits: toStringArray(formData.get("benefits")),
      languageReq: optionalString(formData.get("languageReq")),
      publishedAt: optionalDate(formData.get("publishedAt")) ?? new Date(),
    },
  });

  await recomputeMatchForJobs(user.id, [job]);
  revalidatePath("/jobs");
  revalidatePath("/dashboard");
  return { success: "Vaga adicionada ao radar." };
}

export async function importJobsAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const connectorKey = optionalString(formData.get("connector"));
  const connector = connectorKey ? getConnector(connectorKey) : undefined;
  if (!connector) return { error: "Fonte de vagas inválida." };

  const config: Record<string, string> = {
    boardToken: optionalString(formData.get("boardToken")) ?? "",
    companyName: optionalString(formData.get("companyName")) ?? "",
    search: optionalString(formData.get("search")) ?? "",
    limit: optionalString(formData.get("limit")) ?? "20",
  };
  if (!connector.isConfigured(config)) return { error: connector.configHint };

  const source = await prisma.jobSource.upsert({
    where: { name: connector.label },
    create: { name: connector.label, type: connector.kind, enabled: true },
    update: { enabled: true },
  });

  let externalJobs;
  try {
    externalJobs = await connector.fetchJobs(config);
  } catch (error) {
    console.error("Job source fetch failed", error);
    return { error: `Não foi possível importar de ${connector.label}: ${(error as Error).message}` };
  }
  if (!externalJobs.length) return { error: "A fonte não retornou vagas para esta configuração." };

  const jobs: Job[] = [];
  for (const external of externalJobs) {
    const job = await prisma.job.upsert({
      where: { sourceId_externalId: { sourceId: source.id, externalId: external.externalId } },
      create: {
        sourceId: source.id,
        externalId: external.externalId,
        ownerId: user.id,
        title: external.title,
        company: external.company,
        location: external.location ?? null,
        workMode: external.workMode ?? null,
        seniority: external.seniority ?? null,
        salaryMin: external.salaryMin ?? null,
        salaryMax: external.salaryMax ?? null,
        currency: external.currency ?? "BRL",
        description: external.description,
        technologies: external.technologies ?? [],
        requiredSkills: external.requiredSkills ?? [],
        desiredSkills: external.desiredSkills ?? [],
        benefits: external.benefits ?? [],
        url: external.url ?? null,
        publishedAt: external.publishedAt ?? null,
      },
      update: {
        title: external.title,
        description: external.description,
        location: external.location ?? null,
        url: external.url ?? null,
        publishedAt: external.publishedAt ?? null,
        collectedAt: new Date(),
      },
    });
    jobs.push(job);
  }

  await prisma.jobSource.update({ where: { id: source.id }, data: { lastSyncAt: new Date() } });
  await recomputeMatchForJobs(user.id, jobs);
  await syncNotifications(user.id);
  revalidatePath("/jobs");
  revalidatePath("/settings");
  return { success: `${jobs.length} vaga(s) importada(s) de ${connector.label}.` };
}

export async function analyzeJobAction(jobId: string): Promise<ActionState> {
  const user = await requireUser();
  const job = await prisma.job.findFirst({ where: { id: jobId, ...jobVisibilityFilter(user.id) } });
  if (!job) return { error: "Vaga não encontrada." };

  const ai = getAiService();
  const analysis = await ai.jobAnalyzer.analyze(job);
  const snapshot = await loadCandidate(user.id);
  const breakdown = computeMatch(snapshot, job);
  const explanation = await ai.jobMatcher.explain(snapshot, job, breakdown);

  await prisma.job.update({
    where: { id: job.id },
    data: {
      aiAnalysis: {
        ...analysis.data,
        origin: analysis.origin,
        notice: analysis.notice,
        generatedAt: new Date().toISOString(),
      } as unknown as Prisma.InputJsonValue,
    },
  });

  await prisma.jobMatch.upsert({
    where: { userId_jobId: { userId: user.id, jobId: job.id } },
    create: {
      userId: user.id,
      jobId: job.id,
      score: breakdown.score,
      breakdown: breakdown as unknown as Prisma.InputJsonValue,
      recommendation: recommendationFor(breakdown),
      reasoning: { ...explanation.data, origin: explanation.origin, notice: explanation.notice } as unknown as Prisma.InputJsonValue,
    },
    update: {
      score: breakdown.score,
      breakdown: breakdown as unknown as Prisma.InputJsonValue,
      recommendation: recommendationFor(breakdown),
      reasoning: { ...explanation.data, origin: explanation.origin, notice: explanation.notice } as unknown as Prisma.InputJsonValue,
      computedAt: new Date(),
    },
  });

  revalidatePath(`/jobs/${jobId}`);
  return { success: "Análise da vaga atualizada." };
}

export async function toggleFavoriteAction(jobId: string): Promise<ActionState> {
  const user = await requireUser();
  const match = await prisma.jobMatch.findUnique({ where: { userId_jobId: { userId: user.id, jobId } } });
  if (!match) return { error: "Calcule o match desta vaga antes de favoritá-la." };

  await prisma.jobMatch.update({ where: { id: match.id }, data: { favorite: !match.favorite } });
  revalidatePath(`/jobs/${jobId}`);
  revalidatePath("/jobs");
  return { success: match.favorite ? "Removida dos favoritos." : "Vaga favoritada." };
}

export async function sendJobFeedbackAction(jobId: string, signal: FeedbackSignal, comment?: string): Promise<ActionState> {
  const user = await requireUser();
  await prisma.jobFeedback.upsert({
    where: { userId_jobId_signal: { userId: user.id, jobId, signal } },
    create: { userId: user.id, jobId, signal, comment },
    update: { comment },
  });

  revalidatePath(`/jobs/${jobId}`);
  revalidatePath("/jobs");
  return { success: "Feedback registrado. Ele é usado para ordenar futuras recomendações." };
}

export async function createApplicationFromJobAction(jobId: string): Promise<void> {
  const user = await requireUser();
  const existing = await prisma.application.findUnique({ where: { userId_jobId: { userId: user.id, jobId } } });
  if (existing) redirect(`/applications/${existing.id}`);

  const application = await prisma.application.create({
    data: {
      userId: user.id,
      jobId,
      status: "INTERESTED",
      events: { create: { title: "Candidatura criada", toStatus: "INTERESTED" } },
    },
  });

  revalidatePath("/applications");
  redirect(`/applications/${application.id}`);
}

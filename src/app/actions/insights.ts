"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadAnalytics } from "@/lib/analytics";
import { loadCandidate } from "@/lib/candidate";
import { getAiService } from "@/lib/ai";
import { optionalDate, optionalNumber, optionalString } from "@/lib/utils";
import type { ActionState } from "@/app/actions/profile";

/** Insights are derived from the user's own history — never invented. */
export async function generateInsightsAction(): Promise<ActionState> {
  const user = await requireUser();
  const analytics = await loadAnalytics(user.id);

  const insights: { title: string; body: string; metric?: string; value?: number; kind: string }[] = [];

  const totalApplications = analytics.applicationsPerMonth.reduce((sum, month) => sum + month.applications, 0);
  const totalResponses = analytics.applicationsPerMonth.reduce((sum, month) => sum + month.responses, 0);

  if (totalApplications === 0) {
    insights.push({
      title: "Ainda não há histórico de candidaturas",
      body: "Registre candidaturas para que o JobPilot possa medir taxa de resposta, desempenho por cargo e por currículo.",
      kind: "observation",
    });
  } else {
    const rate = Math.round((totalResponses / totalApplications) * 100);
    insights.push({
      title: `Taxa de resposta atual: ${rate}%`,
      body:
        rate >= 20
          ? `Você teve retorno em ${totalResponses} de ${totalApplications} candidaturas. Mantenha o padrão de currículo e mensagens que estão gerando resposta.`
          : `Você teve retorno em ${totalResponses} de ${totalApplications} candidaturas. Priorize vagas com match acima de 75% e adapte o currículo por vaga antes de enviar.`,
      metric: "response_rate",
      value: rate,
      kind: rate >= 20 ? "strength" : "risk",
    });

    const best = [...analytics.rolePerformance].sort((a, b) => b.responses - a.responses)[0];
    if (best && best.applications > 0) {
      insights.push({
        title: `Cargo com melhor desempenho: ${best.role}`,
        body: `${best.responses} resposta(s) em ${best.applications} candidatura(s), com match médio de ${best.averageMatch}%.`,
        metric: "best_role",
        value: best.responses,
        kind: "observation",
      });
    }

    const bestResume = [...analytics.resumePerformance].sort((a, b) => b.responses - a.responses)[0];
    if (bestResume && bestResume.applications > 0) {
      insights.push({
        title: `Currículo com melhor retorno: ${bestResume.resume}`,
        body: `${bestResume.responses} resposta(s) em ${bestResume.applications} envio(s). Considere usá-lo como base para novas adaptações.`,
        kind: "observation",
      });
    }
  }

  const stale = analytics.jobRecency.find((bucket) => bucket.bucket === "> 90 dias");
  if (stale && stale.count > 0) {
    insights.push({
      title: `${stale.count} vaga(s) com mais de 90 dias no radar`,
      body: "Vagas antigas costumam já estar preenchidas. Reimporte suas fontes para trabalhar com anúncios recentes.",
      kind: "risk",
    });
  }

  if (analytics.interviewEvolution.length >= 2) {
    const first = analytics.interviewEvolution[0].score;
    const last = analytics.interviewEvolution.at(-1)?.score ?? first;
    insights.push({
      title: last >= first ? "Evolução positiva nas simulações" : "Queda no desempenho das simulações",
      body: `Sua nota geral foi de ${first} para ${last} entre a primeira e a última simulação concluída.`,
      metric: "interview_score",
      value: last,
      kind: last >= first ? "strength" : "risk",
    });
  }

  await prisma.$transaction([
    prisma.careerInsight.deleteMany({ where: { userId: user.id } }),
    prisma.careerInsight.createMany({ data: insights.map((insight) => ({ ...insight, userId: user.id })) }),
  ]);

  revalidatePath("/insights");
  return { success: `${insights.length} insight(s) atualizados a partir do seu histórico.` };
}

export async function generateDevelopmentPlanAction(): Promise<ActionState> {
  const user = await requireUser();
  const snapshot = await loadCandidate(user.id);
  const jobs = await prisma.job.findMany({
    where: { OR: [{ ownerId: user.id }, { ownerId: null }] },
    orderBy: { collectedAt: "desc" },
    take: 50,
  });
  if (!jobs.length) return { error: "Importe vagas no radar para que a análise de gaps use dados reais do mercado." };

  const result = getAiService().gapAnalyzer.analyze(snapshot, jobs);
  const targetRole = snapshot.goal?.targetRole ?? snapshot.profile?.headline ?? "Objetivo não definido";

  await prisma.developmentPlan.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      targetRole,
      readiness: result.readiness,
      gaps: { items: result.gaps, origin: "deterministic" } as unknown as Prisma.InputJsonValue,
      actions: { items: result.actions } as unknown as Prisma.InputJsonValue,
    },
    update: {
      targetRole,
      readiness: result.readiness,
      gaps: { items: result.gaps, origin: "deterministic" } as unknown as Prisma.InputJsonValue,
      actions: { items: result.actions } as unknown as Prisma.InputJsonValue,
    },
  });

  revalidatePath("/development");
  return { success: "Plano de desenvolvimento atualizado." };
}

export async function saveGoalItemAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const title = optionalString(formData.get("title"));
  const metric = optionalString(formData.get("metric"));
  const target = optionalNumber(formData.get("target"));
  const periodStart = optionalDate(formData.get("periodStart"));
  const periodEnd = optionalDate(formData.get("periodEnd"));
  if (!title || !metric || !target || !periodStart || !periodEnd) {
    return { error: "Preencha título, métrica, meta e período." };
  }

  await prisma.goal.create({
    data: { userId: user.id, title, metric, target, periodStart, periodEnd },
  });

  revalidatePath("/goals");
  return { success: "Meta criada." };
}

export async function updateGoalProgressAction(goalId: string, progress: number): Promise<ActionState> {
  const user = await requireUser();
  await prisma.goal.updateMany({ where: { id: goalId, userId: user.id }, data: { progress: Math.max(0, progress) } });
  revalidatePath("/goals");
  return { success: "Progresso atualizado." };
}

export async function deleteGoalAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  if (!id) return;
  await prisma.goal.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/goals");
}

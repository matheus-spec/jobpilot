import type { NotificationType } from "@prisma/client";
import { prisma } from "@/lib/db";

async function ensureNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
}): Promise<void> {
  const existing = await prisma.notification.findFirst({
    where: { userId: params.userId, type: params.type, title: params.title },
  });
  if (existing) return;
  await prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      link: params.link,
    },
  });
}

/** Derives notifications from the user's real data. Idempotent: repeated runs do not duplicate. */
export async function syncNotifications(userId: string): Promise<void> {
  const now = new Date();

  const strongMatches = await prisma.jobMatch.findMany({
    where: { userId, score: { gte: 85 } },
    include: { job: true },
    orderBy: { score: "desc" },
    take: 5,
  });
  for (const match of strongMatches) {
    await ensureNotification({
      userId,
      type: "NEW_MATCH",
      title: `Vaga com ${match.score}% de match: ${match.job.title}`,
      body: `${match.job.company}${match.job.location ? ` — ${match.job.location}` : ""}`,
      link: `/jobs/${match.jobId}`,
    });
  }

  const upcoming = await prisma.application.findMany({
    where: {
      userId,
      nextActionAt: { gte: now, lte: new Date(now.getTime() + 7 * 86_400_000) },
      status: { in: ["HR_INTERVIEW", "TECH_INTERVIEW", "FINAL_INTERVIEW", "SCREENING"] },
    },
    include: { job: true },
  });
  for (const application of upcoming) {
    await ensureNotification({
      userId,
      type: "UPCOMING_INTERVIEW",
      title: `Etapa marcada: ${application.job.title}`,
      body: `Próxima ação em ${application.nextActionAt?.toLocaleDateString("pt-BR")} — ${application.job.company}`,
      link: `/applications/${application.id}`,
    });
  }

  const stale = await prisma.application.findMany({
    where: {
      userId,
      status: { in: ["SENT", "SCREENING"] },
      updatedAt: { lt: new Date(now.getTime() - 10 * 86_400_000) },
    },
    include: { job: true },
    take: 5,
  });
  for (const application of stale) {
    await ensureNotification({
      userId,
      type: "STALE_APPLICATION",
      title: `Candidatura sem movimentação: ${application.job.title}`,
      body: "Sem atualização há mais de 10 dias. Considere um follow-up com o recrutador.",
      link: `/applications/${application.id}`,
    });
  }

  const goals = await prisma.goal.findMany({ where: { userId, periodEnd: { gte: now } } });
  for (const goal of goals) {
    const daysLeft = Math.ceil((goal.periodEnd.getTime() - now.getTime()) / 86_400_000);
    if (daysLeft <= 7 && goal.progress < goal.target) {
      await ensureNotification({
        userId,
        type: "GOAL",
        title: `Meta "${goal.title}" termina em ${daysLeft} dia(s)`,
        body: `Progresso atual: ${goal.progress}/${goal.target}.`,
        link: "/goals",
      });
    }
  }
}

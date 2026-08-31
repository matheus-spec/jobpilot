"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { InterviewType, Prisma, SeniorityLevel } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { candidateTechnologies, loadCandidate } from "@/lib/candidate";
import { estimateCandidateSeniority } from "@/lib/match/engine";
import { getAiService } from "@/lib/ai";
import { optionalDate, optionalString } from "@/lib/utils";
import type { AnswerEvaluation } from "@/lib/ai/types";
import type { ActionState } from "@/app/actions/profile";

const MAX_QUESTIONS = 8;

async function askNextQuestion(interviewId: string): Promise<{ notice?: string }> {
  const interview = await prisma.interview.findUniqueOrThrow({
    where: { id: interviewId },
    include: { questions: { include: { answer: true }, orderBy: { order: "asc" } } },
  });
  const snapshot = await loadCandidate(interview.userId);

  const previous = interview.questions
    .filter((question) => question.answer)
    .map((question) => {
      const evaluation = question.answer?.evaluation as AnswerEvaluation | null;
      return {
        question: question.question,
        answer: question.answer?.content ?? "",
        score: evaluation ? Math.round(Object.values(evaluation.scores).reduce((sum, value) => sum + value, 0) / 7) : undefined,
      };
    });

  const result = await getAiService().interviewAgent.nextQuestion({
    role: interview.role,
    company: interview.company,
    type: interview.type,
    seniority: interview.seniority,
    realisticMode: interview.realisticMode,
    technologies: candidateTechnologies(snapshot),
    previous,
  });

  await prisma.interviewQuestion.create({
    data: {
      interviewId,
      order: interview.questions.length + 1,
      question: result.data.question,
      topic: result.data.topic,
      difficulty: result.data.difficulty,
    },
  });

  return { notice: result.notice };
}

export async function startInterviewAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const role = optionalString(formData.get("role"));
  const type = optionalString(formData.get("type")) as InterviewType | null;
  if (!role || !type) return { error: "Informe o cargo e o tipo de entrevista." };

  const applicationId = optionalString(formData.get("applicationId"));
  const application = applicationId
    ? await prisma.application.findFirst({ where: { id: applicationId, userId: user.id }, include: { job: true } })
    : null;

  const snapshot = await loadCandidate(user.id);
  const interview = await prisma.interview.create({
    data: {
      userId: user.id,
      applicationId: application?.id ?? null,
      jobId: application?.jobId ?? null,
      role,
      company: optionalString(formData.get("company")) ?? application?.job.company ?? null,
      seniority: (optionalString(formData.get("seniority")) as SeniorityLevel | null) ?? estimateCandidateSeniority(snapshot),
      type,
      realisticMode: formData.get("realisticMode") === "on",
      scheduledAt: optionalDate(formData.get("scheduledAt")),
    },
  });

  await askNextQuestion(interview.id);
  revalidatePath("/interviews");
  redirect(`/interviews/${interview.id}`);
}

export async function answerQuestionAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const questionId = optionalString(formData.get("questionId"));
  const content = optionalString(formData.get("content"));
  if (!questionId || !content) return { error: "Escreva sua resposta antes de enviar." };

  const question = await prisma.interviewQuestion.findFirst({
    where: { id: questionId, interview: { userId: user.id } },
    include: { interview: { include: { questions: true } } },
  });
  if (!question) return { error: "Pergunta não encontrada." };
  if (question.interview.status !== "IN_PROGRESS") return { error: "Esta entrevista já foi finalizada." };

  const evaluation = await getAiService().interviewAgent.evaluate(question.question, content);
  await prisma.interviewAnswer.upsert({
    where: { questionId },
    create: {
      questionId,
      content,
      evaluation: { ...evaluation.data, origin: evaluation.origin, notice: evaluation.notice } as unknown as Prisma.InputJsonValue,
    },
    update: {
      content,
      evaluation: { ...evaluation.data, origin: evaluation.origin, notice: evaluation.notice } as unknown as Prisma.InputJsonValue,
    },
  });

  if (question.interview.questions.length < MAX_QUESTIONS) await askNextQuestion(question.interviewId);

  revalidatePath(`/interviews/${question.interviewId}`);
  return { success: "Resposta avaliada." };
}

export async function finishInterviewAction(interviewId: string): Promise<ActionState> {
  const user = await requireUser();
  const interview = await prisma.interview.findFirst({
    where: { id: interviewId, userId: user.id },
    include: { questions: { include: { answer: true } } },
  });
  if (!interview) return { error: "Entrevista não encontrada." };

  const evaluations = interview.questions
    .map((question) => question.answer?.evaluation as AnswerEvaluation | null)
    .filter((item): item is AnswerEvaluation => Boolean(item));
  if (!evaluations.length) return { error: "Responda pelo menos uma pergunta antes de finalizar." };

  const report = getAiService().interviewAgent.report(evaluations);

  await prisma.$transaction([
    prisma.interviewScore.deleteMany({ where: { interviewId } }),
    prisma.interviewScore.createMany({
      data: report.dimensions.map((dimension) => ({
        interviewId,
        dimension: dimension.dimension,
        score: dimension.score,
        comment: dimension.comment,
      })),
    }),
    prisma.interview.update({
      where: { id: interviewId },
      data: { status: "COMPLETED", finishedAt: new Date(), summary: report.summary },
    }),
  ]);

  revalidatePath(`/interviews/${interviewId}`);
  revalidatePath("/interviews");
  revalidatePath("/dashboard");
  return { success: `Entrevista finalizada. Nota geral: ${report.overall}/100.` };
}

export async function deleteInterviewAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  if (!id) return;
  await prisma.interview.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/interviews");
  redirect("/interviews");
}

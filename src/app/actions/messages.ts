"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadCandidate } from "@/lib/candidate";
import { computeMatch } from "@/lib/match/engine";
import { getAiService } from "@/lib/ai";
import { optionalString } from "@/lib/utils";
import type { GeneratedMessage } from "@/lib/ai/types";
import type { ActionState } from "@/app/actions/profile";

export type MessageResult = ActionState & { message?: GeneratedMessage; notice?: string };

export async function generateCoverLetterAction(jobId: string): Promise<MessageResult> {
  const user = await requireUser();
  const job = await prisma.job.findFirst({ where: { id: jobId, OR: [{ ownerId: user.id }, { ownerId: null }] } });
  if (!job) return { error: "Vaga não encontrada." };

  const snapshot = await loadCandidate(user.id);
  const breakdown = computeMatch(snapshot, job);
  const result = await getAiService().messageGenerator.coverLetter(snapshot, job, breakdown);

  await prisma.coverLetter.create({
    data: {
      userId: user.id,
      jobId: job.id,
      title: result.data.subject ?? `Carta — ${job.title}`,
      body: result.data.body,
      channel: "letter",
    },
  });

  revalidatePath(`/jobs/${jobId}`);
  revalidatePath("/applications");
  return { success: "Carta de apresentação gerada.", message: result.data, notice: result.notice };
}

export async function generateRecruiterMessageAction(
  jobId: string,
  channel: "linkedin" | "email" | "whatsapp",
): Promise<MessageResult> {
  const user = await requireUser();
  const job = await prisma.job.findFirst({ where: { id: jobId, OR: [{ ownerId: user.id }, { ownerId: null }] } });
  if (!job) return { error: "Vaga não encontrada." };

  const snapshot = await loadCandidate(user.id);
  const result = await getAiService().messageGenerator.recruiterMessage(snapshot, job, channel);

  await prisma.coverLetter.create({
    data: {
      userId: user.id,
      jobId: job.id,
      title: result.data.subject ?? `Mensagem ${channel} — ${job.title}`,
      body: result.data.body,
      channel,
    },
  });

  revalidatePath(`/jobs/${jobId}`);
  return { success: "Mensagem gerada.", message: result.data, notice: result.notice };
}

export async function updateCoverLetterAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  const body = optionalString(formData.get("body"));
  if (!id || !body) return { error: "Conteúdo vazio." };

  await prisma.coverLetter.updateMany({ where: { id, userId: user.id }, data: { body } });
  revalidatePath("/applications");
  return { success: "Carta atualizada." };
}

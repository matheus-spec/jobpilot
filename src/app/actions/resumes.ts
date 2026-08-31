"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadCandidate } from "@/lib/candidate";
import { computeMatch } from "@/lib/match/engine";
import { getAiService } from "@/lib/ai";
import { adaptResumeDeterministic } from "@/lib/ai/deterministic";
import { optionalString } from "@/lib/utils";
import type { AdaptedResumeContent } from "@/lib/ai/types";
import type { ActionState } from "@/app/actions/profile";

async function nextVersion(resumeId: string): Promise<number> {
  const latest = await prisma.resumeVersion.findFirst({ where: { resumeId }, orderBy: { version: "desc" } });
  return (latest?.version ?? 0) + 1;
}

export async function createResumeAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = optionalString(formData.get("name"));
  if (!name) return { error: "Informe um nome para o currículo." };

  const snapshot = await loadCandidate(user.id);
  if (!snapshot.experiences.length && !snapshot.skills.length) {
    return { error: "Cadastre experiências ou competências no perfil antes de criar um currículo." };
  }

  const content = adaptResumeDeterministic(snapshot, null, null);
  const ai = getAiService();
  const isPrimary = (await prisma.resume.count({ where: { userId: user.id } })) === 0;

  const resume = await prisma.resume.create({
    data: {
      userId: user.id,
      name,
      isPrimary,
      versions: {
        create: {
          version: 1,
          label: "Versão inicial gerada do perfil",
          content: content as unknown as Prisma.InputJsonValue,
          atsScore: ai.resumeAnalyzer.atsScore(content, null) as unknown as Prisma.InputJsonValue,
          generatedBy: "profile",
        },
      },
    },
  });

  revalidatePath("/resumes");
  redirect(`/resumes/${resume.id}`);
}

export async function adaptResumeForJobAction(jobId: string, resumeId?: string): Promise<ActionState> {
  const user = await requireUser();
  const job = await prisma.job.findFirst({ where: { id: jobId, OR: [{ ownerId: user.id }, { ownerId: null }] } });
  if (!job) return { error: "Vaga não encontrada." };

  const snapshot = await loadCandidate(user.id);
  if (!snapshot.experiences.length && !snapshot.skills.length) {
    return { error: "Cadastre experiências ou competências no perfil antes de adaptar um currículo." };
  }

  const breakdown = computeMatch(snapshot, job);
  const ai = getAiService();
  const adapted = await ai.resumeAnalyzer.adaptResume(snapshot, job, breakdown);
  const ats = ai.resumeAnalyzer.atsScore(adapted.data, job);

  const resume =
    (resumeId ? await prisma.resume.findFirst({ where: { id: resumeId, userId: user.id } }) : null) ??
    (await prisma.resume.findFirst({ where: { userId: user.id, name: `Currículo — ${job.title}` } })) ??
    (await prisma.resume.create({
      data: {
        userId: user.id,
        name: `Currículo — ${job.title}`,
        isPrimary: (await prisma.resume.count({ where: { userId: user.id } })) === 0,
      },
    }));

  await prisma.resumeVersion.create({
    data: {
      resumeId: resume.id,
      version: await nextVersion(resume.id),
      label: `Adaptado para ${job.title} — ${job.company}`,
      content: { ...adapted.data, origin: adapted.origin, notice: adapted.notice } as unknown as Prisma.InputJsonValue,
      atsScore: ats as unknown as Prisma.InputJsonValue,
      targetJobId: job.id,
      generatedBy: adapted.origin,
    },
  });

  revalidatePath("/resumes");
  revalidatePath(`/resumes/${resume.id}`);
  revalidatePath(`/jobs/${jobId}`);
  return { success: `Currículo adaptado gerado (ATS ${ats.total}/100).` };
}

export async function saveResumeVersionAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const resumeId = optionalString(formData.get("resumeId"));
  const raw = optionalString(formData.get("content"));
  if (!resumeId || !raw) return { error: "Conteúdo inválido." };

  const resume = await prisma.resume.findFirst({ where: { id: resumeId, userId: user.id } });
  if (!resume) return { error: "Currículo não encontrado." };

  let content: AdaptedResumeContent;
  try {
    content = JSON.parse(raw) as AdaptedResumeContent;
  } catch {
    return { error: "O conteúdo precisa ser um JSON válido." };
  }

  const targetJobId = optionalString(formData.get("targetJobId"));
  const job = targetJobId ? await prisma.job.findUnique({ where: { id: targetJobId } }) : null;
  const ats = getAiService().resumeAnalyzer.atsScore(content, job);

  await prisma.resumeVersion.create({
    data: {
      resumeId,
      version: await nextVersion(resumeId),
      label: optionalString(formData.get("label")) ?? "Edição manual",
      content: content as unknown as Prisma.InputJsonValue,
      atsScore: ats as unknown as Prisma.InputJsonValue,
      targetJobId: job?.id ?? null,
      generatedBy: "user",
    },
  });

  revalidatePath(`/resumes/${resumeId}`);
  return { success: `Nova versão salva (ATS ${ats.total}/100).` };
}

export async function renameResumeAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const resumeId = optionalString(formData.get("resumeId"));
  const name = optionalString(formData.get("name"));
  if (!resumeId || !name) return { error: "Informe o novo nome." };

  await prisma.resume.updateMany({ where: { id: resumeId, userId: user.id }, data: { name } });
  revalidatePath(`/resumes/${resumeId}`);
  revalidatePath("/resumes");
  return { success: "Currículo renomeado." };
}

export async function setPrimaryResumeAction(resumeId: string): Promise<ActionState> {
  const user = await requireUser();
  await prisma.resume.updateMany({ where: { userId: user.id }, data: { isPrimary: false } });
  await prisma.resume.updateMany({ where: { id: resumeId, userId: user.id }, data: { isPrimary: true } });
  revalidatePath("/resumes");
  return { success: "Currículo principal atualizado." };
}

export async function deleteResumeAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const resumeId = optionalString(formData.get("resumeId"));
  if (!resumeId) return;
  await prisma.resume.deleteMany({ where: { id: resumeId, userId: user.id } });
  revalidatePath("/resumes");
  redirect("/resumes");
}

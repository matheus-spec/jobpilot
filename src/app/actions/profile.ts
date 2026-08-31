"use server";

import { revalidatePath } from "next/cache";
import type { LanguageLevel, SeniorityLevel, SkillCategory, WorkMode } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadCandidate, profileCompleteness } from "@/lib/candidate";
import { getAiService } from "@/lib/ai";
import { optionalDate, optionalNumber, optionalString, toStringArray } from "@/lib/utils";

export type ActionState = { error?: string; success?: string };

async function refreshCompleteness(userId: string): Promise<number> {
  const snapshot = await loadCandidate(userId);
  const { score } = profileCompleteness(snapshot);
  await prisma.profile.upsert({
    where: { userId },
    create: { userId, completenessScore: score },
    update: { completenessScore: score },
  });
  return score;
}

function revalidateProfile(): void {
  revalidatePath("/profile");
  revalidatePath("/dashboard");
  revalidatePath("/onboarding");
}

export async function saveProfileAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = optionalString(formData.get("name"));
  if (!name) return { error: "Informe seu nome." };

  await prisma.user.update({ where: { id: user.id }, data: { name } });
  await prisma.profile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      headline: optionalString(formData.get("headline")),
      photoUrl: optionalString(formData.get("photoUrl")),
      city: optionalString(formData.get("city")),
      state: optionalString(formData.get("state")),
      country: optionalString(formData.get("country")),
      phone: optionalString(formData.get("phone")),
      linkedinUrl: optionalString(formData.get("linkedinUrl")),
      githubUrl: optionalString(formData.get("githubUrl")),
      portfolioUrl: optionalString(formData.get("portfolioUrl")),
      websiteUrl: optionalString(formData.get("websiteUrl")),
      summary: optionalString(formData.get("summary")),
    },
    update: {
      headline: optionalString(formData.get("headline")),
      photoUrl: optionalString(formData.get("photoUrl")),
      city: optionalString(formData.get("city")),
      state: optionalString(formData.get("state")),
      country: optionalString(formData.get("country")),
      phone: optionalString(formData.get("phone")),
      linkedinUrl: optionalString(formData.get("linkedinUrl")),
      githubUrl: optionalString(formData.get("githubUrl")),
      portfolioUrl: optionalString(formData.get("portfolioUrl")),
      websiteUrl: optionalString(formData.get("websiteUrl")),
      summary: optionalString(formData.get("summary")),
    },
  });

  await refreshCompleteness(user.id);
  revalidateProfile();
  return { success: "Perfil atualizado." };
}

export async function saveExperienceAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const company = optionalString(formData.get("company"));
  const role = optionalString(formData.get("role"));
  const startDate = optionalDate(formData.get("startDate"));
  if (!company || !role || !startDate) return { error: "Empresa, cargo e data de início são obrigatórios." };

  const id = optionalString(formData.get("id"));
  const current = formData.get("current") === "on";
  const data = {
    company,
    role,
    contractType: optionalString(formData.get("contractType")),
    startDate,
    endDate: current ? null : optionalDate(formData.get("endDate")),
    current,
    location: optionalString(formData.get("location")),
    description: optionalString(formData.get("description")),
    responsibilities: optionalString(formData.get("responsibilities")),
    technologies: toStringArray(formData.get("technologies")),
    achievements: optionalString(formData.get("achievements")),
  };

  if (id) {
    await prisma.experience.updateMany({ where: { id, userId: user.id }, data });
  } else {
    await prisma.experience.create({ data: { ...data, userId: user.id } });
  }

  await refreshCompleteness(user.id);
  revalidateProfile();
  return { success: "Experiência salva." };
}

export async function deleteExperienceAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  if (!id) return;
  await prisma.experience.deleteMany({ where: { id, userId: user.id } });
  await refreshCompleteness(user.id);
  revalidateProfile();
}

export async function saveEducationAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const course = optionalString(formData.get("course"));
  const institution = optionalString(formData.get("institution"));
  if (!course || !institution) return { error: "Curso e instituição são obrigatórios." };

  const id = optionalString(formData.get("id"));
  const current = formData.get("current") === "on";
  const data = {
    course,
    institution,
    degree: optionalString(formData.get("degree")),
    startDate: optionalDate(formData.get("startDate")),
    endDate: current ? null : optionalDate(formData.get("endDate")),
    current,
  };

  if (id) await prisma.education.updateMany({ where: { id, userId: user.id }, data });
  else await prisma.education.create({ data: { ...data, userId: user.id } });

  await refreshCompleteness(user.id);
  revalidateProfile();
  return { success: "Formação salva." };
}

export async function deleteEducationAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  if (!id) return;
  await prisma.education.deleteMany({ where: { id, userId: user.id } });
  await refreshCompleteness(user.id);
  revalidateProfile();
}

export async function saveSkillAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = optionalString(formData.get("name"));
  const category = optionalString(formData.get("category")) as SkillCategory | null;
  if (!name || !category) return { error: "Informe nome e categoria da competência." };

  const level = Number(formData.get("level") ?? 3);
  await prisma.skill.upsert({
    where: { userId_name_category: { userId: user.id, name, category } },
    create: { userId: user.id, name, category, level, years: optionalNumber(formData.get("years")) },
    update: { level, years: optionalNumber(formData.get("years")) },
  });

  await refreshCompleteness(user.id);
  revalidateProfile();
  return { success: "Competência salva." };
}

export async function deleteSkillAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  if (!id) return;
  await prisma.skill.deleteMany({ where: { id, userId: user.id } });
  await refreshCompleteness(user.id);
  revalidateProfile();
}

export async function saveCertificationAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = optionalString(formData.get("name"));
  if (!name) return { error: "Informe o nome do curso ou certificação." };

  await prisma.certification.create({
    data: {
      userId: user.id,
      name,
      institution: optionalString(formData.get("institution")),
      issuedAt: optionalDate(formData.get("issuedAt")),
      credentialId: optionalString(formData.get("credentialId")),
      url: optionalString(formData.get("url")),
    },
  });

  await refreshCompleteness(user.id);
  revalidateProfile();
  return { success: "Certificação adicionada." };
}

export async function deleteCertificationAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  if (!id) return;
  await prisma.certification.deleteMany({ where: { id, userId: user.id } });
  await refreshCompleteness(user.id);
  revalidateProfile();
}

export async function saveLanguageAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = optionalString(formData.get("name"));
  const level = optionalString(formData.get("level")) as LanguageLevel | null;
  if (!name || !level) return { error: "Informe idioma e nível." };

  await prisma.language.upsert({
    where: { userId_name: { userId: user.id, name } },
    create: { userId: user.id, name, level },
    update: { level },
  });

  await refreshCompleteness(user.id);
  revalidateProfile();
  return { success: "Idioma salvo." };
}

export async function deleteLanguageAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  if (!id) return;
  await prisma.language.deleteMany({ where: { id, userId: user.id } });
  await refreshCompleteness(user.id);
  revalidateProfile();
}

export async function saveGoalAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const targetRole = optionalString(formData.get("targetRole"));
  if (!targetRole) return { error: "Informe o cargo desejado." };

  const workModes = formData.getAll("workModes").filter((value): value is string => typeof value === "string") as WorkMode[];
  const data = {
    targetRole,
    alternativeRoles: toStringArray(formData.get("alternativeRoles")),
    minSalary: optionalNumber(formData.get("minSalary")),
    desiredSalary: optionalNumber(formData.get("desiredSalary")),
    workModes,
    cities: toStringArray(formData.get("cities")),
    maxDistanceKm: optionalNumber(formData.get("maxDistanceKm")),
    desiredTechs: toStringArray(formData.get("desiredTechs")),
    desiredCompanies: toStringArray(formData.get("desiredCompanies")),
    interestAreas: toStringArray(formData.get("interestAreas")),
    availability: optionalString(formData.get("availability")),
    contractTypes: toStringArray(formData.get("contractTypes")),
    seniority: (optionalString(formData.get("seniority")) as SeniorityLevel | null) ?? null,
  };

  await prisma.careerGoal.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...data },
    update: data,
  });

  await refreshCompleteness(user.id);
  revalidateProfile();
  revalidatePath("/jobs");
  return { success: "Objetivo profissional salvo." };
}

export async function generateAiProfileAction(): Promise<ActionState> {
  const user = await requireUser();
  const snapshot = await loadCandidate(user.id);
  if (!snapshot.experiences.length && !snapshot.skills.length) {
    return { error: "Cadastre ao menos uma experiência ou competência antes de gerar a análise." };
  }

  const result = await getAiService().resumeAnalyzer.analyzeProfile(snapshot);
  await prisma.profile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      aiSummary: result.data.summary,
      aiProfile: { ...result.data, origin: result.origin, notice: result.notice, generatedAt: new Date().toISOString() },
    },
    update: {
      aiSummary: result.data.summary,
      aiProfile: { ...result.data, origin: result.origin, notice: result.notice, generatedAt: new Date().toISOString() },
    },
  });

  revalidateProfile();
  return { success: "Análise de perfil atualizada." };
}

export async function completeOnboardingAction(): Promise<void> {
  const user = await requireUser();
  const score = await refreshCompleteness(user.id);
  await prisma.profile.update({
    where: { userId: user.id },
    data: { onboardingDone: true, onboardingStep: 7, completenessScore: score },
  });
  revalidatePath("/", "layout");
}

export async function setOnboardingStepAction(step: number): Promise<void> {
  const user = await requireUser();
  await prisma.profile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, onboardingStep: step },
    update: { onboardingStep: step },
  });
}

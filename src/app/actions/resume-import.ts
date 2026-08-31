"use server";

import { revalidatePath } from "next/cache";
import type { LanguageLevel } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { extractedResumeSchema, type ExtractedResume } from "@/lib/resume-import";
import type { ActionState } from "@/app/actions/profile";

function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  const iso = /^\d{4}-\d{2}$/.test(value) ? `${value}-01` : value;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function languageLevel(value: string): LanguageLevel {
  const normalized = value.toLowerCase();
  if (normalized.includes("nativ")) return "NATIVE";
  if (normalized.includes("fluen")) return "FLUENT";
  if (normalized.includes("avanc") || normalized.includes("avanç")) return "ADVANCED";
  if (normalized.includes("interm")) return "INTERMEDIATE";
  return "BASIC";
}

/** Persists an extraction only after the user has reviewed and confirmed it in the UI. */
export async function confirmResumeImportAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const raw = formData.get("payload");
  if (typeof raw !== "string") return { error: "Nada para importar." };

  let data: ExtractedResume;
  try {
    data = extractedResumeSchema.parse(JSON.parse(raw));
  } catch {
    return { error: "Os dados revisados são inválidos." };
  }

  await prisma.profile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      phone: data.phone ?? null,
      city: data.city ?? null,
      linkedinUrl: data.linkedinUrl ?? null,
      githubUrl: data.githubUrl ?? null,
      summary: data.summary ?? null,
    },
    update: {
      phone: data.phone ?? undefined,
      city: data.city ?? undefined,
      linkedinUrl: data.linkedinUrl ?? undefined,
      githubUrl: data.githubUrl ?? undefined,
      summary: data.summary ?? undefined,
    },
  });

  for (const experience of data.experiences) {
    const exists = await prisma.experience.findFirst({
      where: { userId: user.id, company: experience.company, role: experience.role },
    });
    if (exists) continue;
    await prisma.experience.create({
      data: {
        userId: user.id,
        company: experience.company,
        role: experience.role,
        startDate: parseDate(experience.startDate) ?? new Date(),
        endDate: parseDate(experience.endDate),
        current: !experience.endDate,
        description: experience.description ?? null,
        technologies: experience.technologies,
      },
    });
  }

  for (const education of data.education) {
    const exists = await prisma.education.findFirst({
      where: { userId: user.id, course: education.course, institution: education.institution },
    });
    if (exists) continue;
    await prisma.education.create({
      data: {
        userId: user.id,
        course: education.course,
        institution: education.institution,
        degree: education.degree ?? null,
        endDate: parseDate(education.endDate),
      },
    });
  }

  for (const skill of data.skills) {
    const exists = await prisma.skill.findFirst({ where: { userId: user.id, name: { equals: skill, mode: "insensitive" } } });
    if (exists) continue;
    await prisma.skill.create({ data: { userId: user.id, name: skill, category: "TOOL", level: 3 } });
  }

  for (const certification of data.certifications) {
    const exists = await prisma.certification.findFirst({ where: { userId: user.id, name: certification } });
    if (exists) continue;
    await prisma.certification.create({ data: { userId: user.id, name: certification } });
  }

  for (const language of data.languages) {
    const exists = await prisma.language.findFirst({ where: { userId: user.id, name: language.name } });
    if (exists) continue;
    await prisma.language.create({ data: { userId: user.id, name: language.name, level: languageLevel(language.level) } });
  }

  revalidatePath("/profile");
  revalidatePath("/resumes");
  return { success: "Dados importados para o seu perfil." };
}

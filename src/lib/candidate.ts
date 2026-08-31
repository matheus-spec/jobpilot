import { prisma } from "@/lib/db";
import type { CareerGoal, Certification, Education, Experience, Language, Profile, Skill } from "@prisma/client";

export type CandidateSnapshot = {
  userId: string;
  name: string;
  email: string;
  profile: Profile | null;
  experiences: Experience[];
  education: Education[];
  skills: Skill[];
  certifications: Certification[];
  languages: Language[];
  goal: CareerGoal | null;
};

export async function loadCandidate(userId: string): Promise<CandidateSnapshot> {
  const [user, profile, experiences, education, skills, certifications, languages, goal] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true } }),
    prisma.profile.findUnique({ where: { userId } }),
    prisma.experience.findMany({ where: { userId }, orderBy: { startDate: "desc" } }),
    prisma.education.findMany({ where: { userId }, orderBy: { startDate: "desc" } }),
    prisma.skill.findMany({ where: { userId }, orderBy: { name: "asc" } }),
    prisma.certification.findMany({ where: { userId }, orderBy: { issuedAt: "desc" } }),
    prisma.language.findMany({ where: { userId } }),
    prisma.careerGoal.findUnique({ where: { userId } }),
  ]);

  return { userId, name: user.name, email: user.email, profile, experiences, education, skills, certifications, languages, goal };
}

export function totalExperienceYears(experiences: Experience[]): number {
  const months = experiences.reduce((acc, exp) => {
    const end = exp.endDate ?? new Date();
    const diff = (end.getFullYear() - exp.startDate.getFullYear()) * 12 + (end.getMonth() - exp.startDate.getMonth());
    return acc + Math.max(0, diff);
  }, 0);
  return Math.round((months / 12) * 10) / 10;
}

export function candidateTechnologies(snapshot: CandidateSnapshot): string[] {
  const set = new Set<string>();
  for (const skill of snapshot.skills) set.add(skill.name.toLowerCase());
  for (const exp of snapshot.experiences) for (const tech of exp.technologies) set.add(tech.toLowerCase());
  return [...set];
}

export function profileCompleteness(snapshot: CandidateSnapshot): { score: number; missing: string[] } {
  const checks: { label: string; done: boolean; weight: number }[] = [
    { label: "Informações básicas do perfil", done: Boolean(snapshot.profile?.city && snapshot.profile?.phone), weight: 15 },
    { label: "Resumo profissional", done: Boolean(snapshot.profile?.summary), weight: 10 },
    { label: "Links profissionais (LinkedIn/GitHub)", done: Boolean(snapshot.profile?.linkedinUrl || snapshot.profile?.githubUrl), weight: 10 },
    { label: "Ao menos uma experiência", done: snapshot.experiences.length > 0, weight: 20 },
    { label: "Formação acadêmica", done: snapshot.education.length > 0, weight: 10 },
    { label: "Competências cadastradas", done: snapshot.skills.length >= 5, weight: 15 },
    { label: "Idiomas", done: snapshot.languages.length > 0, weight: 5 },
    { label: "Certificações ou cursos", done: snapshot.certifications.length > 0, weight: 5 },
    { label: "Objetivo profissional", done: Boolean(snapshot.goal?.targetRole), weight: 10 },
  ];
  const score = checks.reduce((acc, check) => acc + (check.done ? check.weight : 0), 0);
  const missing = checks.filter((check) => !check.done).map((check) => check.label);
  return { score, missing };
}

export function candidateToPromptText(snapshot: CandidateSnapshot): string {
  const lines: string[] = [];
  lines.push(`Nome: ${snapshot.name}`);
  if (snapshot.profile?.city) lines.push(`Localização: ${[snapshot.profile.city, snapshot.profile.state, snapshot.profile.country].filter(Boolean).join(", ")}`);
  if (snapshot.profile?.summary) lines.push(`Resumo informado: ${snapshot.profile.summary}`);
  lines.push(`Anos de experiência somados: ${totalExperienceYears(snapshot.experiences)}`);

  lines.push("Experiências:");
  for (const exp of snapshot.experiences) {
    lines.push(
      `- ${exp.role} @ ${exp.company} (${exp.startDate.toISOString().slice(0, 7)} → ${exp.endDate ? exp.endDate.toISOString().slice(0, 7) : "atual"}); tecnologias: ${exp.technologies.join(", ") || "não informado"}; responsabilidades: ${exp.responsibilities ?? exp.description ?? "não informado"}; resultados: ${exp.achievements ?? "não informado"}`,
    );
  }

  lines.push("Formação:");
  for (const edu of snapshot.education) lines.push(`- ${edu.degree ?? ""} ${edu.course} @ ${edu.institution}`);

  lines.push("Competências:");
  for (const skill of snapshot.skills) lines.push(`- ${skill.name} (${skill.category}, nível ${skill.level}/5)`);

  lines.push("Idiomas:");
  for (const lang of snapshot.languages) lines.push(`- ${lang.name}: ${lang.level}`);

  lines.push("Certificações:");
  for (const cert of snapshot.certifications) lines.push(`- ${cert.name} (${cert.institution ?? "—"})`);

  if (snapshot.goal) {
    lines.push(
      `Objetivo: ${snapshot.goal.targetRole}; alternativas: ${snapshot.goal.alternativeRoles.join(", ") || "—"}; salário mínimo: ${snapshot.goal.minSalary ?? "—"}; modalidades: ${snapshot.goal.workModes.join(", ") || "—"}; cidades: ${snapshot.goal.cities.join(", ") || "—"}`,
    );
  }

  return lines.join("\n");
}

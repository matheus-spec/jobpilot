import type { Job, SeniorityLevel } from "@prisma/client";
import { candidateTechnologies, totalExperienceYears, type CandidateSnapshot } from "@/lib/candidate";

export type MatchDimension = {
  key: string;
  label: string;
  score: number;
  weight: number;
  detail: string;
};

export type MatchBreakdown = {
  score: number;
  dimensions: MatchDimension[];
  matchedSkills: string[];
  missingRequired: string[];
  missingDesired: string[];
  keywords: string[];
};

export type Recommendation = "HIGHLY_RECOMMENDED" | "RECOMMENDED" | "EVALUATE" | "LOW_FIT";

export const recommendationLabels: Record<Recommendation, { label: string; tone: "accent" | "info" | "warn" | "danger" }> = {
  HIGHLY_RECOMMENDED: { label: "Altamente recomendada", tone: "accent" },
  RECOMMENDED: { label: "Recomendada", tone: "info" },
  EVALUATE: { label: "Avaliar", tone: "warn" },
  LOW_FIT: { label: "Baixa aderência", tone: "danger" },
};

const seniorityRank: Record<SeniorityLevel, number> = {
  INTERN: 0,
  JUNIOR: 1,
  MID: 2,
  SENIOR: 3,
  LEAD: 4,
  MANAGER: 5,
};

const languageRank: Record<string, number> = {
  BASIC: 1,
  INTERMEDIATE: 2,
  ADVANCED: 3,
  FLUENT: 4,
  NATIVE: 5,
};

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function contains(haystack: string[], needle: string): boolean {
  const target = normalize(needle);
  return haystack.some((item) => {
    const candidate = normalize(item);
    return candidate === target || candidate.includes(target) || target.includes(candidate);
  });
}

export function estimateCandidateSeniority(snapshot: CandidateSnapshot): SeniorityLevel {
  const years = totalExperienceYears(snapshot.experiences);
  if (years < 0.6) return "INTERN";
  if (years < 2.5) return "JUNIOR";
  if (years < 5) return "MID";
  if (years < 9) return "SENIOR";
  return "LEAD";
}

function scoreSkills(candidateSkills: string[], required: string[], desired: string[]) {
  const matchedRequired = required.filter((skill) => contains(candidateSkills, skill));
  const missingRequired = required.filter((skill) => !contains(candidateSkills, skill));
  const matchedDesired = desired.filter((skill) => contains(candidateSkills, skill));
  const missingDesired = desired.filter((skill) => !contains(candidateSkills, skill));

  const requiredScore = required.length ? (matchedRequired.length / required.length) * 100 : 70;
  const desiredScore = desired.length ? (matchedDesired.length / desired.length) * 100 : 70;

  return {
    requiredScore,
    desiredScore,
    matchedSkills: [...matchedRequired, ...matchedDesired],
    missingRequired,
    missingDesired,
  };
}

function scoreLocation(snapshot: CandidateSnapshot, job: Job): { score: number; detail: string } {
  if (job.workMode === "REMOTE") return { score: 100, detail: "Vaga remota, sem restrição geográfica." };
  const desiredCities = snapshot.goal?.cities ?? [];
  const userCity = snapshot.profile?.city;
  const cities = [...desiredCities, ...(userCity ? [userCity] : [])];
  if (!job.location) return { score: 70, detail: "Localização da vaga não informada." };
  if (!cities.length) return { score: 60, detail: "Você ainda não informou cidades de interesse." };
  if (cities.some((city) => contains([job.location as string], city))) {
    return { score: 100, detail: `Vaga em ${job.location}, compatível com suas cidades de interesse.` };
  }
  return { score: 30, detail: `Vaga em ${job.location}, fora das cidades que você informou.` };
}

function scoreWorkMode(snapshot: CandidateSnapshot, job: Job): { score: number; detail: string } {
  const preferences = snapshot.goal?.workModes ?? [];
  if (!job.workMode) return { score: 70, detail: "Modalidade não informada pela vaga." };
  if (!preferences.length) return { score: 70, detail: "Você ainda não definiu modalidades preferidas." };
  if (preferences.includes(job.workMode)) return { score: 100, detail: `Modalidade ${job.workMode} está entre suas preferências.` };
  if (job.workMode === "HYBRID" && preferences.includes("ONSITE")) return { score: 70, detail: "Híbrido é parcialmente compatível com presencial." };
  if (job.workMode === "HYBRID" && preferences.includes("REMOTE")) return { score: 60, detail: "Híbrido exige presença, você prefere remoto." };
  return { score: 25, detail: `Modalidade ${job.workMode} diverge da sua preferência.` };
}

function scoreSalary(snapshot: CandidateSnapshot, job: Job): { score: number; detail: string } {
  const min = snapshot.goal?.minSalary;
  if (!min) return { score: 70, detail: "Salário mínimo não informado no seu objetivo." };
  if (!job.salaryMin && !job.salaryMax) return { score: 60, detail: "A vaga não divulga faixa salarial." };
  const jobTop = job.salaryMax ?? job.salaryMin ?? 0;
  if (jobTop >= (snapshot.goal?.desiredSalary ?? min)) return { score: 100, detail: "Faixa atende ao seu salário desejado." };
  if (jobTop >= min) return { score: 80, detail: "Faixa atende ao seu mínimo, abaixo do desejado." };
  const ratio = jobTop / min;
  return { score: Math.max(10, Math.round(ratio * 60)), detail: "Faixa salarial abaixo do seu mínimo." };
}

function scoreSeniority(snapshot: CandidateSnapshot, job: Job): { score: number; detail: string } {
  if (!job.seniority) return { score: 70, detail: "Senioridade não informada pela vaga." };
  const candidate = seniorityRank[estimateCandidateSeniority(snapshot)];
  const target = seniorityRank[job.seniority];
  const diff = candidate - target;
  if (diff === 0) return { score: 100, detail: "Sua senioridade estimada é igual à da vaga." };
  if (diff === 1) return { score: 85, detail: "Você está levemente acima do nível pedido." };
  if (diff === -1) return { score: 65, detail: "Vaga um nível acima da sua senioridade estimada." };
  if (diff > 1) return { score: 55, detail: "Vaga abaixo da sua senioridade estimada." };
  return { score: 25, detail: "Vaga bem acima da sua senioridade estimada." };
}

function scoreEducation(snapshot: CandidateSnapshot, job: Job): { score: number; detail: string } {
  const text = normalize(job.description);
  const mentionsDegree = /(superior|graduacao|bacharel|tecnologo|ensino superior)/.test(text);
  if (!mentionsDegree) return { score: 85, detail: "A vaga não exige formação específica explicitamente." };
  if (!snapshot.education.length) return { score: 35, detail: "A vaga menciona formação superior e você não cadastrou formação." };
  const finished = snapshot.education.some((edu) => edu.endDate && edu.endDate <= new Date());
  return finished
    ? { score: 100, detail: "Você possui formação concluída compatível." }
    : { score: 75, detail: "Formação em andamento — geralmente aceita como cursando." };
}

function scoreLanguage(snapshot: CandidateSnapshot, job: Job): { score: number; detail: string } {
  const requirement = job.languageReq;
  if (!requirement) return { score: 90, detail: "Sem exigência de idioma declarada." };
  const [langName, level] = requirement.split(":").map((part) => part.trim());
  const owned = snapshot.languages.find((lang) => normalize(lang.name) === normalize(langName ?? ""));
  if (!owned) return { score: 20, detail: `A vaga pede ${requirement} e você não cadastrou esse idioma.` };
  const required = languageRank[(level ?? "INTERMEDIATE").toUpperCase()] ?? 2;
  const has = languageRank[owned.level] ?? 1;
  if (has >= required) return { score: 100, detail: `Seu ${owned.name} (${owned.level}) atende à exigência.` };
  return { score: 45, detail: `Seu ${owned.name} está abaixo do nível exigido (${level}).` };
}

function scoreKeywords(candidateText: string, job: Job): { score: number; detail: string; keywords: string[] } {
  const jobWords = new Set(
    normalize(job.description)
      .split(/[^a-z0-9+#.]+/)
      .filter((word) => word.length > 3),
  );
  const candidateWords = new Set(normalize(candidateText).split(/[^a-z0-9+#.]+/));
  const overlap = [...jobWords].filter((word) => candidateWords.has(word));
  const ratio = jobWords.size ? overlap.length / jobWords.size : 0;
  return {
    score: Math.min(100, Math.round(ratio * 220)),
    detail: `${overlap.length} termos da descrição aparecem no seu perfil.`,
    keywords: overlap.slice(0, 25),
  };
}

export function computeMatch(snapshot: CandidateSnapshot, job: Job): MatchBreakdown {
  const candidateSkills = candidateTechnologies(snapshot);
  const required = job.requiredSkills.length ? job.requiredSkills : job.technologies;
  const skills = scoreSkills(candidateSkills, required, job.desiredSkills);
  const location = scoreLocation(snapshot, job);
  const workMode = scoreWorkMode(snapshot, job);
  const salary = scoreSalary(snapshot, job);
  const seniority = scoreSeniority(snapshot, job);
  const education = scoreEducation(snapshot, job);
  const language = scoreLanguage(snapshot, job);

  const candidateText = [
    snapshot.profile?.summary ?? "",
    ...snapshot.experiences.map((exp) => `${exp.role} ${exp.description ?? ""} ${exp.responsibilities ?? ""} ${exp.technologies.join(" ")}`),
    ...snapshot.skills.map((skill) => skill.name),
  ].join(" ");
  const keywords = scoreKeywords(candidateText, job);

  const experienceYears = totalExperienceYears(snapshot.experiences);
  const experienceScore = Math.min(100, Math.round((experienceYears / 3) * 100));

  const dimensions: MatchDimension[] = [
    { key: "required", label: "Requisitos obrigatórios", score: Math.round(skills.requiredScore), weight: 0.24, detail: `${required.length - skills.missingRequired.length}/${required.length || 0} requisitos atendidos.` },
    { key: "desired", label: "Requisitos desejáveis", score: Math.round(skills.desiredScore), weight: 0.08, detail: `${job.desiredSkills.length - skills.missingDesired.length}/${job.desiredSkills.length || 0} desejáveis atendidos.` },
    { key: "experience", label: "Experiência", score: experienceScore, weight: 0.14, detail: `${experienceYears} anos somados de experiência cadastrada.` },
    { key: "seniority", label: "Senioridade", score: seniority.score, weight: 0.12, detail: seniority.detail },
    { key: "education", label: "Formação", score: education.score, weight: 0.08, detail: education.detail },
    { key: "location", label: "Localização", score: location.score, weight: 0.1, detail: location.detail },
    { key: "workMode", label: "Modalidade", score: workMode.score, weight: 0.06, detail: workMode.detail },
    { key: "salary", label: "Salário", score: salary.score, weight: 0.08, detail: salary.detail },
    { key: "language", label: "Idioma", score: language.score, weight: 0.05, detail: language.detail },
    { key: "keywords", label: "Palavras-chave", score: keywords.score, weight: 0.05, detail: keywords.detail },
  ];

  const weighted = dimensions.reduce((acc, dim) => acc + dim.score * dim.weight, 0);

  return {
    score: Math.max(0, Math.min(100, Math.round(weighted))),
    dimensions,
    matchedSkills: skills.matchedSkills,
    missingRequired: skills.missingRequired,
    missingDesired: skills.missingDesired,
    keywords: keywords.keywords,
  };
}

export function recommendationFor(breakdown: MatchBreakdown): Recommendation {
  const criticalGaps = breakdown.missingRequired.length;
  if (breakdown.score >= 85 && criticalGaps <= 1) return "HIGHLY_RECOMMENDED";
  if (breakdown.score >= 70) return "RECOMMENDED";
  if (breakdown.score >= 50) return "EVALUATE";
  return "LOW_FIT";
}

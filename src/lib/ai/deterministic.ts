import type { Job } from "@prisma/client";
import {
  candidateTechnologies,
  totalExperienceYears,
  type CandidateSnapshot,
} from "@/lib/candidate";
import { estimateCandidateSeniority, type MatchBreakdown } from "@/lib/match/engine";
import type {
  AdaptedResumeContent,
  AdvisorAnswer,
  AnswerEvaluation,
  AtsScore,
  GapAnalysis,
  GeneratedMessage,
  InterviewQuestionDraft,
  InterviewReport,
  JobAnalysis,
  MatchExplanation,
  ProfileAnalysis,
} from "@/lib/ai/types";

const TECH_DICTIONARY = [
  "javascript", "typescript", "python", "java", "c#", "php", "go", "ruby", "kotlin", "swift", "sql", "pl/sql",
  "react", "next.js", "angular", "vue", "node.js", "express", "spring", "django", "flask", "fastapi", "laravel", ".net",
  "postgresql", "mysql", "sql server", "oracle", "mongodb", "redis", "elasticsearch",
  "aws", "azure", "gcp", "docker", "kubernetes", "terraform", "linux", "git", "github", "gitlab", "jenkins", "ci/cd",
  "power bi", "excel", "tableau", "looker", "pandas", "numpy", "spark", "airflow", "etl",
  "scrum", "kanban", "agile", "itil", "jira", "confluence", "figma", "rest", "graphql", "api", "microservices",
];

const SENIORITY_WORDS: Record<string, string> = {
  estagio: "Estágio",
  estágio: "Estágio",
  junior: "Júnior",
  júnior: "Júnior",
  pleno: "Pleno",
  senior: "Sênior",
  sênior: "Sênior",
  especialista: "Especialista",
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function extractTechnologies(text: string): string[] {
  const haystack = normalize(text);
  return TECH_DICTIONARY.filter((tech) => haystack.includes(normalize(tech)));
}

function bulletsFrom(text: string): string[] {
  return text
    .split(/\n|•|·|\u2022|;|\r/)
    .map((line) => line.replace(/^[\s\-*–—]+/, "").trim())
    .filter((line) => line.length > 12);
}

function sectionLines(text: string, headings: string[]): string[] {
  const lines = text.split(/\n/);
  const collected: string[] = [];
  let capturing = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    const normalized = normalize(line);
    if (!line) continue;
    const isHeading = /[:：]$/.test(line) || line.length < 60;
    if (isHeading && headings.some((heading) => normalized.startsWith(normalize(heading)))) {
      capturing = true;
      continue;
    }
    if (capturing && isHeading && /[:：]$/.test(line)) break;
    if (capturing) {
      const cleaned = line.replace(/^[\s\-*–—•]+/, "").trim();
      if (cleaned.length > 3) collected.push(cleaned);
      if (collected.length >= 12) break;
    }
  }
  return collected;
}

export function analyzeJobDeterministic(job: Job): JobAnalysis {
  const text = `${job.title}\n${job.description}`;
  const technologies = [...new Set([...job.technologies.map((t) => t.toLowerCase()), ...extractTechnologies(text)])];
  const required = job.requiredSkills.length
    ? job.requiredSkills
    : sectionLines(job.description, ["requisitos", "requisitos obrigatórios", "o que esperamos", "pré-requisitos"]);
  const desired = job.desiredSkills.length
    ? job.desiredSkills
    : sectionLines(job.description, ["desejável", "diferenciais", "será um diferencial", "desejáveis"]);
  const responsibilities = sectionLines(job.description, ["responsabilidades", "atividades", "o que você vai fazer"]);
  const benefits = job.benefits.length ? job.benefits : sectionLines(job.description, ["benefícios", "oferecemos"]);

  const attention: string[] = [];
  if (!job.salaryMin && !job.salaryMax) attention.push("A vaga não divulga faixa salarial.");
  if (/ingles avancado|ingles fluente/.test(normalize(job.description))) attention.push("Exige inglês avançado ou fluente.");
  if (/disponibilidade para viagens/.test(normalize(job.description))) attention.push("Exige disponibilidade para viagens.");
  if (/pj\b/.test(normalize(job.description))) attention.push("Contratação possivelmente PJ — confirme o regime.");
  if (!required.length) attention.push("A descrição não lista requisitos de forma estruturada.");

  const seniorityWord = Object.keys(SENIORITY_WORDS).find((word) => normalize(job.title).includes(word));

  const summaryParts = [
    `${job.title} na ${job.company}`,
    job.location ? `em ${job.location}` : null,
    job.workMode ? `(${job.workMode.toLowerCase()})` : null,
  ].filter(Boolean);

  return {
    summary: `${summaryParts.join(" ")}. A descrição destaca ${technologies.slice(0, 6).join(", ") || "competências não estruturadas"}${responsibilities.length ? ` e ${responsibilities.length} responsabilidades listadas` : ""}.`,
    requiredSkills: required.slice(0, 12),
    desiredSkills: desired.slice(0, 10),
    technologies,
    responsibilities: responsibilities.slice(0, 10),
    benefits: benefits.slice(0, 10),
    attentionPoints: attention,
    seniorityGuess: seniorityWord ? SENIORITY_WORDS[seniorityWord] : job.seniority ?? null,
  };
}

export function analyzeProfileDeterministic(snapshot: CandidateSnapshot): ProfileAnalysis {
  const years = totalExperienceYears(snapshot.experiences);
  const level = estimateCandidateSeniority(snapshot);
  const levelLabel: Record<string, string> = {
    INTERN: "Estagiário / iniciante",
    JUNIOR: "Júnior",
    MID: "Pleno",
    SENIOR: "Sênior",
    LEAD: "Líder técnico",
    MANAGER: "Gestor",
  };

  const techs = candidateTechnologies(snapshot);
  const strongSkills = [...snapshot.skills].sort((a, b) => b.level - a.level).slice(0, 8).map((skill) => skill.name);

  const strengths: string[] = [];
  if (years >= 1) strengths.push(`${years} anos de experiência registrados em ${snapshot.experiences.length} posições.`);
  if (strongSkills.length) strengths.push(`Competências mais avançadas: ${strongSkills.slice(0, 4).join(", ")}.`);
  if (snapshot.certifications.length) strengths.push(`${snapshot.certifications.length} certificações cadastradas.`);
  if (snapshot.education.length) strengths.push(`Formação: ${snapshot.education[0]?.course} (${snapshot.education[0]?.institution}).`);
  if (snapshot.languages.some((lang) => ["ADVANCED", "FLUENT", "NATIVE"].includes(lang.level))) {
    strengths.push("Idioma adicional em nível avançado ou superior.");
  }

  const improvements: string[] = [];
  if (!snapshot.profile?.summary) improvements.push("Escreva um resumo profissional — ele é o primeiro filtro de recrutadores.");
  if (snapshot.experiences.some((exp) => !exp.achievements)) improvements.push("Adicione resultados mensuráveis às experiências que ainda não têm.");
  if (snapshot.skills.length < 8) improvements.push("Cadastre mais competências para melhorar o cálculo de compatibilidade.");
  if (!snapshot.languages.some((lang) => normalize(lang.name).includes("ingl"))) improvements.push("Registre seu nível de inglês — muitas vagas usam isso como corte.");
  if (!snapshot.profile?.githubUrl && !snapshot.profile?.portfolioUrl) improvements.push("Inclua GitHub ou portfólio com projetos reais.");

  const targetRole = snapshot.goal?.targetRole;
  const roles = [
    targetRole,
    ...(snapshot.goal?.alternativeRoles ?? []),
    ...snapshot.experiences.map((exp) => exp.role),
  ].filter((role): role is string => Boolean(role));
  const uniqueRoles = [...new Set(roles)].slice(0, 4);

  const adherenceBase = 55 + Math.min(30, techs.length * 2) + Math.min(10, years * 3);
  const recommendedRoles = uniqueRoles.map((role, index) => ({
    role,
    adherence: Math.max(35, Math.min(97, Math.round(adherenceBase - index * 6))),
    reason:
      index === 0
        ? "Cargo alinhado ao objetivo declarado e às competências cadastradas."
        : "Cargo próximo do seu histórico e do conjunto de tecnologias registradas.",
  }));

  const skillsToLearn = ["sql", "cloud", "inglês", "docker", "power bi"].filter((skill) => !techs.some((tech) => tech.includes(normalize(skill))));

  return {
    summary: snapshot.profile?.summary
      ? snapshot.profile.summary
      : `Profissional com ${years} anos de experiência registrada, atuando principalmente como ${snapshot.experiences[0]?.role ?? targetRole ?? "profissional de tecnologia"}, com domínio declarado em ${strongSkills.slice(0, 3).join(", ") || "competências ainda não cadastradas"}.`,
    strengths,
    improvements,
    topSkills: strongSkills,
    skillsToLearn: skillsToLearn.slice(0, 5),
    estimatedLevel: levelLabel[level] ?? level,
    recommendedRoles,
    recommendedAreas: [...new Set(snapshot.goal?.interestAreas ?? [])].slice(0, 5),
  };
}

export function explainMatchDeterministic(snapshot: CandidateSnapshot, job: Job, breakdown: MatchBreakdown): MatchExplanation {
  const strong = breakdown.dimensions.filter((dim) => dim.score >= 80);
  const weak = breakdown.dimensions.filter((dim) => dim.score < 60);

  return {
    whyYouFit: strong.map((dim) => `${dim.label}: ${dim.detail}`),
    whatIsMissing: [
      ...breakdown.missingRequired.map((skill) => `Requisito não atendido: ${skill}`),
      ...weak.map((dim) => `${dim.label}: ${dim.detail}`),
    ],
    criticalRequirements: (job.requiredSkills.length ? job.requiredSkills : job.technologies).slice(0, 10),
    niceToHave: job.desiredSkills.slice(0, 10),
    verdict:
      breakdown.score >= 85
        ? `Compatibilidade de ${breakdown.score}% com ${breakdown.missingRequired.length} requisito(s) em aberto. Vale a candidatura.`
        : breakdown.score >= 70
          ? `Compatibilidade de ${breakdown.score}%. Candidatura recomendada destacando ${breakdown.matchedSkills.slice(0, 3).join(", ") || "sua experiência"}.`
          : breakdown.score >= 50
            ? `Compatibilidade de ${breakdown.score}%. Avalie se consegue evidenciar os pontos em aberto antes de se candidatar.`
            : `Compatibilidade de ${breakdown.score}%. Aderência baixa: há requisitos centrais que seu perfil ainda não cobre.`,
  };
}

export function adaptResumeDeterministic(
  snapshot: CandidateSnapshot,
  job: Job | null,
  breakdown: MatchBreakdown | null,
): AdaptedResumeContent {
  const jobKeywords = job ? [...new Set([...job.technologies, ...job.requiredSkills, ...job.desiredSkills])] : [];
  const relevant = (values: string[]) =>
    values.filter((value) => jobKeywords.some((keyword) => normalize(value).includes(normalize(keyword)) || normalize(keyword).includes(normalize(value))));

  const experiences = [...snapshot.experiences]
    .map((exp) => {
      const matched = relevant(exp.technologies).length;
      return { exp, matched };
    })
    .sort((a, b) => b.matched - a.matched || b.exp.startDate.getTime() - a.exp.startDate.getTime())
    .map(({ exp }) => ({
      company: exp.company,
      role: exp.role,
      period: `${exp.startDate.toISOString().slice(0, 7)} — ${exp.endDate ? exp.endDate.toISOString().slice(0, 7) : "atual"}`,
      bullets: [
        ...bulletsFrom(exp.responsibilities ?? ""),
        ...bulletsFrom(exp.achievements ?? ""),
        ...(exp.description && !exp.responsibilities ? bulletsFrom(exp.description) : []),
      ].slice(0, 6),
      technologies: [...relevant(exp.technologies), ...exp.technologies.filter((tech) => !relevant(exp.technologies).includes(tech))],
    }));

  const skillsOrdered = [
    ...relevant(snapshot.skills.map((skill) => skill.name)),
    ...snapshot.skills.map((skill) => skill.name).filter((name) => !relevant([name]).length),
  ];

  const headline = job ? `${snapshot.goal?.targetRole ?? snapshot.experiences[0]?.role ?? "Profissional"} — foco em ${job.title}` : snapshot.goal?.targetRole ?? snapshot.experiences[0]?.role ?? "Perfil profissional";

  const summarySource = snapshot.profile?.summary ?? analyzeProfileDeterministic(snapshot).summary;
  const summary = job
    ? `${summarySource} Interesse específico na vaga de ${job.title} na ${job.company}, com aderência a ${(breakdown?.matchedSkills ?? relevant(candidateTechnologies(snapshot))).slice(0, 5).join(", ") || "requisitos descritos"}.`
    : summarySource;

  return {
    headline,
    summary,
    highlightedSkills: skillsOrdered.slice(0, 14),
    experiences,
    education: snapshot.education.map((edu) => ({
      course: `${edu.degree ? `${edu.degree} em ` : ""}${edu.course}`,
      institution: edu.institution,
      period: `${edu.startDate ? edu.startDate.toISOString().slice(0, 4) : "—"} — ${edu.endDate ? edu.endDate.toISOString().slice(0, 4) : "em andamento"}`,
    })),
    certifications: snapshot.certifications.map((cert) => `${cert.name}${cert.institution ? ` — ${cert.institution}` : ""}`),
    languages: snapshot.languages.map((lang) => `${lang.name}: ${lang.level}`),
    keywordsUsed: breakdown?.matchedSkills ?? relevant(candidateTechnologies(snapshot)),
    notes: breakdown?.missingRequired.length
      ? [`Requisitos da vaga que seu histórico não cobre e que não foram adicionados ao currículo: ${breakdown.missingRequired.join(", ")}.`]
      : [],
  };
}

export function computeAtsScore(content: AdaptedResumeContent, job: Job | null): AtsScore {
  const resumeText = normalize(
    [
      content.headline,
      content.summary,
      content.highlightedSkills.join(" "),
      content.experiences.map((exp) => `${exp.role} ${exp.company} ${exp.bullets.join(" ")} ${exp.technologies.join(" ")}`).join(" "),
      content.education.map((edu) => `${edu.course} ${edu.institution}`).join(" "),
      content.certifications.join(" "),
      content.languages.join(" "),
    ].join(" "),
  );

  const keywords = job ? [...new Set([...job.technologies, ...job.requiredSkills, ...job.desiredSkills])] : content.highlightedSkills;
  const matchedKeywords = keywords.filter((keyword) => resumeText.includes(normalize(keyword)));
  const keywordScore = keywords.length ? Math.round((matchedKeywords.length / keywords.length) * 100) : 70;

  const structureChecks = [
    Boolean(content.summary),
    content.experiences.length > 0,
    content.education.length > 0,
    content.highlightedSkills.length >= 5,
    content.experiences.every((exp) => exp.bullets.length > 0),
  ];
  const structureScore = Math.round((structureChecks.filter(Boolean).length / structureChecks.length) * 100);

  const bullets = content.experiences.flatMap((exp) => exp.bullets);
  const withNumbers = bullets.filter((bullet) => /\d/.test(bullet)).length;
  const experienceScore = bullets.length ? Math.min(100, Math.round(60 + (withNumbers / bullets.length) * 40)) : 30;

  const skillScore = Math.min(100, content.highlightedSkills.length * 8);
  const objectiveScore = content.summary.length > 220 ? 90 : content.summary.length > 120 ? 78 : 55;

  const dimensions = [
    { name: "Palavras-chave", score: keywordScore },
    { name: "Estrutura", score: structureScore },
    { name: "Experiência", score: experienceScore },
    { name: "Competências", score: skillScore },
    { name: "Objetivo", score: objectiveScore },
  ];

  const total = Math.round(dimensions.reduce((acc, dim) => acc + dim.score, 0) / dimensions.length);

  const recommendations: string[] = [];
  const missingKeywords = keywords.filter((keyword) => !matchedKeywords.includes(keyword)).slice(0, 5);
  for (const keyword of missingKeywords) {
    recommendations.push(`A vaga cita "${keyword}" e o currículo não. Inclua apenas se você realmente tem essa experiência.`);
  }
  if (experienceScore < 85) recommendations.push("Inclua resultados mensuráveis (percentuais, volumes, prazos) nas descrições de experiência.");
  if (objectiveScore < 80) recommendations.push("Amplie o resumo profissional para 3–4 linhas conectando seu histórico ao cargo alvo.");
  if (structureScore < 100) recommendations.push("Complete as seções vazias do currículo (formação, competências ou bullets de experiência).");

  return { total, dimensions, recommendations };
}

export function interviewQuestionsDeterministic(params: {
  role: string;
  type: string;
  seniority?: string | null;
  technologies: string[];
  askedCount: number;
  realisticMode: boolean;
  lastAnswerScore?: number;
}): InterviewQuestionDraft {
  const { role, type, technologies, askedCount, lastAnswerScore } = params;
  const tech = technologies[askedCount % Math.max(1, technologies.length)] ?? "as tecnologias do seu histórico";
  const difficulty: InterviewQuestionDraft["difficulty"] =
    askedCount < 2 ? "easy" : lastAnswerScore && lastAnswerScore >= 75 ? "hard" : "medium";

  const banks: Record<string, string[]> = {
    HR: [
      `Conte sua trajetória até chegar ao objetivo de atuar como ${role}.`,
      "Por que você está buscando uma nova oportunidade neste momento?",
      "Como você descreveria seu estilo de trabalho em equipe?",
      "Qual é a sua expectativa salarial e como chegou a esse número?",
      "Como você lida com prazos apertados e prioridades conflitantes?",
    ],
    TECHNICAL: [
      `Descreva um problema técnico que você resolveu usando ${tech}.`,
      `Como você garantiria qualidade e performance em uma solução com ${tech}?`,
      "Explique como você investiga um erro em produção, do alerta à causa raiz.",
      "Como você modelaria os dados de um sistema com usuários, pedidos e pagamentos?",
      `Quais limitações de ${tech} você já enfrentou e como contornou?`,
    ],
    BEHAVIORAL: [
      "Conte sobre um conflito em equipe e o que você fez.",
      "Descreva uma situação em que você errou. O que mudou depois?",
      "Conte um caso em que você precisou aprender algo novo rapidamente.",
      "Descreva uma entrega sua que gerou impacto mensurável.",
      "Como você reage a feedback crítico?",
    ],
    MANAGER: [
      `O que você entregaria nos primeiros 90 dias como ${role}?`,
      "Como você prioriza demandas quando tudo é urgente?",
      "Como você comunica riscos a stakeholders não técnicos?",
      "Que métricas você usaria para mostrar que seu trabalho gerou valor?",
      "Como você lida com uma decisão técnica com a qual discorda?",
    ],
  };

  const fullOrder = ["HR", "TECHNICAL", "BEHAVIORAL", "MANAGER"];
  const effectiveType = type === "FULL" ? fullOrder[askedCount % fullOrder.length] : type;
  const bank = banks[effectiveType] ?? banks.HR;
  const question = bank[Math.floor(askedCount / (type === "FULL" ? fullOrder.length : 1)) % bank.length];

  return { question, topic: effectiveType.toLowerCase(), difficulty };
}

export function evaluateAnswerDeterministic(question: string, answer: string): AnswerEvaluation {
  const words = answer.trim().split(/\s+/).filter(Boolean);
  const length = words.length;
  const sentences = answer.split(/[.!?]+/).filter((part) => part.trim().length > 3).length;
  const hasNumbers = /\d/.test(answer);
  const hasStar = /(situa|contexto|desafio|ação|acao|fiz|resultado|impacto|aprendi)/i.test(answer);
  const hasHedging = /(acho que|talvez|não sei|nao sei|mais ou menos)/i.test(answer);
  const questionTerms = normalize(question)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 4);
  const answerNormalized = normalize(answer);
  const overlap = questionTerms.filter((term) => answerNormalized.includes(term)).length;
  const relevance = questionTerms.length ? Math.min(100, 40 + (overlap / questionTerms.length) * 90) : 60;

  const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

  const clarity = clamp(45 + Math.min(35, sentences * 8) - (hasHedging ? 15 : 0) + (length > 40 ? 10 : 0));
  const objectivity = clamp(length < 25 ? 45 : length > 220 ? 55 : 90 - Math.abs(110 - length) * 0.2);
  const knowledge = clamp(40 + Math.min(35, extractTechnologies(answer).length * 12) + (hasNumbers ? 15 : 0));
  const confidence = clamp(70 - (hasHedging ? 25 : 0) + (hasNumbers ? 10 : 0) + (length > 60 ? 8 : 0));
  const structure = clamp((hasStar ? 75 : 50) + Math.min(20, sentences * 4));
  const communication = clamp((clarity + structure + objectivity) / 3);

  const feedbackParts: string[] = [];
  if (length < 25) feedbackParts.push("A resposta ficou curta: descreva contexto, ação e resultado.");
  if (length > 220) feedbackParts.push("A resposta ficou longa; reduza para 60–150 palavras mantendo o essencial.");
  if (!hasNumbers) feedbackParts.push("Inclua números concretos (tempo, volume, percentual) para dar peso ao relato.");
  if (!hasStar) feedbackParts.push("Estruture no formato STAR: situação, tarefa, ação e resultado.");
  if (hasHedging) feedbackParts.push('Evite expressões de insegurança como "acho que" e "não sei".');
  if (relevance < 60) feedbackParts.push("A resposta se distanciou do que foi perguntado — retome os termos da pergunta.");
  if (!feedbackParts.length) feedbackParts.push("Resposta objetiva, relevante e bem estruturada.");

  return {
    scores: { clarity, objectivity, knowledge, confidence, structure, relevance: clamp(relevance), communication },
    feedback: feedbackParts.join(" "),
  };
}

export function buildInterviewReport(evaluations: AnswerEvaluation[]): InterviewReport {
  if (!evaluations.length) {
    return {
      overall: 0,
      dimensions: [],
      recommendations: ["Nenhuma resposta registrada — não há dados suficientes para avaliar."],
      summary: "Entrevista encerrada sem respostas.",
    };
  }

  const keys: (keyof AnswerEvaluation["scores"])[] = [
    "communication",
    "knowledge",
    "objectivity",
    "structure",
    "confidence",
    "clarity",
    "relevance",
  ];
  const labels: Record<string, string> = {
    communication: "Comunicação",
    knowledge: "Conhecimento",
    objectivity: "Objetividade",
    structure: "Estrutura",
    confidence: "Segurança",
    clarity: "Clareza",
    relevance: "Relevância",
  };

  const dimensions = keys.map((key) => {
    const score = Math.round(evaluations.reduce((acc, evaluation) => acc + evaluation.scores[key], 0) / evaluations.length);
    return {
      dimension: labels[key],
      score,
      comment: score >= 80 ? "Ponto forte consistente nas respostas." : score >= 60 ? "Desempenho mediano, há espaço para refinar." : "Principal ponto a desenvolver.",
    };
  });

  const overall = Math.round(dimensions.reduce((acc, dim) => acc + dim.score, 0) / dimensions.length);
  const weakest = [...dimensions].sort((a, b) => a.score - b.score).slice(0, 3);

  return {
    overall,
    dimensions,
    recommendations: weakest.map((dim) => `Treine ${dim.dimension.toLowerCase()}: ${dim.score}/100 nesta simulação.`),
    summary: `Você respondeu ${evaluations.length} pergunta(s) com nota geral ${overall}/100. Estas notas medem a estrutura das respostas nesta simulação e não preveem resultado de processo seletivo real.`,
  };
}

export function gapAnalysisDeterministic(snapshot: CandidateSnapshot, jobs: Job[]): GapAnalysis {
  const targetRole = snapshot.goal?.targetRole ?? snapshot.experiences[0]?.role ?? "Objetivo não definido";
  const owned = candidateTechnologies(snapshot);

  const demand = new Map<string, number>();
  for (const job of jobs) {
    for (const skill of [...job.requiredSkills, ...job.technologies]) {
      const key = skill.toLowerCase();
      demand.set(key, (demand.get(key) ?? 0) + 1);
    }
  }

  const ranked = [...demand.entries()].sort((a, b) => b[1] - a[1]);
  const total = jobs.length || 1;

  const gaps = ranked
    .filter(([skill]) => !owned.some((tech) => tech.includes(skill) || skill.includes(tech)))
    .slice(0, 6)
    .map(([skill, count]) => {
      const required = Math.round((count / total) * 100);
      const priority: GapAnalysis["gaps"][number]["priority"] = required >= 60 ? "alta" : required >= 30 ? "média" : "baixa";
      return { skill, current: 0, required, priority };
    });

  const covered = ranked.filter(([skill]) => owned.some((tech) => tech.includes(skill) || skill.includes(tech)));
  const readiness = ranked.length ? Math.round((covered.length / ranked.length) * 100) : 0;

  const actions = gaps.map((gap) => ({
    title: `Desenvolver ${gap.skill}`,
    detail: `${gap.skill} aparece em ${gap.required}% das vagas analisadas para o seu radar.`,
    effort: gap.priority === "alta" ? "20–40h" : gap.priority === "média" ? "10–20h" : "5–10h",
    kind: (gap.priority === "alta" ? "curso" : "projeto") as GapAnalysis["actions"][number]["kind"],
  }));

  return { targetRole, readiness, gaps, actions };
}

export function advisorDeterministic(question: string, context: AdvisorContext): AdvisorAnswer {
  const q = normalize(question);
  const evidence = [
    `Perfil ${context.completeness}% completo.`,
    `${context.applications} candidaturas registradas, ${context.interviews} entrevistas, taxa de resposta ${context.responseRate}%.`,
    `Match médio das vagas do seu radar: ${context.averageMatch}%.`,
  ];

  if (/salario|salário|quanto ganhar|pagar/.test(q)) {
    return {
      answer: context.salaryEvidence,
      evidence,
      nextSteps: ["Compare a faixa das vagas do radar antes de responder pretensão salarial.", "Atualize salário mínimo e desejado em Meu Objetivo."],
    };
  }
  if (/entrevista/.test(q) && /nao|não|pouca|poucas/.test(q)) {
    return {
      answer: `Você registrou ${context.applications} candidaturas e ${context.interviews} entrevistas. ${
        context.completeness < 80 ? "Seu perfil ainda está incompleto, o que reduz a qualidade do match e do currículo gerado. " : ""
      }${context.lowMatchShare > 40 ? `${context.lowMatchShare}% das vagas às quais você se candidatou tinham match abaixo de 60% — priorizar vagas de maior aderência tende a elevar a taxa de resposta.` : "As vagas escolhidas têm aderência razoável; o gargalo provável está no currículo e na mensagem de contato."}`,
      evidence,
      nextSteps: ["Adapte o currículo por vaga antes de enviar.", "Priorize vagas com match ≥ 75%.", "Envie mensagem ao recrutador nas 48h seguintes."],
    };
  }
  if (/cargo|vaga.*procurar|qual area|área/.test(q)) {
    return {
      answer: `Com base nas suas competências e histórico, os cargos com maior aderência calculada são: ${context.topRoles.join(", ") || "ainda não há dados suficientes"}.`,
      evidence,
      nextSteps: ["Revise Meu Objetivo para refletir esses cargos.", "Rode o radar novamente após ajustar o objetivo."],
    };
  }
  if (/tecnologia|estudar|aprender/.test(q)) {
    return {
      answer: context.gapSkills.length
        ? `As lacunas mais frequentes entre seu perfil e as vagas do radar são: ${context.gapSkills.join(", ")}.`
        : "Não há dados suficientes: cadastre mais competências e importe vagas para o radar.",
      evidence,
      nextSteps: ["Abra Meu Desenvolvimento para ver o plano priorizado."],
    };
  }
  if (/curriculo|currículo/.test(q)) {
    return {
      answer: context.resumeEvidence,
      evidence,
      nextSteps: ["Gere uma versão adaptada para a vaga de maior match.", "Corrija os pontos apontados no ATS Score."],
    };
  }
  if (/acima do meu nivel|nível|senioridade/.test(q)) {
    return {
      answer: `Sua senioridade estimada é ${context.seniority}. ${context.aboveLevelShare}% das suas candidaturas foram para vagas acima desse nível.`,
      evidence,
      nextSteps: ["Equilibre o funil: mantenha ao menos metade das candidaturas no seu nível estimado."],
    };
  }

  return {
    answer: `Não tenho dados suficientes para responder isso com precisão. O que sei do seu histórico: ${evidence.join(" ")} Pergunte sobre cargos, salário, currículo, entrevistas ou tecnologias para uma resposta baseada nesses dados.`,
    evidence,
    nextSteps: ["Complete o perfil para respostas mais precisas."],
  };
}

export type AdvisorContext = {
  completeness: number;
  applications: number;
  interviews: number;
  responseRate: number;
  averageMatch: number;
  lowMatchShare: number;
  aboveLevelShare: number;
  seniority: string;
  topRoles: string[];
  gapSkills: string[];
  salaryEvidence: string;
  resumeEvidence: string;
};

export function coverLetterDeterministic(snapshot: CandidateSnapshot, job: Job, breakdown: MatchBreakdown | null): GeneratedMessage {
  const matched = (breakdown?.matchedSkills ?? []).slice(0, 4);
  const lastExperience = snapshot.experiences[0];
  const lines = [
    `${job.company} — candidatura para ${job.title}`,
    "",
    `Prezada equipe de recrutamento,`,
    "",
    `Escrevo para me candidatar à vaga de ${job.title}. ${
      lastExperience
        ? `Atuo como ${lastExperience.role} na ${lastExperience.company}, onde ${lastExperience.responsibilities ?? lastExperience.description ?? "trabalho com as responsabilidades cadastradas no meu perfil"}.`
        : "Estou em transição para a área e meu perfil está detalhado no currículo anexo."
    }`,
    "",
    matched.length
      ? `Entre os requisitos descritos, tenho experiência registrada em ${matched.join(", ")}.`
      : "Tenho interesse específico nos temas descritos na vaga e detalho meu histórico no currículo anexo.",
    lastExperience?.achievements ? `Resultado relevante do meu histórico: ${lastExperience.achievements}` : "",
    "",
    `Fico à disposição para uma conversa.`,
    "",
    snapshot.name,
    [snapshot.email, snapshot.profile?.phone, snapshot.profile?.linkedinUrl].filter(Boolean).join(" | "),
  ].filter((line) => line !== "");

  return { channel: "letter", subject: `Candidatura — ${job.title}`, body: lines.join("\n") };
}

export function recruiterMessageDeterministic(
  snapshot: CandidateSnapshot,
  job: Job,
  channel: GeneratedMessage["channel"],
): GeneratedMessage {
  const role = snapshot.experiences[0]?.role ?? snapshot.goal?.targetRole ?? "profissional de tecnologia";
  const skills = snapshot.skills.slice(0, 3).map((skill) => skill.name).join(", ");

  if (channel === "linkedin") {
    return {
      channel,
      body: `Olá! Sou ${snapshot.name}, ${role}. Vi a vaga de ${job.title} na ${job.company} e me candidatei. Tenho experiência registrada em ${skills || "tecnologias descritas no meu perfil"}. Se fizer sentido, posso enviar mais detalhes do meu histórico. Obrigado!`,
    };
  }
  if (channel === "whatsapp") {
    return {
      channel,
      body: `Olá! Aqui é ${snapshot.name}, candidato à vaga de ${job.title} na ${job.company}. Fico à disposição para falar sobre o processo quando for conveniente. Obrigado!`,
    };
  }
  return {
    channel: "email",
    subject: `Candidatura — ${job.title} (${snapshot.name})`,
    body: `Olá,\n\nSou ${snapshot.name}, ${role}, e me candidatei à vaga de ${job.title} na ${job.company}. Tenho experiência registrada em ${skills || "tecnologias descritas no meu perfil"} e anexo meu currículo para avaliação.\n\nFico à disposição para uma conversa.\n\n${snapshot.name}\n${[snapshot.email, snapshot.profile?.phone].filter(Boolean).join(" | ")}`,
  };
}

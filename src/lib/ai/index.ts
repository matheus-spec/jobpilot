import type { Job } from "@prisma/client";
import { z } from "zod";
import { candidateToPromptText, type CandidateSnapshot } from "@/lib/candidate";
import type { MatchBreakdown } from "@/lib/match/engine";
import {
  LLM_ERROR_NOTICE,
  NO_LLM_NOTICE,
  resolveProvider,
  type AiProvider,
  type ChatMessage,
} from "@/lib/ai/provider";
import {
  adaptResumeDeterministic,
  advisorDeterministic,
  analyzeJobDeterministic,
  analyzeProfileDeterministic,
  buildInterviewReport,
  computeAtsScore,
  coverLetterDeterministic,
  evaluateAnswerDeterministic,
  explainMatchDeterministic,
  gapAnalysisDeterministic,
  interviewQuestionsDeterministic,
  recruiterMessageDeterministic,
  type AdvisorContext,
} from "@/lib/ai/deterministic";
import type {
  AdaptedResumeContent,
  AdvisorAnswer,
  AiResult,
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

const GUARDRAILS = `Você é um assistente de carreira. Regras invioláveis:
- Nunca invente experiências, empresas, cargos, tecnologias, certificados, números ou resultados que não estejam nos dados fornecidos.
- Diferencie fatos (dados fornecidos) de estimativas e diga quando não há dados suficientes.
- Nunca prometa contratação nem garanta entrevista.
- Responda em português do Brasil, de forma objetiva e profissional.
- Responda SEMPRE com um único objeto JSON válido no formato pedido, sem texto fora do JSON.`;

function jobToPromptText(job: Job): string {
  return [
    `Cargo: ${job.title}`,
    `Empresa: ${job.company}`,
    `Local: ${job.location ?? "não informado"}`,
    `Modalidade: ${job.workMode ?? "não informada"}`,
    `Senioridade: ${job.seniority ?? "não informada"}`,
    `Faixa salarial: ${job.salaryMin ?? "?"} - ${job.salaryMax ?? "?"} ${job.currency}`,
    `Tecnologias marcadas: ${job.technologies.join(", ") || "—"}`,
    `Requisitos marcados: ${job.requiredSkills.join(", ") || "—"}`,
    `Desejáveis marcados: ${job.desiredSkills.join(", ") || "—"}`,
    `Descrição:\n${job.description}`,
  ].join("\n");
}

const profileAnalysisSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  topSkills: z.array(z.string()),
  skillsToLearn: z.array(z.string()),
  estimatedLevel: z.string(),
  recommendedRoles: z.array(z.object({ role: z.string(), adherence: z.number(), reason: z.string() })),
  recommendedAreas: z.array(z.string()),
});

const jobAnalysisSchema = z.object({
  summary: z.string(),
  requiredSkills: z.array(z.string()),
  desiredSkills: z.array(z.string()),
  technologies: z.array(z.string()),
  responsibilities: z.array(z.string()),
  benefits: z.array(z.string()),
  attentionPoints: z.array(z.string()),
  seniorityGuess: z.string().nullable(),
});

const matchExplanationSchema = z.object({
  whyYouFit: z.array(z.string()),
  whatIsMissing: z.array(z.string()),
  criticalRequirements: z.array(z.string()),
  niceToHave: z.array(z.string()),
  verdict: z.string(),
});

const adaptedResumeSchema = z.object({
  headline: z.string(),
  summary: z.string(),
  highlightedSkills: z.array(z.string()),
  experiences: z.array(
    z.object({
      company: z.string(),
      role: z.string(),
      period: z.string(),
      bullets: z.array(z.string()),
      technologies: z.array(z.string()),
    }),
  ),
  education: z.array(z.object({ course: z.string(), institution: z.string(), period: z.string() })),
  certifications: z.array(z.string()),
  languages: z.array(z.string()),
  keywordsUsed: z.array(z.string()),
  notes: z.array(z.string()),
});

const questionSchema = z.object({
  question: z.string(),
  topic: z.string(),
  difficulty: z.enum(["easy", "medium", "hard"]),
});

const evaluationSchema = z.object({
  scores: z.object({
    clarity: z.number(),
    objectivity: z.number(),
    knowledge: z.number(),
    confidence: z.number(),
    structure: z.number(),
    relevance: z.number(),
    communication: z.number(),
  }),
  feedback: z.string(),
  followUp: z.string().optional(),
});

const advisorSchema = z.object({
  answer: z.string(),
  evidence: z.array(z.string()),
  nextSteps: z.array(z.string()),
});

const messageSchema = z.object({
  subject: z.string().optional(),
  body: z.string(),
});

async function withLlm<T>(
  provider: AiProvider | null,
  messages: ChatMessage[],
  schema: z.ZodType<T>,
  fallback: () => T,
): Promise<AiResult<T>> {
  if (!provider) return { data: fallback(), origin: "deterministic", notice: NO_LLM_NOTICE };
  try {
    const raw = await provider.completeJson<unknown>(messages);
    const parsed = schema.parse(raw);
    return { data: parsed, origin: "llm", model: provider.model };
  } catch (error) {
    console.error("AI provider failed, falling back to deterministic analyzer", error);
    return { data: fallback(), origin: "deterministic", notice: LLM_ERROR_NOTICE };
  }
}

function userMessage(content: string): ChatMessage[] {
  return [
    { role: "system", content: GUARDRAILS },
    { role: "user", content },
  ];
}

export class ResumeAnalyzer {
  constructor(private provider: AiProvider | null) {}

  analyzeProfile(snapshot: CandidateSnapshot): Promise<AiResult<ProfileAnalysis>> {
    const prompt = `Analise o perfil profissional abaixo e produza JSON com as chaves: summary, strengths[], improvements[], topSkills[], skillsToLearn[], estimatedLevel, recommendedRoles[{role, adherence (0-100), reason}], recommendedAreas[].\n\n${candidateToPromptText(snapshot)}`;
    return withLlm(this.provider, userMessage(prompt), profileAnalysisSchema, () => analyzeProfileDeterministic(snapshot));
  }

  adaptResume(snapshot: CandidateSnapshot, job: Job | null, breakdown: MatchBreakdown | null): Promise<AiResult<AdaptedResumeContent>> {
    const prompt = `Reorganize o currículo do candidato para a vaga alvo. Use SOMENTE informações presentes nos dados do candidato: é proibido criar empresas, cargos, tecnologias, números ou resultados. Você pode reescrever frases, reordenar e destacar. Produza JSON com: headline, summary, highlightedSkills[], experiences[{company, role, period, bullets[], technologies[]}], education[{course, institution, period}], certifications[], languages[], keywordsUsed[], notes[] (use notes para requisitos da vaga que o candidato não possui).\n\nCANDIDATO:\n${candidateToPromptText(snapshot)}\n\nVAGA:\n${job ? jobToPromptText(job) : "Nenhuma vaga alvo — gere versão geral."}`;
    return withLlm(this.provider, userMessage(prompt), adaptedResumeSchema, () => adaptResumeDeterministic(snapshot, job, breakdown));
  }

  /** ATS scoring is always deterministic: it is a measurable check, not a generative task. */
  atsScore(content: AdaptedResumeContent, job: Job | null): AtsScore {
    return computeAtsScore(content, job);
  }
}

export class JobAnalyzer {
  constructor(private provider: AiProvider | null) {}

  analyze(job: Job): Promise<AiResult<JobAnalysis>> {
    const prompt = `Extraia a estrutura da vaga abaixo em JSON com: summary, requiredSkills[], desiredSkills[], technologies[], responsibilities[], benefits[], attentionPoints[], seniorityGuess (string ou null). Não invente requisitos que não estejam no texto.\n\n${jobToPromptText(job)}`;
    return withLlm(this.provider, userMessage(prompt), jobAnalysisSchema, () => analyzeJobDeterministic(job));
  }
}

export class JobMatcher {
  constructor(private provider: AiProvider | null) {}

  /** The score itself is deterministic; the LLM only explains it. */
  explain(snapshot: CandidateSnapshot, job: Job, breakdown: MatchBreakdown): Promise<AiResult<MatchExplanation>> {
    const prompt = `O motor de compatibilidade calculou ${breakdown.score}% para este candidato nesta vaga, com as dimensões: ${breakdown.dimensions
      .map((dim) => `${dim.label}=${dim.score}`)
      .join(", ")}. Requisitos não atendidos: ${breakdown.missingRequired.join(", ") || "nenhum"}.\nExplique o resultado em JSON com: whyYouFit[], whatIsMissing[], criticalRequirements[], niceToHave[], verdict. Baseie-se apenas nos dados.\n\nCANDIDATO:\n${candidateToPromptText(snapshot)}\n\nVAGA:\n${jobToPromptText(job)}`;
    return withLlm(this.provider, userMessage(prompt), matchExplanationSchema, () => explainMatchDeterministic(snapshot, job, breakdown));
  }
}

export class InterviewAgent {
  constructor(private provider: AiProvider | null) {}

  nextQuestion(params: {
    role: string;
    company?: string | null;
    type: string;
    seniority?: string | null;
    realisticMode: boolean;
    technologies: string[];
    previous: { question: string; answer: string; score?: number }[];
  }): Promise<AiResult<InterviewQuestionDraft>> {
    const history = params.previous
      .map((item, index) => `P${index + 1}: ${item.question}\nR${index + 1}: ${item.answer}`)
      .join("\n\n");
    const prompt = `Você conduz uma entrevista simulada do tipo ${params.type} para a vaga de ${params.role}${
      params.company ? ` na ${params.company}` : ""
    }. ${params.realisticMode ? "Modo realista: sem dicas, aumente a dificuldade progressivamente e adapte-se às respostas anteriores." : "Modo treino: perguntas claras e progressivas."} Faça UMA pergunta por vez.\nHistórico:\n${history || "(primeira pergunta)"}\n\nResponda JSON: {question, topic, difficulty: "easy"|"medium"|"hard"}.`;
    return withLlm(this.provider, userMessage(prompt), questionSchema, () =>
      interviewQuestionsDeterministic({
        role: params.role,
        type: params.type,
        seniority: params.seniority,
        technologies: params.technologies,
        askedCount: params.previous.length,
        realisticMode: params.realisticMode,
        lastAnswerScore: params.previous.at(-1)?.score,
      }),
    );
  }

  evaluate(question: string, answer: string): Promise<AiResult<AnswerEvaluation>> {
    const prompt = `Avalie a resposta do candidato à pergunta de entrevista. Notas de 0 a 100 para clarity, objectivity, knowledge, confidence, structure, relevance, communication. Seja rigoroso e justifique em feedback (2-3 frases). JSON: {scores:{...}, feedback, followUp?}.\n\nPERGUNTA: ${question}\n\nRESPOSTA: ${answer}`;
    return withLlm(this.provider, userMessage(prompt), evaluationSchema, () => evaluateAnswerDeterministic(question, answer));
  }

  /** Aggregation of per-answer scores is arithmetic, so it stays deterministic. */
  report(evaluations: AnswerEvaluation[]): InterviewReport {
    return buildInterviewReport(evaluations);
  }
}

export class CareerAdvisor {
  constructor(private provider: AiProvider | null) {}

  ask(question: string, snapshot: CandidateSnapshot, context: AdvisorContext): Promise<AiResult<AdvisorAnswer>> {
    const prompt = `Responda a pergunta do usuário sobre a carreira dele usando apenas os dados reais abaixo. Se faltar dado, diga explicitamente. JSON: {answer, evidence[], nextSteps[]}.\n\nPERGUNTA: ${question}\n\nMÉTRICAS:\n${JSON.stringify(context, null, 1)}\n\nPERFIL:\n${candidateToPromptText(snapshot)}`;
    return withLlm(this.provider, userMessage(prompt), advisorSchema, () => advisorDeterministic(question, context));
  }
}

export class CareerGapAnalyzer {
  /** Gap detection compares real profile data against real job demand — deterministic by design. */
  analyze(snapshot: CandidateSnapshot, jobs: Job[]): GapAnalysis {
    return gapAnalysisDeterministic(snapshot, jobs);
  }
}

export class MessageGenerator {
  constructor(private provider: AiProvider | null) {}

  coverLetter(snapshot: CandidateSnapshot, job: Job, breakdown: MatchBreakdown | null): Promise<AiResult<GeneratedMessage>> {
    const prompt = `Escreva uma carta de apresentação profissional em português para a vaga abaixo, usando somente fatos do perfil. Máximo 250 palavras. JSON: {subject, body}.\n\nCANDIDATO:\n${candidateToPromptText(snapshot)}\n\nVAGA:\n${jobToPromptText(job)}`;
    return this.generate(prompt, "letter", () => coverLetterDeterministic(snapshot, job, breakdown));
  }

  recruiterMessage(snapshot: CandidateSnapshot, job: Job, channel: GeneratedMessage["channel"]): Promise<AiResult<GeneratedMessage>> {
    const limits: Record<string, string> = {
      linkedin: "Máximo 60 palavras, tom cordial e direto, sem formalidade excessiva.",
      email: "Máximo 150 palavras, com assunto.",
      whatsapp: "Máximo 45 palavras, tom profissional e leve.",
      letter: "Máximo 250 palavras.",
    };
    const prompt = `Escreva uma mensagem para recrutador no canal ${channel}. ${limits[channel]} Use somente fatos do perfil. JSON: {subject?, body}.\n\nCANDIDATO:\n${candidateToPromptText(snapshot)}\n\nVAGA:\n${jobToPromptText(job)}`;
    return this.generate(prompt, channel, () => recruiterMessageDeterministic(snapshot, job, channel));
  }

  private async generate(
    prompt: string,
    channel: GeneratedMessage["channel"],
    fallback: () => GeneratedMessage,
  ): Promise<AiResult<GeneratedMessage>> {
    const result = await withLlm(this.provider, userMessage(prompt), messageSchema, () => {
      const generated = fallback();
      return { subject: generated.subject, body: generated.body };
    });
    return { ...result, data: { ...result.data, channel } };
  }
}

export class AIService {
  readonly resumeAnalyzer: ResumeAnalyzer;
  readonly jobAnalyzer: JobAnalyzer;
  readonly jobMatcher: JobMatcher;
  readonly interviewAgent: InterviewAgent;
  readonly careerAdvisor: CareerAdvisor;
  readonly gapAnalyzer: CareerGapAnalyzer;
  readonly messageGenerator: MessageGenerator;
  readonly provider: AiProvider | null;

  constructor(provider: AiProvider | null = resolveProvider()) {
    this.provider = provider;
    this.resumeAnalyzer = new ResumeAnalyzer(provider);
    this.jobAnalyzer = new JobAnalyzer(provider);
    this.jobMatcher = new JobMatcher(provider);
    this.interviewAgent = new InterviewAgent(provider);
    this.careerAdvisor = new CareerAdvisor(provider);
    this.gapAnalyzer = new CareerGapAnalyzer();
    this.messageGenerator = new MessageGenerator(provider);
  }
}

let cached: AIService | null = null;

export function getAiService(): AIService {
  if (!cached) cached = new AIService();
  return cached;
}

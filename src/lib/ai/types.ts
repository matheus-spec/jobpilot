export type AiOrigin = "llm" | "deterministic";

export type AiResult<T> = {
  data: T;
  origin: AiOrigin;
  model?: string;
  /** Present when the LLM was requested but unavailable, so the UI can be transparent about it. */
  notice?: string;
};

export type ProfileAnalysis = {
  summary: string;
  strengths: string[];
  improvements: string[];
  topSkills: string[];
  skillsToLearn: string[];
  estimatedLevel: string;
  recommendedRoles: { role: string; adherence: number; reason: string }[];
  recommendedAreas: string[];
};

export type JobAnalysis = {
  summary: string;
  requiredSkills: string[];
  desiredSkills: string[];
  technologies: string[];
  responsibilities: string[];
  benefits: string[];
  attentionPoints: string[];
  seniorityGuess: string | null;
};

export type MatchExplanation = {
  whyYouFit: string[];
  whatIsMissing: string[];
  criticalRequirements: string[];
  niceToHave: string[];
  verdict: string;
};

export type AdaptedResumeContent = {
  headline: string;
  summary: string;
  highlightedSkills: string[];
  experiences: {
    company: string;
    role: string;
    period: string;
    bullets: string[];
    technologies: string[];
  }[];
  education: { course: string; institution: string; period: string }[];
  certifications: string[];
  languages: string[];
  keywordsUsed: string[];
  notes: string[];
};

export type AtsScore = {
  total: number;
  dimensions: { name: string; score: number }[];
  recommendations: string[];
};

export type InterviewQuestionDraft = {
  question: string;
  topic: string;
  difficulty: "easy" | "medium" | "hard";
};

export type AnswerEvaluation = {
  scores: {
    clarity: number;
    objectivity: number;
    knowledge: number;
    confidence: number;
    structure: number;
    relevance: number;
    communication: number;
  };
  feedback: string;
  followUp?: string;
};

export type InterviewReport = {
  overall: number;
  dimensions: { dimension: string; score: number; comment: string }[];
  recommendations: string[];
  summary: string;
};

export type AdvisorAnswer = {
  answer: string;
  evidence: string[];
  nextSteps: string[];
};

export type GapAnalysis = {
  targetRole: string;
  readiness: number;
  gaps: { skill: string; current: number; required: number; priority: "alta" | "média" | "baixa" }[];
  actions: { title: string; detail: string; effort: string; kind: "curso" | "projeto" | "exercício" | "prática" }[];
};

export type GeneratedMessage = {
  subject?: string;
  body: string;
  channel: "linkedin" | "email" | "whatsapp" | "letter";
};

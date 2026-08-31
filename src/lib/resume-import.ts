import { z } from "zod";
import { resolveProvider } from "@/lib/ai/provider";

export const extractedResumeSchema = z.object({
  name: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  linkedinUrl: z.string().nullable().optional(),
  githubUrl: z.string().nullable().optional(),
  summary: z.string().nullable().optional(),
  experiences: z
    .array(
      z.object({
        company: z.string(),
        role: z.string(),
        startDate: z.string().nullable().optional(),
        endDate: z.string().nullable().optional(),
        description: z.string().nullable().optional(),
        technologies: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  education: z
    .array(
      z.object({
        course: z.string(),
        institution: z.string(),
        degree: z.string().nullable().optional(),
        endDate: z.string().nullable().optional(),
      }),
    )
    .default([]),
  skills: z.array(z.string()).default([]),
  certifications: z.array(z.string()).default([]),
  languages: z.array(z.object({ name: z.string(), level: z.string() })).default([]),
});

export type ExtractedResume = z.infer<typeof extractedResumeSchema>;

const TECH_DICTIONARY = [
  "javascript", "typescript", "python", "java", "c#", "php", "go", "ruby", "sql", "html", "css",
  "react", "next.js", "angular", "vue", "node.js", "spring", "django", "flask", "laravel", ".net",
  "postgresql", "mysql", "sql server", "oracle", "mongodb", "redis",
  "aws", "azure", "gcp", "docker", "kubernetes", "linux", "git", "power bi", "excel", "pandas",
  "scrum", "kanban", "itil", "jira", "figma", "rest", "graphql",
];

export async function extractTextFromFile(file: File): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf")) {
    const { default: pdfParse } = (await import("pdf-parse/lib/pdf-parse.js")) as {
      default: (data: Buffer) => Promise<{ text: string }>;
    };
    const parsed = await pdfParse(buffer);
    return parsed.text;
  }

  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }

  if (name.endsWith(".txt") || name.endsWith(".md")) return buffer.toString("utf8");

  throw new Error("Formato não suportado. Envie PDF, DOCX ou TXT.");
}

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function sectionOf(text: string, headings: string[], stopHeadings: string[]): string[] {
  const lines = text.split(/\r?\n/);
  const result: string[] = [];
  let capturing = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const normalized = normalize(line);
    if (headings.some((heading) => normalized.startsWith(normalize(heading)))) {
      capturing = true;
      continue;
    }
    if (capturing && stopHeadings.some((heading) => normalized.startsWith(normalize(heading)))) break;
    if (capturing) result.push(line);
  }
  return result;
}

const ALL_HEADINGS = [
  "experiencia", "experiências", "experiencias", "formacao", "formação", "educacao", "educação",
  "competencias", "competências", "habilidades", "skills", "certificacoes", "certificações",
  "cursos", "idiomas", "resumo", "objetivo", "contato",
];

/** Deterministic extraction — used as the base and as fallback when no LLM is configured. */
export function parseResumeText(text: string): ExtractedResume {
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? null;
  const phone = text.match(/(\(?\d{2}\)?\s?)?9?\d{4}[-\s]?\d{4}/)?.[0] ?? null;
  const linkedin = text.match(/https?:\/\/(www\.)?linkedin\.com\/[\w\-/]+/i)?.[0] ?? null;
  const github = text.match(/https?:\/\/(www\.)?github\.com\/[\w\-/]+/i)?.[0] ?? null;
  const firstLine = text.split(/\r?\n/).map((line) => line.trim()).find((line) => line.length > 2) ?? null;

  const normalized = normalize(text);
  const skills = TECH_DICTIONARY.filter((tech) => normalized.includes(normalize(tech)));

  const experienceLines = sectionOf(text, ["experiência", "experiencia", "experiências profissionais"], ALL_HEADINGS.filter((h) => !h.startsWith("experi")));
  const experiences = experienceLines
    .map((line) => {
      const match = line.match(/^(.+?)\s+[-–—|@]\s+(.+?)(?:\s+\((.+)\))?$/);
      if (!match) return null;
      return {
        role: match[1].trim(),
        company: match[2].trim(),
        startDate: match[3]?.split(/[-–—]/)[0]?.trim() ?? null,
        endDate: match[3]?.split(/[-–—]/)[1]?.trim() ?? null,
        description: null,
        technologies: TECH_DICTIONARY.filter((tech) => normalize(line).includes(normalize(tech))),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const educationLines = sectionOf(text, ["formação", "formacao", "educação", "educacao"], ALL_HEADINGS.filter((h) => !h.startsWith("forma") && !h.startsWith("educa")));
  const education = educationLines
    .map((line) => {
      const match = line.match(/^(.+?)\s+[-–—|@]\s+(.+)$/);
      if (!match) return null;
      return { course: match[1].trim(), institution: match[2].trim(), degree: null, endDate: null };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const languageLines = sectionOf(text, ["idiomas"], ALL_HEADINGS.filter((h) => h !== "idiomas"));
  const languages = languageLines
    .map((line) => {
      const match = line.match(/^(.+?)\s*[-–—:]\s*(.+)$/);
      return match ? { name: match[1].trim(), level: match[2].trim() } : null;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const certifications = sectionOf(text, ["certificações", "certificacoes", "cursos"], ALL_HEADINGS.filter((h) => !h.startsWith("cert") && h !== "cursos"));
  const summaryLines = sectionOf(text, ["resumo", "objetivo", "perfil"], ALL_HEADINGS.filter((h) => !["resumo", "objetivo"].includes(h)));

  return {
    name: firstLine,
    email,
    phone,
    city: null,
    linkedinUrl: linkedin,
    githubUrl: github,
    summary: summaryLines.slice(0, 5).join(" ") || null,
    experiences,
    education,
    skills,
    certifications: certifications.slice(0, 10),
    languages,
  };
}

export async function extractResume(text: string): Promise<{ data: ExtractedResume; origin: "llm" | "deterministic"; notice?: string }> {
  const provider = resolveProvider();
  const fallback = parseResumeText(text);
  if (!provider) {
    return {
      data: fallback,
      origin: "deterministic",
      notice: "Extração feita pelo parser local (sem provedor de IA configurado). Revise e corrija antes de salvar.",
    };
  }

  try {
    const raw = await provider.completeJson<unknown>([
      {
        role: "system",
        content:
          "Você extrai dados estruturados de currículos. Nunca invente informações que não estejam no texto. Responda apenas com JSON válido.",
      },
      {
        role: "user",
        content: `Extraia deste currículo o JSON com as chaves: name, email, phone, city, linkedinUrl, githubUrl, summary, experiences[{company, role, startDate (YYYY-MM), endDate, description, technologies[]}], education[{course, institution, degree, endDate}], skills[], certifications[], languages[{name, level}].\n\nCURRÍCULO:\n${text.slice(0, 12000)}`,
      },
    ]);
    return { data: extractedResumeSchema.parse(raw), origin: "llm" };
  } catch (error) {
    console.error("Resume extraction via LLM failed", error);
    return { data: fallback, origin: "deterministic", notice: "O provedor de IA falhou; usamos o parser local. Revise antes de salvar." };
  }
}

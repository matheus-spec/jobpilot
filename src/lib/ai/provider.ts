import OpenAI from "openai";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export interface AiProvider {
  readonly name: string;
  readonly model: string;
  completeJson<T>(messages: ChatMessage[]): Promise<T>;
  completeText(messages: ChatMessage[]): Promise<string>;
}

export class OpenAiProvider implements AiProvider {
  readonly name = "openai";
  readonly model: string;
  private client: OpenAI;

  constructor(apiKey: string, model: string, baseURL?: string) {
    this.model = model;
    this.client = new OpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) });
  }

  async completeJson<T>(messages: ChatMessage[]): Promise<T> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages,
      temperature: 0.2,
      response_format: { type: "json_object" },
    });
    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("Empty response from AI provider");
    return JSON.parse(content) as T;
  }

  async completeText(messages: ChatMessage[]): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages,
      temperature: 0.4,
    });
    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("Empty response from AI provider");
    return content;
  }
}

/**
 * Resolves the configured LLM provider. Returns null when no credentials are
 * configured, so callers fall back to the deterministic analyzers.
 */
export function resolveProvider(): AiProvider | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  const baseUrl = process.env.OPENAI_BASE_URL?.trim() || undefined;
  return new OpenAiProvider(apiKey, model, baseUrl);
}

export function isLlmConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export const NO_LLM_NOTICE =
  "Nenhum provedor de IA configurado (OPENAI_API_KEY). Resultado gerado pelo analisador determinístico local a partir dos seus dados reais.";

export const LLM_ERROR_NOTICE =
  "O provedor de IA falhou nesta requisição. Resultado gerado pelo analisador determinístico local.";

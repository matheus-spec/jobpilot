"use client";

import { useState, useTransition } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { askAdvisorAction } from "@/app/actions/advisor";
import { Button, Card, CardSubtitle, CardTitle, Textarea } from "@/components/ui";

type Turn = { question: string; answer: string; evidence: string[]; nextSteps: string[]; notice?: string };

const SUGGESTIONS = [
  "Quais cargos eu deveria buscar?",
  "Por que não estou recebendo entrevistas?",
  "O que falta no meu perfil?",
  "Qual tecnologia devo aprender primeiro?",
  "Meu currículo está adequado?",
  "Estou pedindo o salário certo?",
];

export function AdvisorChat({ initialTurns }: { initialTurns: Turn[] }) {
  const [turns, setTurns] = useState<Turn[]>(initialTurns);
  const [question, setQuestion] = useState("");
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();

  function ask(value: string) {
    if (!value.trim()) return;
    startTransition(async () => {
      const result = await askAdvisorAction(value, conversationId);
      if (result.error || !result.answer) {
        toast.error(result.error ?? "Não foi possível responder agora.");
        return;
      }
      setTurns((current) => [
        ...current,
        {
          question: value,
          answer: result.answer!.answer,
          evidence: result.answer!.evidence,
          nextSteps: result.answer!.nextSteps,
          notice: result.notice,
        },
      ]);
      setConversationId(result.conversationId);
      setQuestion("");
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <Button key={suggestion} type="button" size="sm" variant="outline" disabled={pending} onClick={() => ask(suggestion)}>
            {suggestion}
          </Button>
        ))}
      </div>

      {turns.map((turn, index) => (
        <Card key={`${turn.question}-${index}`} className="space-y-2">
          <CardTitle>{turn.question}</CardTitle>
          {turn.notice ? <p className="rounded-lg bg-warn/10 px-3 py-2 text-[11px] text-warn">{turn.notice}</p> : null}
          <p className="text-sm">{turn.answer}</p>
          {turn.evidence.length ? (
            <div>
              <p className="text-[11px] font-medium text-content-muted">Base de dados usada</p>
              <ul className="mt-1 space-y-0.5 text-[11px] text-content-muted">
                {turn.evidence.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {turn.nextSteps.length ? (
            <div>
              <p className="text-[11px] font-medium text-accent">Próximos passos</p>
              <ul className="mt-1 space-y-0.5 text-[11px] text-content-muted">
                {turn.nextSteps.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      ))}

      <Card className="space-y-2">
        <Textarea
          rows={3}
          value={question}
          disabled={pending}
          placeholder="Pergunte algo sobre a sua estratégia de busca de emprego."
          onChange={(event) => setQuestion(event.target.value)}
        />
        <div className="flex items-center justify-between">
          <CardSubtitle>As respostas usam apenas os seus dados registrados no JobPilot.</CardSubtitle>
          <Button type="button" disabled={pending} onClick={() => ask(question)}>
            <Send className="h-4 w-4" /> {pending ? "Pensando..." : "Perguntar"}
          </Button>
        </div>
      </Card>
    </div>
  );
}

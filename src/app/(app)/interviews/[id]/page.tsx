import Link from "next/link";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { answerQuestionAction, deleteInterviewAction, finishInterviewAction } from "@/app/actions/interviews";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { FinishInterviewButton } from "@/app/(app)/interviews/[id]/finish-button";
import { Badge, Button, Card, CardSubtitle, CardTitle, ProgressBar, ScoreRing, SectionTitle, Textarea } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import type { AnswerEvaluation } from "@/lib/ai/types";

const dimensionLabels: Record<string, string> = {
  clarity: "Clareza",
  objectivity: "Objetividade",
  knowledge: "Conhecimento",
  confidence: "Confiança",
  structure: "Estrutura",
  relevance: "Relevância",
  communication: "Comunicação",
};

export default async function InterviewDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const interview = await prisma.interview.findFirst({
    where: { id, userId: user.id },
    include: { questions: { include: { answer: true }, orderBy: { order: "asc" } }, scores: true, application: { include: { job: true } } },
  });
  if (!interview) notFound();

  const pending = interview.questions.find((question) => !question.answer);
  const overall = interview.scores.length
    ? Math.round(interview.scores.reduce((sum, score) => sum + score.score, 0) / interview.scores.length)
    : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-5">
        <header className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <SectionTitle>{interview.role}</SectionTitle>
            <Badge tone={interview.status === "COMPLETED" ? "accent" : "warn"}>
              {interview.status === "COMPLETED" ? "Concluída" : "Em andamento"}
            </Badge>
            {interview.realisticMode ? <Badge>Modo realista</Badge> : null}
          </div>
          <p className="text-sm text-content-muted">
            {interview.type} · {interview.company ?? "empresa não informada"} · iniciada em {formatDate(interview.startedAt)}
            {interview.application ? (
              <>
                {" · "}
                <Link href={`/applications/${interview.application.id}`} className="hover:text-accent">
                  candidatura {interview.application.job.title}
                </Link>
              </>
            ) : null}
          </p>
        </header>

        {interview.questions.map((question) => {
          const evaluation = question.answer?.evaluation as (AnswerEvaluation & { notice?: string }) | null;
          return (
            <Card key={question.id} className="space-y-3">
              <div>
                <CardTitle>
                  Pergunta {question.order}
                  {question.topic ? ` · ${question.topic}` : ""}
                  {question.difficulty ? ` · ${question.difficulty}` : ""}
                </CardTitle>
                <p className="mt-1 text-sm">{question.question}</p>
              </div>

              {question.answer ? (
                <div className="space-y-2">
                  <p className="whitespace-pre-line rounded-lg bg-surface-3 p-3 text-xs">{question.answer.content}</p>
                  {evaluation ? (
                    <div className="space-y-1">
                      {evaluation.notice ? <p className="text-[11px] text-warn">{evaluation.notice}</p> : null}
                      <div className="grid gap-1 md:grid-cols-2">
                        {Object.entries(evaluation.scores).map(([key, value]) => (
                          <div key={key}>
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-content-muted">{dimensionLabels[key] ?? key}</span>
                              <span>{value}</span>
                            </div>
                            <ProgressBar value={value} />
                          </div>
                        ))}
                      </div>
                      <p className="pt-1 text-xs text-content-muted">{evaluation.feedback}</p>
                      {evaluation.followUp ? <p className="text-xs text-accent">Follow-up sugerido: {evaluation.followUp}</p> : null}
                    </div>
                  ) : null}
                </div>
              ) : interview.status === "IN_PROGRESS" && pending?.id === question.id ? (
                <ActionForm action={answerQuestionAction} className="space-y-2">
                  <input type="hidden" name="questionId" value={question.id} />
                  <Textarea name="content" rows={6} required placeholder="Responda como responderia na entrevista real." />
                  <SubmitButton>Enviar resposta</SubmitButton>
                </ActionForm>
              ) : (
                <CardSubtitle>Sem resposta.</CardSubtitle>
              )}
            </Card>
          );
        })}
      </div>

      <div className="space-y-3">
        <Card className="space-y-3">
          <CardTitle>Relatório</CardTitle>
          {overall !== null ? (
            <>
              <ScoreRing value={overall} label="geral" />
              {interview.scores.map((score) => (
                <div key={score.id}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-content-muted">{dimensionLabels[score.dimension] ?? score.dimension}</span>
                    <span>{score.score}</span>
                  </div>
                  <ProgressBar value={score.score} />
                  {score.comment ? <p className="text-[10px] text-content-muted">{score.comment}</p> : null}
                </div>
              ))}
              {interview.summary ? <p className="text-xs text-content-muted">{interview.summary}</p> : null}
            </>
          ) : (
            <CardSubtitle>Finalize a entrevista para gerar o relatório consolidado.</CardSubtitle>
          )}
          {interview.status === "IN_PROGRESS" ? <FinishInterviewButton interviewId={interview.id} action={finishInterviewAction} /> : null}
        </Card>

        <form action={deleteInterviewAction}>
          <input type="hidden" name="id" value={interview.id} />
          <Button type="submit" variant="danger" size="sm">
            <Trash2 className="h-3.5 w-3.5" /> Excluir simulação
          </Button>
        </form>
      </div>
    </div>
  );
}

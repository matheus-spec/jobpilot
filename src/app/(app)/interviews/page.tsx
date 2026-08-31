import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge, Card, CardSubtitle, CardTitle, EmptyState, LinkButton, SectionTitle } from "@/components/ui";
import { formatDate } from "@/lib/utils";

const typeLabels: Record<string, string> = {
  HR: "RH",
  TECHNICAL: "Técnica",
  BEHAVIORAL: "Comportamental",
  MANAGER: "Com gestor",
  FULL: "Completa",
};

export default async function InterviewsPage() {
  const user = await requireUser();
  const interviews = await prisma.interview.findMany({
    where: { userId: user.id },
    include: { scores: true, questions: { include: { answer: true } } },
    orderBy: { startedAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionTitle>Entrevistas</SectionTitle>
          <p className="text-sm text-content-muted">Simulações com perguntas sequenciais e avaliação por dimensão.</p>
        </div>
        <LinkButton href="/interviews/new">Nova simulação</LinkButton>
      </header>

      {interviews.length === 0 ? (
        <EmptyState
          icon={<MessagesSquare className="h-6 w-6" />}
          title="Nenhuma simulação realizada"
          description="Escolha o tipo de entrevista e pratique respondendo perguntas geradas a partir do seu perfil e da vaga."
          action={<LinkButton href="/interviews/new">Começar simulação</LinkButton>}
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {interviews.map((interview) => {
            const answered = interview.questions.filter((question) => question.answer).length;
            const overall = interview.scores.length
              ? Math.round(interview.scores.reduce((sum, score) => sum + score.score, 0) / interview.scores.length)
              : null;
            return (
              <li key={interview.id}>
                <Link href={`/interviews/${interview.id}`}>
                  <Card className="space-y-2 transition-colors hover:border-accent/50">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle>{interview.role}</CardTitle>
                      <Badge tone={interview.status === "COMPLETED" ? "accent" : "warn"}>
                        {interview.status === "COMPLETED" ? "Concluída" : "Em andamento"}
                      </Badge>
                    </div>
                    <CardSubtitle>
                      {typeLabels[interview.type]} · {interview.company ?? "empresa não informada"} · {formatDate(interview.startedAt)}
                    </CardSubtitle>
                    <p className="text-xs text-content-muted">
                      {answered} resposta(s){interview.realisticMode ? " · modo realista" : ""}
                      {overall !== null ? ` · nota geral ${overall}/100` : ""}
                    </p>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

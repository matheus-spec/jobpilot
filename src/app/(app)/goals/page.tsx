import { Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { deleteGoalAction, saveGoalItemAction } from "@/app/actions/insights";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { ProgressControl } from "@/app/(app)/goals/progress-control";
import { Card, CardSubtitle, CardTitle, EmptyState, Field, Input, ProgressBar, SectionTitle, Select } from "@/components/ui";
import { formatDate } from "@/lib/utils";

function monthBounds(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export default async function GoalsPage() {
  const user = await requireUser();
  const goals = await prisma.goal.findMany({ where: { userId: user.id }, orderBy: { periodEnd: "asc" } });
  const bounds = monthBounds();

  return (
    <div className="space-y-6">
      <header>
        <SectionTitle>Metas</SectionTitle>
        <p className="text-sm text-content-muted">Defina metas mensais e acompanhe o progresso da sua busca por emprego.</p>
      </header>

      <Card className="space-y-3">
        <CardTitle>Nova meta</CardTitle>
        <ActionForm action={saveGoalItemAction} resetOnSuccess className="grid gap-3 md:grid-cols-5">
          <Field label="Título" className="md:col-span-2">
            <Input name="title" required placeholder="Enviar candidaturas de alta aderência" />
          </Field>
          <Field label="Métrica">
            <Select name="metric" defaultValue="applications">
              <option value="applications">Candidaturas enviadas</option>
              <option value="interviews">Simulações de entrevista</option>
              <option value="jobs">Vagas analisadas</option>
              <option value="study">Horas de estudo</option>
            </Select>
          </Field>
          <Field label="Alvo">
            <Input name="target" type="number" min={1} defaultValue={10} required />
          </Field>
          <Field label="Início">
            <Input name="periodStart" type="date" defaultValue={bounds.start} required />
          </Field>
          <Field label="Fim">
            <Input name="periodEnd" type="date" defaultValue={bounds.end} required />
          </Field>
          <div className="md:col-span-5">
            <SubmitButton>Criar meta</SubmitButton>
          </div>
        </ActionForm>
      </Card>

      {goals.length === 0 ? (
        <EmptyState title="Nenhuma meta definida" description="Metas ajudam a manter constância — comece com uma meta mensal simples." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {goals.map((goal) => {
            const percent = Math.min(100, Math.round((goal.progress / goal.target) * 100));
            return (
              <li key={goal.id}>
                <Card className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle>{goal.title}</CardTitle>
                      <CardSubtitle>
                        {goal.metric} · {formatDate(goal.periodStart)} → {formatDate(goal.periodEnd)}
                      </CardSubtitle>
                    </div>
                    <form action={deleteGoalAction}>
                      <input type="hidden" name="id" value={goal.id} />
                      <button type="submit" aria-label="Excluir meta" className="text-content-muted hover:text-danger">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </form>
                  </div>
                  <ProgressBar value={percent} tone={percent >= 100 ? "accent" : percent >= 50 ? "warn" : "danger"} />
                  <div className="flex items-center justify-between text-xs text-content-muted">
                    <span>
                      {goal.progress} de {goal.target} ({percent}%)
                    </span>
                    <ProgressControl goalId={goal.id} progress={goal.progress} />
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

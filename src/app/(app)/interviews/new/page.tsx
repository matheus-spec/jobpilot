import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadCandidate } from "@/lib/candidate";
import { startInterviewAction } from "@/app/actions/interviews";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { Card, CardSubtitle, CardTitle, Field, Input, SectionTitle, Select } from "@/components/ui";

export default async function NewInterviewPage({ searchParams }: { searchParams: Promise<{ application?: string }> }) {
  const user = await requireUser();
  const { application: applicationId } = await searchParams;

  const application = applicationId
    ? await prisma.application.findFirst({ where: { id: applicationId, userId: user.id }, include: { job: true } })
    : null;
  const snapshot = await loadCandidate(user.id);
  const defaultRole = application?.job.title ?? snapshot.goal?.targetRole ?? snapshot.profile?.headline ?? "";

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <SectionTitle>Nova simulação de entrevista</SectionTitle>
        <p className="text-sm text-content-muted">
          As perguntas são geradas uma a uma e se adaptam às suas respostas. Você responde por texto e recebe avaliação por dimensão.
        </p>
      </header>

      <Card className="space-y-4">
        <CardTitle>Configuração</CardTitle>
        <ActionForm action={startInterviewAction} className="grid gap-3 md:grid-cols-2">
          {application ? <input type="hidden" name="applicationId" value={application.id} /> : null}
          <Field label="Cargo">
            <Input name="role" required defaultValue={defaultRole} />
          </Field>
          <Field label="Empresa (opcional)">
            <Input name="company" defaultValue={application?.job.company ?? ""} />
          </Field>
          <Field label="Tipo de entrevista">
            <Select name="type" defaultValue="HR">
              <option value="HR">RH</option>
              <option value="TECHNICAL">Técnica</option>
              <option value="BEHAVIORAL">Comportamental</option>
              <option value="MANAGER">Com gestor</option>
              <option value="FULL">Completa</option>
            </Select>
          </Field>
          <Field label="Senioridade">
            <Select name="seniority" defaultValue="">
              <option value="">Estimar pelo meu perfil</option>
              <option value="INTERN">Estágio</option>
              <option value="JUNIOR">Júnior</option>
              <option value="MID">Pleno</option>
              <option value="SENIOR">Sênior</option>
              <option value="LEAD">Líder</option>
              <option value="MANAGER">Gestor</option>
            </Select>
          </Field>
          <Field label="Agendar para (opcional)">
            <Input name="scheduledAt" type="date" />
          </Field>
          <label className="flex items-end gap-2 pb-2 text-xs text-content-muted">
            <input type="checkbox" name="realisticMode" className="h-4 w-4 accent-[var(--accent)]" />
            Modo realista (sem dicas, dificuldade progressiva)
          </label>
          <div className="md:col-span-2">
            <SubmitButton>Iniciar entrevista</SubmitButton>
          </div>
        </ActionForm>
        <CardSubtitle>
          A avaliação considera clareza, objetividade, conhecimento, confiança, estrutura, relevância e comunicação.
        </CardSubtitle>
      </Card>
    </div>
  );
}

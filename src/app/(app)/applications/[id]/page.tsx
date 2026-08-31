import Link from "next/link";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  addApplicationEventAction,
  deleteApplicationAction,
  updateApplicationAction,
} from "@/app/actions/applications";
import { applicationStatuses } from "@/lib/application-status";
import { StatusSelect } from "@/app/(app)/applications/status-select";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { Badge, Button, Card, CardSubtitle, CardTitle, Field, Input, LinkButton, SectionTitle, Select, Textarea } from "@/components/ui";
import { formatCurrency, formatDate } from "@/lib/utils";

function dateValue(value?: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

export default async function ApplicationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const application = await prisma.application.findFirst({
    where: { id, userId: user.id },
    include: {
      job: true,
      resume: true,
      coverLetter: true,
      interviews: { orderBy: { startedAt: "desc" } },
      events: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!application) notFound();

  const [resumes, letters] = await Promise.all([
    prisma.resume.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" } }),
    prisma.coverLetter.findMany({ where: { userId: user.id, jobId: application.jobId }, orderBy: { createdAt: "desc" } }),
  ]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-5">
        <header className="space-y-1">
          <SectionTitle>{application.job.title}</SectionTitle>
          <p className="text-sm text-content-muted">
            {application.job.company} · {application.job.location ?? "local não informado"}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Badge>{applicationStatuses.find((item) => item.value === application.status)?.label}</Badge>
            <LinkButton href={`/jobs/${application.jobId}`} variant="ghost" size="sm">
              Ver vaga
            </LinkButton>
            <LinkButton href={`/interviews/new?application=${application.id}`} variant="secondary" size="sm">
              Simular entrevista
            </LinkButton>
          </div>
        </header>

        <Card className="space-y-3">
          <CardTitle>Dados do processo</CardTitle>
          <ActionForm action={updateApplicationAction} className="grid gap-3 md:grid-cols-2">
            <input type="hidden" name="id" value={application.id} />
            <Field label="Data de envio">
              <Input name="appliedAt" type="date" defaultValue={dateValue(application.appliedAt)} />
            </Field>
            <Field label="Próxima ação em">
              <Input name="nextActionAt" type="date" defaultValue={dateValue(application.nextActionAt)} />
            </Field>
            <Field label="Contato">
              <Input name="contactName" defaultValue={application.contactName ?? ""} />
            </Field>
            <Field label="E-mail do contato">
              <Input name="contactEmail" type="email" defaultValue={application.contactEmail ?? ""} />
            </Field>
            <Field label="Salário oferecido">
              <Input name="salaryOffered" type="number" min={0} defaultValue={application.salaryOffered ?? ""} />
            </Field>
            <Field label="Currículo usado">
              <Select name="resumeId" defaultValue={application.resumeId ?? ""}>
                <option value="">Nenhum</option>
                {resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Carta/mensagem usada" className="md:col-span-2">
              <Select name="coverLetterId" defaultValue={application.coverLetterId ?? ""}>
                <option value="">Nenhuma</option>
                {letters.map((letter) => (
                  <option key={letter.id} value={letter.id}>
                    {letter.title} ({letter.channel})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Notas pessoais" className="md:col-span-2">
              <Textarea name="notes" rows={3} defaultValue={application.notes ?? ""} />
            </Field>
            <Field label="Feedback recebido" className="md:col-span-2">
              <Textarea name="feedback" rows={3} defaultValue={application.feedback ?? ""} />
            </Field>
            <div className="md:col-span-2">
              <SubmitButton>Salvar candidatura</SubmitButton>
            </div>
          </ActionForm>
        </Card>

        {application.coverLetter ? (
          <Card className="space-y-2">
            <CardTitle>{application.coverLetter.title}</CardTitle>
            <p className="whitespace-pre-line text-xs text-content-muted">{application.coverLetter.body}</p>
          </Card>
        ) : null}

        <Card className="space-y-3">
          <CardTitle>Histórico</CardTitle>
          <ActionForm action={addApplicationEventAction} resetOnSuccess className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
            <input type="hidden" name="applicationId" value={application.id} />
            <Input name="title" placeholder="Ex.: recrutador respondeu por e-mail" required />
            <Input name="detail" placeholder="Detalhe (opcional)" />
            <SubmitButton size="sm" variant="secondary">
              Registrar
            </SubmitButton>
          </ActionForm>
          <ul className="space-y-2">
            {application.events.map((event) => (
              <li key={event.id} className="rounded-lg border border-border-subtle p-2.5">
                <p className="text-xs font-medium">{event.title}</p>
                {event.detail ? <p className="text-[11px] text-content-muted">{event.detail}</p> : null}
                <p className="text-[10px] text-content-muted">{formatDate(event.createdAt)}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="space-y-3">
        <Card className="space-y-2">
          <CardTitle>Status</CardTitle>
          <StatusSelect applicationId={application.id} status={application.status} />
          <CardSubtitle>Cada mudança de status é registrada no histórico.</CardSubtitle>
        </Card>

        <Card className="space-y-2">
          <CardTitle>Entrevistas</CardTitle>
          {application.interviews.length ? (
            <ul className="space-y-1">
              {application.interviews.map((interview) => (
                <li key={interview.id}>
                  <Link href={`/interviews/${interview.id}`} className="text-xs text-content-muted hover:text-accent">
                    • {interview.type} — {interview.status} ({formatDate(interview.startedAt)})
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <CardSubtitle>Nenhuma simulação vinculada.</CardSubtitle>
          )}
        </Card>

        {application.salaryOffered ? (
          <Card>
            <CardTitle>Proposta</CardTitle>
            <p className="text-sm text-accent">{formatCurrency(application.salaryOffered)}</p>
          </Card>
        ) : null}

        <form action={deleteApplicationAction}>
          <input type="hidden" name="id" value={application.id} />
          <Button type="submit" variant="danger" size="sm">
            <Trash2 className="h-3.5 w-3.5" /> Excluir candidatura
          </Button>
        </form>
      </div>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { deleteResumeAction, renameResumeAction, setPrimaryResumeAction } from "@/app/actions/resumes";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { ResumeEditor } from "@/app/(app)/resumes/[id]/resume-editor";
import { Badge, Button, Card, CardSubtitle, CardTitle, Field, Input, ProgressBar, SectionTitle } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import type { AdaptedResumeContent, AtsScore } from "@/lib/ai/types";

export default async function ResumeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { id } = await params;
  const { version } = await searchParams;
  const user = await requireUser();

  const resume = await prisma.resume.findFirst({
    where: { id, userId: user.id },
    include: { versions: { orderBy: { version: "desc" }, include: { targetJob: true } } },
  });
  if (!resume) notFound();

  const selected = version ? resume.versions.find((item) => String(item.version) === version) : resume.versions[0];
  const content = (selected?.content as unknown as (AdaptedResumeContent & { notice?: string })) ?? null;
  const ats = (selected?.atsScore as unknown as AtsScore) ?? null;

  async function makePrimary() {
    "use server";
    await setPrimaryResumeAction(id);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-5">
        <header className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <SectionTitle>{resume.name}</SectionTitle>
            {resume.isPrimary ? <Badge tone="accent">Principal</Badge> : null}
          </div>
          <p className="text-sm text-content-muted">
            {resume.versions.length} versão(ões) · atualizado em {formatDate(resume.updatedAt)}
          </p>
        </header>

        {content ? (
          <>
            {content.notice ? <p className="rounded-lg bg-warn/10 px-3 py-2 text-[11px] text-warn">{content.notice}</p> : null}
            <Card className="space-y-3">
              <CardTitle>Pré-visualização</CardTitle>
              <div className="space-y-3 text-sm">
                <p className="font-medium">{content.headline}</p>
                <p className="text-content-muted">{content.summary}</p>
                <div className="flex flex-wrap gap-1">
                  {content.highlightedSkills.map((skill) => (
                    <Badge key={skill}>{skill}</Badge>
                  ))}
                </div>
                {content.experiences.map((experience) => (
                  <div key={`${experience.company}-${experience.role}`}>
                    <p className="text-xs font-medium">
                      {experience.role} — {experience.company} <span className="text-content-muted">({experience.period})</span>
                    </p>
                    <ul className="mt-1 space-y-0.5 text-xs text-content-muted">
                      {experience.bullets.map((bullet) => (
                        <li key={bullet}>• {bullet}</li>
                      ))}
                    </ul>
                  </div>
                ))}
                {content.education.length ? (
                  <div>
                    <p className="text-xs font-medium">Formação</p>
                    <ul className="mt-1 space-y-0.5 text-xs text-content-muted">
                      {content.education.map((education) => (
                        <li key={education.course}>
                          • {education.course} — {education.institution} {education.period ? `(${education.period})` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {content.notes.length ? (
                  <div>
                    <p className="text-xs font-medium text-warn">Observações (não entram no currículo)</p>
                    <ul className="mt-1 space-y-0.5 text-xs text-warn">
                      {content.notes.map((note) => (
                        <li key={note}>• {note}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </Card>

            <ResumeEditor resumeId={resume.id} content={content} targetJobId={selected?.targetJobId ?? null} />
          </>
        ) : (
          <Card>
            <CardSubtitle>Este currículo ainda não tem versões. Adapte-o para uma vaga no Radar para gerar a primeira.</CardSubtitle>
          </Card>
        )}
      </div>

      <div className="space-y-3">
        {ats ? (
          <Card className="space-y-2">
            <CardTitle>Score ATS: {ats.total}/100</CardTitle>
            <ProgressBar value={ats.total} tone={ats.total >= 75 ? "accent" : ats.total >= 50 ? "warn" : "danger"} />
            {ats.dimensions.map((criterion) => (
              <div key={criterion.name}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-content-muted">{criterion.name}</span>
                  <span>{criterion.score}%</span>
                </div>
                <ProgressBar value={criterion.score} />
              </div>
            ))}
            {ats.recommendations.length ? (
              <ul className="space-y-0.5 pt-1 text-[11px] text-content-muted">
                {ats.recommendations.map((recommendation) => (
                  <li key={recommendation}>• {recommendation}</li>
                ))}
              </ul>
            ) : null}
          </Card>
        ) : null}

        <Card className="space-y-2">
          <CardTitle>Versões</CardTitle>
          <ul className="space-y-1">
            {resume.versions.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/resumes/${resume.id}?version=${item.version}`}
                  className={`block rounded-lg px-2 py-1.5 text-xs ${item.id === selected?.id ? "bg-accent-soft text-accent" : "hover:bg-surface-3"}`}
                >
                  v{item.version} — {item.label ?? "sem rótulo"}
                  <span className="block text-[10px] text-content-muted">
                    {formatDate(item.createdAt)} · origem: {item.generatedBy}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-3">
          <CardTitle>Gerenciar</CardTitle>
          <ActionForm action={renameResumeAction} className="space-y-2">
            <input type="hidden" name="resumeId" value={resume.id} />
            <Field label="Renomear">
              <Input name="name" defaultValue={resume.name} />
            </Field>
            <SubmitButton size="sm" variant="secondary">
              Salvar nome
            </SubmitButton>
          </ActionForm>
          {!resume.isPrimary ? (
            <form action={makePrimary}>
              <Button type="submit" size="sm" variant="outline">
                Definir como principal
              </Button>
            </form>
          ) : null}
          <form action={deleteResumeAction}>
            <input type="hidden" name="resumeId" value={resume.id} />
            <Button type="submit" size="sm" variant="danger">
              <Trash2 className="h-3.5 w-3.5" /> Excluir currículo
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}

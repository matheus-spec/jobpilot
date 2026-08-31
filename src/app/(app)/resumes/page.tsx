import Link from "next/link";
import { FileText } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createResumeAction } from "@/app/actions/resumes";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { ImportPanel } from "@/app/(app)/resumes/import-panel";
import { Badge, Card, CardSubtitle, CardTitle, EmptyState, Field, Input, SectionTitle } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import type { AtsScore } from "@/lib/ai/types";

export default async function ResumesPage() {
  const user = await requireUser();
  const resumes = await prisma.resume.findMany({
    where: { userId: user.id },
    include: { versions: { orderBy: { version: "desc" }, take: 1, include: { targetJob: true } }, _count: { select: { versions: true } } },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <header>
        <SectionTitle>Currículos</SectionTitle>
        <p className="text-sm text-content-muted">
          Mantenha versões diferentes por cargo. A adaptação por vaga só reorganiza e prioriza o que já existe no seu perfil.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <CardTitle>Criar currículo a partir do perfil</CardTitle>
          <ActionForm action={createResumeAction} className="flex items-end gap-2">
            <Field label="Nome do currículo" className="flex-1">
              <Input name="name" required placeholder="Currículo — Suporte Técnico" />
            </Field>
            <SubmitButton>Criar</SubmitButton>
          </ActionForm>
        </Card>
        <ImportPanel />
      </div>

      {resumes.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="Nenhum currículo criado"
          description="Crie um currículo a partir do seu perfil ou importe um arquivo existente."
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {resumes.map((resume) => {
            const latest = resume.versions[0];
            const ats = latest?.atsScore as AtsScore | null;
            return (
              <li key={resume.id}>
                <Link href={`/resumes/${resume.id}`}>
                  <Card className="space-y-2 transition-colors hover:border-accent/50">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle>{resume.name}</CardTitle>
                      {resume.isPrimary ? <Badge tone="accent">Principal</Badge> : null}
                    </div>
                    <CardSubtitle>
                      {resume._count.versions} versão(ões) · atualizado em {formatDate(resume.updatedAt)}
                    </CardSubtitle>
                    {latest?.targetJob ? (
                      <p className="text-xs text-content-muted">
                        Última versão adaptada para {latest.targetJob.title} — {latest.targetJob.company}
                      </p>
                    ) : null}
                    {ats ? <Badge tone={ats.total >= 75 ? "accent" : ats.total >= 50 ? "warn" : "danger"}>ATS {ats.total}/100</Badge> : null}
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

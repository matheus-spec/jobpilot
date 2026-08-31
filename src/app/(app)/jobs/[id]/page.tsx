import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadCandidate } from "@/lib/candidate";
import { computeMatch, recommendationFor, recommendationLabels, type MatchBreakdown } from "@/lib/match/engine";
import { createApplicationFromJobAction } from "@/app/actions/jobs";
import { jobVisibilityFilter } from "@/lib/jobs";
import { JobActions } from "@/app/(app)/jobs/[id]/job-actions";
import { Badge, Button, Card, CardSubtitle, CardTitle, ProgressBar, ScoreRing, SectionTitle } from "@/components/ui";
import { formatDate, formatSalaryRange } from "@/lib/utils";
import type { JobAnalysis, MatchExplanation } from "@/lib/ai/types";

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const job = await prisma.job.findFirst({
    where: { id, ...jobVisibilityFilter(user.id) },
    include: {
      source: true,
      matches: { where: { userId: user.id } },
      applications: { where: { userId: user.id } },
      feedback: { where: { userId: user.id } },
    },
  });
  if (!job) notFound();

  const snapshot = await loadCandidate(user.id);
  const storedMatch = job.matches[0] ?? null;
  const breakdown: MatchBreakdown = (storedMatch?.breakdown as unknown as MatchBreakdown) ?? computeMatch(snapshot, job);
  const recommendation = (storedMatch?.recommendation as keyof typeof recommendationLabels) ?? recommendationFor(breakdown);
  const analysis = job.aiAnalysis as (JobAnalysis & { origin?: string; notice?: string }) | null;
  const reasoning = storedMatch?.reasoning as (MatchExplanation & { origin?: string; notice?: string }) | null;
  const application = job.applications[0] ?? null;

  async function addApplication() {
    "use server";
    await createApplicationFromJobAction(id);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <SectionTitle>{job.title}</SectionTitle>
            {job.isDemo ? <Badge tone="warn">DEMO DATA</Badge> : null}
            <Badge tone={recommendationLabels[recommendation].tone}>{recommendationLabels[recommendation].label}</Badge>
          </div>
          <p className="text-sm text-content-muted">
            {job.company} · {job.location ?? "local não informado"} · {job.workMode?.toLowerCase() ?? "modalidade não informada"} ·{" "}
            {job.seniority?.toLowerCase() ?? "senioridade não informada"}
          </p>
          <p className="text-sm text-content-muted">
            {formatSalaryRange(job.salaryMin, job.salaryMax, job.currency)} · publicada em {formatDate(job.publishedAt)} ·{" "}
            {job.source ? `fonte: ${job.source.name}` : "cadastro manual"}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {job.url ? (
              <Link
                href={job.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-1.5 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Abrir vaga original
              </Link>
            ) : null}
            {application ? (
              <Link href={`/applications/${application.id}`} className="rounded-lg bg-surface-3 px-3 py-1.5 text-xs">
                Ver candidatura ({application.status})
              </Link>
            ) : (
              <form action={addApplication}>
                <Button type="submit" size="sm">
                  Adicionar candidatura
                </Button>
              </form>
            )}
          </div>
        </header>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <ScoreRing value={breakdown.score} label="match" size={92} />
            <div className="min-w-0 flex-1 space-y-2">
              {breakdown.dimensions.map((dimension) => (
                <div key={dimension.key}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-content-muted">{dimension.label}</span>
                    <span>{dimension.score}%</span>
                  </div>
                  <ProgressBar value={dimension.score} tone={dimension.score >= 70 ? "accent" : dimension.score >= 45 ? "warn" : "danger"} />
                  <p className="mt-0.5 text-[10px] text-content-muted">{dimension.detail}</p>
                </div>
              ))}
            </div>
          </div>
          {!storedMatch ? (
            <p className="rounded-lg bg-warn/10 px-3 py-2 text-[11px] text-warn">
              Este match foi calculado agora e ainda não está salvo. Use &quot;Analisar vaga com IA&quot; para salvar e gerar as explicações.
            </p>
          ) : null}
        </Card>

        <Card className="space-y-3">
          <CardTitle>Análise IA da vaga</CardTitle>
          {analysis ? (
            <div className="space-y-3 text-sm">
              {analysis.notice ? <p className="rounded-lg bg-warn/10 px-3 py-2 text-[11px] text-warn">{analysis.notice}</p> : null}
              <p>{analysis.summary}</p>
              <AnalysisList title="Requisitos obrigatórios" items={analysis.requiredSkills} />
              <AnalysisList title="Requisitos desejáveis" items={analysis.desiredSkills} />
              <AnalysisList title="Responsabilidades" items={analysis.responsibilities} />
              <AnalysisList title="Benefícios" items={analysis.benefits} />
              <AnalysisList title="Pontos de atenção" items={analysis.attentionPoints} tone="warn" />
              {analysis.technologies.length ? (
                <div className="flex flex-wrap gap-1">
                  {analysis.technologies.map((tech) => (
                    <Badge key={tech} tone="accent">
                      {tech}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <CardSubtitle>Ainda não analisada. Use o botão &quot;Analisar vaga com IA&quot;.</CardSubtitle>
          )}
        </Card>

        <Card className="space-y-3">
          <CardTitle>Recomendação IA</CardTitle>
          {reasoning ? (
            <div className="space-y-3 text-sm">
              {reasoning.notice ? <p className="rounded-lg bg-warn/10 px-3 py-2 text-[11px] text-warn">{reasoning.notice}</p> : null}
              <p className="font-medium">{reasoning.verdict}</p>
              <AnalysisList title="Por que você combina?" items={reasoning.whyYouFit} />
              <AnalysisList title="O que está faltando?" items={reasoning.whatIsMissing} tone="warn" />
              <AnalysisList title="Requisitos críticos" items={reasoning.criticalRequirements} />
              <AnalysisList title="Desejáveis" items={reasoning.niceToHave} />
            </div>
          ) : (
            <CardSubtitle>Rode a análise para receber a explicação do match e a recomendação de candidatura.</CardSubtitle>
          )}
        </Card>

        <Card className="space-y-2">
          <CardTitle>Descrição original</CardTitle>
          <p className="whitespace-pre-line text-sm text-content-muted">{job.description}</p>
        </Card>
      </div>

      <div className="space-y-3">
        <JobActions jobId={job.id} isFavorite={Boolean(storedMatch?.favorite)} />
        {job.feedback.length ? (
          <Card className="space-y-1">
            <CardTitle>Seu feedback</CardTitle>
            {job.feedback.map((item) => (
              <p key={item.id} className="text-xs text-content-muted">
                • {item.signal}
              </p>
            ))}
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function AnalysisList({ title, items, tone }: { title: string; items: string[]; tone?: "warn" }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="text-xs font-medium text-content-muted">{title}</p>
      <ul className={`mt-1 space-y-1 text-xs ${tone === "warn" ? "text-warn" : "text-content-muted"}`}>
        {items.map((item) => (
          <li key={item}>• {item}</li>
        ))}
      </ul>
    </div>
  );
}

import Link from "next/link";
import { Compass, Star } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recomputeMatchesAction } from "@/app/actions/jobs";
import { jobVisibilityFilter } from "@/lib/jobs";
import { recommendationLabels, type Recommendation } from "@/lib/match/engine";
import { AddJobDialog } from "@/app/(app)/jobs/add-job-dialog";
import { RecomputeButton } from "@/app/(app)/jobs/recompute-button";
import { Badge, Card, EmptyState, Field, Input, LinkButton, ScoreRing, SectionTitle, Select } from "@/components/ui";
import { formatSalaryRange, relativeDays } from "@/lib/utils";

type SearchParams = Promise<{ q?: string; mode?: string; min?: string; sort?: string; favorites?: string }>;

export default async function JobsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const params = await searchParams;
  const minScore = Number(params.min ?? 0) || 0;

  const where: Prisma.JobWhereInput = {
    ...jobVisibilityFilter(user.id),
    ...(params.q
      ? {
          OR: [
            { title: { contains: params.q, mode: "insensitive" } },
            { company: { contains: params.q, mode: "insensitive" } },
            { description: { contains: params.q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(params.mode ? { workMode: params.mode as never } : {}),
  };

  const jobs = await prisma.job.findMany({
    where,
    include: {
      matches: { where: { userId: user.id } },
      source: true,
      applications: { where: { userId: user.id }, select: { id: true, status: true } },
    },
    orderBy: params.sort === "recent" ? { publishedAt: "desc" } : { collectedAt: "desc" },
    take: 100,
  });

  const rows = jobs
    .map((job) => ({ job, match: job.matches[0] ?? null }))
    .filter(({ match }) => (minScore ? (match?.score ?? 0) >= minScore : true))
    .filter(({ match }) => (params.favorites === "1" ? match?.favorite : true))
    .sort((a, b) => (params.sort === "recent" ? 0 : (b.match?.score ?? -1) - (a.match?.score ?? -1)));

  const withoutMatch = jobs.filter((job) => !job.matches.length).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionTitle>Radar de Vagas</SectionTitle>
          <p className="text-sm text-content-muted">
            {jobs.length} vaga(s) no radar. O match é calculado sobre os seus dados de perfil e objetivo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <RecomputeButton action={recomputeMatchesAction} />
          <AddJobDialog />
        </div>
      </header>

      <Card className="grid gap-3 md:grid-cols-5">
        <form className="contents" action="/jobs">
          <Field label="Buscar" className="md:col-span-2">
            <Input name="q" defaultValue={params.q ?? ""} placeholder="Cargo, empresa ou palavra-chave" />
          </Field>
          <Field label="Modalidade">
            <Select name="mode" defaultValue={params.mode ?? ""}>
              <option value="">Todas</option>
              <option value="REMOTE">Remoto</option>
              <option value="HYBRID">Híbrido</option>
              <option value="ONSITE">Presencial</option>
            </Select>
          </Field>
          <Field label="Match mínimo">
            <Select name="min" defaultValue={params.min ?? "0"}>
              <option value="0">Qualquer</option>
              <option value="60">60%+</option>
              <option value="75">75%+</option>
              <option value="90">90%+</option>
            </Select>
          </Field>
          <Field label="Ordenar por">
            <Select name="sort" defaultValue={params.sort ?? "match"}>
              <option value="match">Maior match</option>
              <option value="recent">Mais recentes</option>
            </Select>
          </Field>
          <div className="flex items-end gap-2 md:col-span-5">
            <label className="flex items-center gap-2 text-xs text-content-muted">
              <input type="checkbox" name="favorites" value="1" defaultChecked={params.favorites === "1"} className="h-4 w-4 accent-[var(--accent)]" />
              Somente favoritas
            </label>
            <button type="submit" className="ml-auto rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-content">
              Aplicar filtros
            </button>
            <Link href="/jobs" className="rounded-lg border border-border-subtle px-4 py-2 text-xs">
              Limpar
            </Link>
          </div>
        </form>
      </Card>

      {withoutMatch > 0 ? (
        <p className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">
          {withoutMatch} vaga(s) ainda sem match calculado. Clique em &quot;Recalcular match&quot;.
        </p>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-6 w-6" />}
          title="Nenhuma vaga encontrada"
          description="Importe vagas de uma fonte oficial em Configurações ou cadastre manualmente uma vaga que você encontrou."
          action={<LinkButton href="/settings">Configurar fontes de vagas</LinkButton>}
        />
      ) : (
        <ul className="grid gap-3">
          {rows.map(({ job, match }) => {
            const recommendation = (match?.recommendation as Recommendation | undefined) ?? null;
            return (
              <li key={job.id}>
                <Link href={`/jobs/${job.id}`} className="block">
                  <Card className="flex flex-wrap items-center gap-4 transition-colors hover:border-accent/50">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{job.title}</p>
                        {match?.favorite ? <Star className="h-3.5 w-3.5 fill-accent text-accent" /> : null}
                        {job.applications.length ? <Badge tone="info">Candidatura registrada</Badge> : null}
                        {job.isDemo ? <Badge tone="warn">DEMO DATA</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-xs text-content-muted">
                        {job.company} · {job.location ?? "local não informado"} ·{" "}
                        {job.workMode ? job.workMode.toLowerCase() : "modalidade não informada"}
                      </p>
                      <p className="mt-1 text-xs text-content-muted">
                        {formatSalaryRange(job.salaryMin, job.salaryMax, job.currency)} · publicada {relativeDays(job.publishedAt ?? job.collectedAt)}
                        {job.source ? ` · ${job.source.name}` : " · cadastro manual"}
                      </p>
                      {job.technologies.length ? (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {job.technologies.slice(0, 8).map((tech) => (
                            <Badge key={tech}>{tech}</Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3">
                      {recommendation ? (
                        <Badge tone={recommendationLabels[recommendation].tone}>{recommendationLabels[recommendation].label}</Badge>
                      ) : null}
                      {match ? <ScoreRing value={match.score} label="match" /> : <Badge tone="warn">sem match</Badge>}
                    </div>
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

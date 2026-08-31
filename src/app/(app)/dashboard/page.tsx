import Link from "next/link";
import { Briefcase, Compass, MessagesSquare, Target, TrendingUp } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadCandidate, profileCompleteness } from "@/lib/candidate";
import { loadDashboardMetrics } from "@/lib/analytics";
import { syncNotifications } from "@/lib/notifications";
import { recommendationLabels, type Recommendation } from "@/lib/match/engine";
import { Badge, Card, CardSubtitle, CardTitle, EmptyState, LinkButton, ProgressBar, ScoreRing, SectionTitle, StatCard } from "@/components/ui";
import { formatDate, greeting } from "@/lib/utils";

export default async function DashboardPage() {
  const user = await requireUser();
  await syncNotifications(user.id);

  const [metrics, snapshot, topMatches, recentApplications] = await Promise.all([
    loadDashboardMetrics(user.id),
    loadCandidate(user.id),
    prisma.jobMatch.findMany({
      where: { userId: user.id },
      include: { job: true },
      orderBy: { score: "desc" },
      take: 5,
    }),
    prisma.application.findMany({
      where: { userId: user.id },
      include: { job: true },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
  ]);

  const { score: completeness, missing } = profileCompleteness(snapshot);

  return (
    <div className="space-y-6">
      <header>
        <SectionTitle>
          {greeting()}, {user.name.split(" ")[0]}
        </SectionTitle>
        <p className="text-sm text-content-muted">
          {snapshot.goal?.targetRole
            ? `Objetivo atual: ${snapshot.goal.targetRole}.`
            : "Defina seu objetivo profissional para personalizar o radar de vagas."}
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard icon={<Compass className="h-4 w-4" />} label="Vagas compatíveis" value={metrics.compatibleJobs} hint={`de ${metrics.totalJobs} no radar`} />
        <StatCard icon={<Briefcase className="h-4 w-4" />} label="Candidaturas" value={metrics.applications} hint={`${metrics.activeProcesses} ativos`} />
        <StatCard icon={<MessagesSquare className="h-4 w-4" />} label="Entrevistas" value={metrics.interviews} hint="simulações realizadas" />
        <StatCard icon={<Target className="h-4 w-4" />} label="Match médio" value={`${metrics.averageMatch}%`} hint="sobre as vagas do radar" />
        <StatCard icon={<TrendingUp className="h-4 w-4" />} label="Taxa de resposta" value={`${metrics.responseRate}%`} hint="candidaturas com retorno" />
      </div>

      {completeness < 80 ? (
        <Card className="space-y-2 border-warn/40">
          <CardTitle>Complete seu perfil ({completeness}%)</CardTitle>
          <ProgressBar value={completeness} tone="warn" />
          <p className="text-xs text-content-muted">Faltando: {missing.slice(0, 4).join(", ")}.</p>
          <LinkButton href="/profile" size="sm" variant="secondary">
            Completar perfil
          </LinkButton>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <CardTitle>Melhores matches</CardTitle>
            <Link href="/jobs" className="text-xs text-accent">
              ver radar
            </Link>
          </div>
          {topMatches.length ? (
            <ul className="space-y-2">
              {topMatches.map((match) => (
                <li key={match.id}>
                  <Link href={`/jobs/${match.jobId}`} className="flex items-center gap-3 rounded-lg p-2 hover:bg-surface-3">
                    <ScoreRing value={match.score} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{match.job.title}</p>
                      <p className="truncate text-[11px] text-content-muted">{match.job.company}</p>
                    </div>
                    <Badge tone={recommendationLabels[match.recommendation as Recommendation].tone}>
                      {recommendationLabels[match.recommendation as Recommendation].label}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Sem matches calculados"
              description="Importe vagas no radar e clique em recalcular match."
              action={<LinkButton href="/jobs">Ir para o radar</LinkButton>}
            />
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <CardTitle>Próximas ações</CardTitle>
            <Link href="/applications?view=calendar" className="text-xs text-accent">
              ver calendário
            </Link>
          </div>
          {metrics.nextActions.length ? (
            <ul className="space-y-2">
              {metrics.nextActions.map((action) => (
                <li key={action.id}>
                  <Link href={action.href} className="flex items-center justify-between rounded-lg p-2 text-xs hover:bg-surface-3">
                    <span>{action.label}</span>
                    <span className="text-content-muted">{formatDate(action.date)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <CardSubtitle>Nenhuma data agendada. Defina a próxima ação nas suas candidaturas.</CardSubtitle>
          )}
        </Card>

        <Card className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <CardTitle>Candidaturas recentes</CardTitle>
            <Link href="/applications" className="text-xs text-accent">
              ver todas
            </Link>
          </div>
          {recentApplications.length ? (
            <ul className="divide-y divide-border-subtle">
              {recentApplications.map((application) => (
                <li key={application.id}>
                  <Link href={`/applications/${application.id}`} className="flex items-center justify-between py-2 text-xs hover:text-accent">
                    <span>
                      {application.job.title} — <span className="text-content-muted">{application.job.company}</span>
                    </span>
                    <Badge>{application.status}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <CardSubtitle>Nenhuma candidatura registrada ainda.</CardSubtitle>
          )}
        </Card>
      </div>
    </div>
  );
}

import { LineChart } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadAnalytics } from "@/lib/analytics";
import { generateInsightsAction } from "@/app/actions/insights";
import { RecomputeButton } from "@/app/(app)/jobs/recompute-button";
import {
  ApplicationsPerMonthChart,
  InterviewEvolutionChart,
  JobRecencyChart,
  MatchDistributionChart,
  StatusPieChart,
} from "@/app/(app)/insights/charts";
import { Badge, Card, CardSubtitle, CardTitle, EmptyState, SectionTitle } from "@/components/ui";

export default async function InsightsPage() {
  const user = await requireUser();
  const [analytics, insights] = await Promise.all([
    loadAnalytics(user.id),
    prisma.careerInsight.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
  ]);

  const hasData =
    analytics.statusDistribution.length > 0 ||
    analytics.matchDistribution.some((bucket) => bucket.count > 0) ||
    analytics.interviewEvolution.length > 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionTitle>Insights</SectionTitle>
          <p className="text-sm text-content-muted">Tudo aqui vem do seu histórico real de vagas, candidaturas e simulações.</p>
        </div>
        <RecomputeButton action={generateInsightsAction} label="Atualizar insights" pendingLabel="Analisando..." />
      </header>

      {!hasData ? (
        <EmptyState
          icon={<LineChart className="h-6 w-6" />}
          title="Sem dados suficientes"
          description="Importe vagas, registre candidaturas e faça simulações de entrevista para que os gráficos e insights sejam gerados."
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="space-y-2">
              <CardTitle>Distribuição de match</CardTitle>
              <MatchDistributionChart data={analytics.matchDistribution} />
            </Card>
            <Card className="space-y-2">
              <CardTitle>Status das candidaturas</CardTitle>
              {analytics.statusDistribution.length ? (
                <StatusPieChart data={analytics.statusDistribution} />
              ) : (
                <CardSubtitle>Nenhuma candidatura registrada.</CardSubtitle>
              )}
            </Card>
            <Card className="space-y-2">
              <CardTitle>Candidaturas e respostas por mês</CardTitle>
              {analytics.applicationsPerMonth.length ? (
                <ApplicationsPerMonthChart data={analytics.applicationsPerMonth} />
              ) : (
                <CardSubtitle>Nenhuma candidatura registrada.</CardSubtitle>
              )}
            </Card>
            <Card className="space-y-2">
              <CardTitle>Recência das vagas no radar</CardTitle>
              <JobRecencyChart data={analytics.jobRecency} />
            </Card>
            <Card className="space-y-2 lg:col-span-2">
              <CardTitle>Evolução nas simulações de entrevista</CardTitle>
              {analytics.interviewEvolution.length ? (
                <InterviewEvolutionChart data={analytics.interviewEvolution} />
              ) : (
                <CardSubtitle>Finalize simulações para acompanhar a evolução.</CardSubtitle>
              )}
            </Card>
          </div>

          <Card className="space-y-3">
            <CardTitle>Desempenho por cargo</CardTitle>
            {analytics.rolePerformance.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-content-muted">
                    <tr>
                      <th className="py-2">Cargo</th>
                      <th className="py-2">Candidaturas</th>
                      <th className="py-2">Respostas</th>
                      <th className="py-2">Match médio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.rolePerformance.map((row) => (
                      <tr key={row.role} className="border-t border-border-subtle">
                        <td className="py-2">{row.role}</td>
                        <td className="py-2 text-content-muted">{row.applications}</td>
                        <td className="py-2 text-content-muted">{row.responses}</td>
                        <td className="py-2 text-content-muted">{row.averageMatch}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <CardSubtitle>Sem candidaturas suficientes.</CardSubtitle>
            )}
          </Card>

          <Card className="space-y-3">
            <CardTitle>Desempenho por currículo</CardTitle>
            {analytics.resumePerformance.length ? (
              <ul className="space-y-1 text-xs text-content-muted">
                {analytics.resumePerformance.map((row) => (
                  <li key={row.resume}>
                    • {row.resume}: {row.responses} resposta(s) em {row.applications} envio(s)
                  </li>
                ))}
              </ul>
            ) : (
              <CardSubtitle>Vincule currículos às candidaturas para medir o desempenho de cada versão.</CardSubtitle>
            )}
          </Card>
        </>
      )}

      <Card className="space-y-3">
        <CardTitle>Insights gerados</CardTitle>
        {insights.length ? (
          <ul className="space-y-2">
            {insights.map((insight) => (
              <li key={insight.id} className="rounded-lg border border-border-subtle p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium">{insight.title}</p>
                  <Badge tone={insight.kind === "risk" ? "warn" : insight.kind === "strength" ? "accent" : "default"}>{insight.kind}</Badge>
                </div>
                <p className="mt-1 text-xs text-content-muted">{insight.body}</p>
              </li>
            ))}
          </ul>
        ) : (
          <CardSubtitle>Clique em atualizar para gerar insights a partir do seu histórico.</CardSubtitle>
        )}
      </Card>
    </div>
  );
}

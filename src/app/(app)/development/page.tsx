import { GraduationCap } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateDevelopmentPlanAction } from "@/app/actions/insights";
import { RecomputeButton } from "@/app/(app)/jobs/recompute-button";
import { Badge, Card, CardSubtitle, CardTitle, EmptyState, ProgressBar, SectionTitle } from "@/components/ui";
import type { GapAnalysis } from "@/lib/ai/types";

type StoredGaps = { items: GapAnalysis["gaps"]; origin?: string; notice?: string };
type StoredActions = { items: GapAnalysis["actions"] };

export default async function DevelopmentPage() {
  const user = await requireUser();
  const plan = await prisma.developmentPlan.findUnique({ where: { userId: user.id } });
  const gaps = (plan?.gaps as StoredGaps | null) ?? null;
  const actions = (plan?.actions as StoredActions | null) ?? null;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionTitle>Meu Desenvolvimento</SectionTitle>
          <p className="text-sm text-content-muted">
            Comparação entre as suas competências e o que as vagas do seu radar realmente pedem.
          </p>
        </div>
        <RecomputeButton action={generateDevelopmentPlanAction} label="Atualizar plano" pendingLabel="Analisando..." />
      </header>

      {!plan ? (
        <EmptyState
          icon={<GraduationCap className="h-6 w-6" />}
          title="Nenhum plano gerado"
          description="Importe vagas no radar e gere o plano para ver gaps priorizados, esforço estimado e ações recomendadas."
        />
      ) : (
        <>
          <Card className="space-y-2">
            <CardTitle>Prontidão para {plan.targetRole}: {plan.readiness}%</CardTitle>
            <ProgressBar value={plan.readiness} tone={plan.readiness >= 70 ? "accent" : plan.readiness >= 40 ? "warn" : "danger"} />
            {gaps?.notice ? <p className="text-[11px] text-warn">{gaps.notice}</p> : null}
            <CardSubtitle>Calculado sobre a frequência real das competências nas vagas coletadas.</CardSubtitle>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="space-y-3">
              <CardTitle>Gaps priorizados</CardTitle>
              {gaps?.items.length ? (
                <ul className="space-y-2">
                  {gaps.items.map((gap) => (
                    <li key={gap.skill} className="rounded-lg border border-border-subtle p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium">{gap.skill}</p>
                        <Badge tone={gap.priority === "alta" ? "danger" : gap.priority === "média" ? "warn" : "default"}>
                          prioridade {gap.priority}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-content-muted">
                        Você tem nível {gap.current}/5 · exigida em {gap.required}% das vagas analisadas
                      </p>
                      <ProgressBar value={(gap.current / 5) * 100} tone="warn" />
                    </li>
                  ))}
                </ul>
              ) : (
                <CardSubtitle>Nenhum gap relevante identificado nas vagas analisadas.</CardSubtitle>
              )}
            </Card>

            <Card className="space-y-3">
              <CardTitle>Ações recomendadas</CardTitle>
              {actions?.items.length ? (
                <ul className="space-y-2">
                  {actions.items.map((action) => (
                    <li key={action.title} className="rounded-lg border border-border-subtle p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium">{action.title}</p>
                        <Badge>{action.kind}</Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-content-muted">{action.detail}</p>
                      <p className="mt-1 text-[11px] text-accent">Esforço estimado: {action.effort}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <CardSubtitle>Sem ações sugeridas no momento.</CardSubtitle>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

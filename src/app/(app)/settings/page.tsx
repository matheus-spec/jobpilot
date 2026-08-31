import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { importJobsAction } from "@/app/actions/jobs";
import { connectors } from "@/lib/integrations";
import { isLlmConfigured } from "@/lib/ai/provider";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { Badge, Card, CardSubtitle, CardTitle, Field, Input, LinkButton, SectionTitle } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export default async function SettingsPage() {
  const user = await requireUser();
  const [sources, notifications, counts] = await Promise.all([
    prisma.jobSource.findMany({ orderBy: { name: "asc" } }),
    prisma.notification.count({ where: { userId: user.id } }),
    prisma.$transaction([
      prisma.job.count({ where: { OR: [{ ownerId: user.id }, { ownerId: null }] } }),
      prisma.application.count({ where: { userId: user.id } }),
      prisma.resume.count({ where: { userId: user.id } }),
    ]),
  ]);

  return (
    <div className="space-y-6">
      <header>
        <SectionTitle>Configurações</SectionTitle>
        <p className="text-sm text-content-muted">Fontes de vagas, status da IA e dados da conta.</p>
      </header>

      <Card className="space-y-3">
        <CardTitle>Fontes de vagas</CardTitle>
        <CardSubtitle>
          Somente APIs públicas e oficiais são usadas. Nenhum conteúdo é obtido por scraping ou burlando proteções de sites.
        </CardSubtitle>
        <div className="grid gap-3 md:grid-cols-2">
          {connectors.map((connector) => {
            const source = sources.find((item) => item.name === connector.label);
            return (
              <div key={connector.key} className="space-y-2 rounded-lg border border-border-subtle p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium">{connector.label}</p>
                  <Badge tone={source?.lastSyncAt ? "accent" : "default"}>
                    {source?.lastSyncAt ? `sincronizado em ${formatDate(source.lastSyncAt)}` : "nunca sincronizado"}
                  </Badge>
                </div>
                <p className="text-[11px] text-content-muted">{connector.configHint}</p>
                <ActionForm action={importJobsAction} className="grid gap-2">
                  <input type="hidden" name="connector" value={connector.key} />
                  {connector.key === "greenhouse" ? (
                    <>
                      <Field label="Board token">
                        <Input name="boardToken" placeholder="acme" required />
                      </Field>
                      <Field label="Nome da empresa (opcional)">
                        <Input name="companyName" placeholder="Acme" />
                      </Field>
                    </>
                  ) : (
                    <>
                      <Field label="Termo de busca">
                        <Input name="search" placeholder="python" />
                      </Field>
                      <Field label="Quantidade">
                        <Input name="limit" type="number" min={1} max={50} defaultValue={20} />
                      </Field>
                    </>
                  )}
                  <SubmitButton size="sm" variant="secondary">
                    Importar vagas
                  </SubmitButton>
                </ActionForm>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="space-y-2">
        <CardTitle>Inteligência artificial</CardTitle>
        {isLlmConfigured() ? (
          <>
            <Badge tone="accent">Provedor LLM configurado</Badge>
            <CardSubtitle>
              As análises usam o modelo configurado em OPENAI_MODEL. Se a chamada falhar, o JobPilot recorre ao analisador
              determinístico local e sinaliza isso no resultado.
            </CardSubtitle>
          </>
        ) : (
          <>
            <Badge tone="warn">Sem provedor LLM</Badge>
            <CardSubtitle>
              Defina OPENAI_API_KEY no ambiente para habilitar as análises com modelo de linguagem. Sem a chave, todas as
              funções continuam operando com o analisador determinístico local, que usa apenas os seus dados.
            </CardSubtitle>
          </>
        )}
      </Card>

      <Card className="space-y-2">
        <CardTitle>Conta</CardTitle>
        <p className="text-xs text-content-muted">
          {user.name} · {user.email}
        </p>
        <p className="text-xs text-content-muted">
          {counts[0]} vaga(s) no radar · {counts[1]} candidatura(s) · {counts[2]} currículo(s) · {notifications} notificação(ões)
        </p>
        <div className="flex gap-2 pt-1">
          <LinkButton href="/profile" size="sm" variant="secondary">
            Editar perfil
          </LinkButton>
          <LinkButton href="/profile/goal" size="sm" variant="outline">
            Editar objetivo
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}

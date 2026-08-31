import Link from "next/link";
import { Briefcase } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { applicationStatuses } from "@/lib/application-status";
import { StatusSelect } from "@/app/(app)/applications/status-select";
import { Badge, Card, CardSubtitle, CardTitle, EmptyState, LinkButton, SectionTitle } from "@/components/ui";
import { formatDate } from "@/lib/utils";

type View = "kanban" | "list" | "calendar";

const kanbanColumns = applicationStatuses.filter((status) =>
  ["INTERESTED", "PREPARED", "SENT", "SCREENING", "HR_INTERVIEW", "TECH_INTERVIEW", "FINAL_INTERVIEW", "OFFER", "HIRED"].includes(status.value),
);

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await requireUser();
  const { view: rawView } = await searchParams;
  const view: View = rawView === "list" || rawView === "calendar" ? rawView : "kanban";

  const applications = await prisma.application.findMany({
    where: { userId: user.id },
    include: { job: true, interviews: true, _count: { select: { events: true } } },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionTitle>Candidaturas</SectionTitle>
          <p className="text-sm text-content-muted">{applications.length} processo(s) registrados.</p>
        </div>
        <nav className="flex gap-1 rounded-lg border border-border-subtle p-1 text-xs">
          {(["kanban", "list", "calendar"] as View[]).map((item) => (
            <Link
              key={item}
              href={`/applications?view=${item}`}
              className={`rounded-md px-3 py-1.5 ${view === item ? "bg-accent-soft text-accent" : "text-content-muted hover:text-content"}`}
            >
              {item === "kanban" ? "Kanban" : item === "list" ? "Lista" : "Calendário"}
            </Link>
          ))}
        </nav>
      </header>

      {applications.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="Nenhuma candidatura registrada"
          description="Abra uma vaga no radar e clique em “Adicionar candidatura” para começar a acompanhar o processo."
          action={<LinkButton href="/jobs">Ir para o radar</LinkButton>}
        />
      ) : view === "kanban" ? (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {kanbanColumns.map((column) => {
            const items = applications.filter((application) => application.status === column.value);
            return (
              <div key={column.value} className="w-64 shrink-0 space-y-2">
                <div className="flex items-center justify-between px-1 text-xs text-content-muted">
                  <span>{column.label}</span>
                  <span>{items.length}</span>
                </div>
                <div className="space-y-2">
                  {items.map((application) => (
                    <Card key={application.id} className="space-y-2 p-3">
                      <Link href={`/applications/${application.id}`} className="block">
                        <p className="text-xs font-medium">{application.job.title}</p>
                        <p className="text-[11px] text-content-muted">{application.job.company}</p>
                      </Link>
                      <StatusSelect applicationId={application.id} status={application.status} />
                    </Card>
                  ))}
                  {items.length === 0 ? <p className="rounded-lg border border-dashed border-border-subtle p-3 text-[11px] text-content-muted">Vazio</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : view === "list" ? (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle text-content-muted">
              <tr>
                <th className="px-4 py-3">Vaga</th>
                <th className="px-4 py-3">Empresa</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Enviada em</th>
                <th className="px-4 py-3">Próxima ação</th>
                <th className="px-4 py-3">Entrevistas</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr key={application.id} className="border-b border-border-subtle/60 last:border-0 hover:bg-surface-3/50">
                  <td className="px-4 py-3">
                    <Link href={`/applications/${application.id}`} className="hover:text-accent">
                      {application.job.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-content-muted">{application.job.company}</td>
                  <td className="px-4 py-3">
                    <Badge>{applicationStatuses.find((item) => item.value === application.status)?.label}</Badge>
                  </td>
                  <td className="px-4 py-3 text-content-muted">{formatDate(application.appliedAt)}</td>
                  <td className="px-4 py-3 text-content-muted">{formatDate(application.nextActionAt)}</td>
                  <td className="px-4 py-3 text-content-muted">{application.interviews.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <CalendarView
          items={applications
            .flatMap((application) => [
              application.nextActionAt
                ? { id: `${application.id}-next`, date: application.nextActionAt, label: `Próxima ação — ${application.job.title}`, href: `/applications/${application.id}` }
                : null,
              ...application.interviews
                .filter((interview) => interview.scheduledAt)
                .map((interview) => ({
                  id: interview.id,
                  date: interview.scheduledAt as Date,
                  label: `Entrevista ${interview.type} — ${application.job.company}`,
                  href: `/interviews/${interview.id}`,
                })),
            ])
            .filter((item): item is NonNullable<typeof item> => Boolean(item))}
        />
      )}
    </div>
  );
}

function CalendarView({ items }: { items: { id: string; date: Date; label: string; href: string }[] }) {
  if (!items.length) {
    return (
      <Card>
        <CardTitle>Nenhuma data agendada</CardTitle>
        <CardSubtitle>Defina a próxima ação em uma candidatura ou agende uma entrevista para vê-las aqui.</CardSubtitle>
      </Card>
    );
  }

  const sorted = [...items].sort((a, b) => a.date.getTime() - b.date.getTime());
  const groups = new Map<string, typeof sorted>();
  for (const item of sorted) {
    const key = item.date.toISOString().slice(0, 10);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <div className="space-y-3">
      {[...groups.entries()].map(([day, dayItems]) => (
        <Card key={day} className="space-y-2">
          <CardTitle>{formatDate(new Date(day))}</CardTitle>
          <ul className="space-y-1">
            {dayItems.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="text-xs text-content-muted hover:text-accent">
                  • {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

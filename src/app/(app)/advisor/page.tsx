import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AdvisorChat } from "@/app/(app)/advisor/advisor-chat";
import { SectionTitle } from "@/components/ui";

export default async function AdvisorPage() {
  const user = await requireUser();
  const conversation = await prisma.aiConversation.findFirst({
    where: { userId: user.id, agent: "career_advisor" },
    orderBy: { updatedAt: "desc" },
  });

  const messages = (conversation?.messages as { role: string; content: string }[] | null) ?? [];
  const turns = messages.reduce<{ question: string; answer: string; evidence: string[]; nextSteps: string[] }[]>((acc, message, index) => {
    if (message.role !== "user") return acc;
    const answer = messages[index + 1]?.role === "assistant" ? messages[index + 1].content : "";
    acc.push({ question: message.content, answer, evidence: [], nextSteps: [] });
    return acc;
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header>
        <SectionTitle>Career Advisor</SectionTitle>
        <p className="text-sm text-content-muted">
          Um agente que responde com base no seu perfil, no seu radar de vagas e no seu histórico de candidaturas e entrevistas.
        </p>
      </header>
      <AdvisorChat initialTurns={turns} />
    </div>
  );
}

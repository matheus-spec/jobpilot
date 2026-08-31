import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GoalForm } from "@/components/forms/goal-form";
import { Card, CardSubtitle, SectionTitle } from "@/components/ui";

export default async function CareerGoalPage() {
  const user = await requireUser();
  const goal = await prisma.careerGoal.findUnique({ where: { userId: user.id } });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <SectionTitle>Meu objetivo</SectionTitle>
        <p className="text-sm text-content-muted">
          O objetivo profissional personaliza o radar de vagas, o cálculo de match e as recomendações do Career Advisor.
        </p>
      </header>
      <Card className="space-y-4">
        <CardSubtitle>Campos em branco reduzem a precisão do match — preencha o que for verdadeiro para você.</CardSubtitle>
        <GoalForm goal={goal} />
      </Card>
    </div>
  );
}

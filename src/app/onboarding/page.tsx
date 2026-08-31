import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, Compass } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { loadCandidate, profileCompleteness } from "@/lib/candidate";
import {
  completeOnboardingAction,
  generateAiProfileAction,
  saveEducationAction,
  saveExperienceAction,
  saveProfileAction,
  saveSkillAction,
} from "@/app/actions/profile";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { GoalForm } from "@/components/forms/goal-form";
import { GenerateAiProfileButton } from "@/app/(app)/profile/generate-button";
import { Badge, Button, Card, CardSubtitle, CardTitle, Field, Input, LinkButton, ProgressBar, Select, Textarea } from "@/components/ui";
import type { ProfileAnalysis } from "@/lib/ai/types";
import { cn } from "@/lib/utils";

const steps = [
  { id: 1, title: "Informações básicas" },
  { id: 2, title: "Experiência" },
  { id: 3, title: "Formação" },
  { id: 4, title: "Competências" },
  { id: 5, title: "Objetivo profissional" },
  { id: 6, title: "Preferências de vagas" },
  { id: 7, title: "Análise IA" },
];

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const step = Math.min(7, Math.max(1, Number(params.step ?? 1) || 1));

  const snapshot = await loadCandidate(user.id);
  const goal = snapshot.goal;
  const { score, missing } = profileCompleteness(snapshot);
  const aiProfile = snapshot.profile?.aiProfile as (ProfileAnalysis & { notice?: string }) | null;

  if (snapshot.profile?.onboardingDone && !params.step) redirect("/dashboard");

  async function finishOnboarding() {
    "use server";
    await completeOnboardingAction();
    redirect("/dashboard");
  }

  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-6 px-4 py-10">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Compass className="h-5 w-5 text-accent" /> JobPilot
        </span>
        <Link href="/dashboard" className="text-xs text-content-muted hover:text-content">
          Pular por enquanto
        </Link>
      </header>

      <ol className="flex flex-wrap gap-2">
        {steps.map((item) => (
          <li key={item.id}>
            <Link
              href={`/onboarding?step=${item.id}`}
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px]",
                item.id === step
                  ? "border-accent bg-accent-soft text-accent"
                  : item.id < step
                    ? "border-border-subtle text-content-muted"
                    : "border-border-subtle text-content-muted opacity-70",
              )}
            >
              {item.id < step ? <Check className="h-3 w-3" /> : <span>{item.id}</span>}
              {item.title}
            </Link>
          </li>
        ))}
      </ol>

      <Card className="space-y-5">
        <div>
          <CardTitle>
            Etapa {step} de 7 — {steps[step - 1]?.title}
          </CardTitle>
          <CardSubtitle>Você pode voltar e editar tudo depois em Meu Perfil.</CardSubtitle>
        </div>

        {step === 1 ? (
          <ActionForm action={saveProfileAction} className="grid gap-3 md:grid-cols-2">
            <Field label="Nome">
              <Input name="name" required defaultValue={user.name} />
            </Field>
            <Field label="Título profissional">
              <Input name="headline" defaultValue={snapshot.profile?.headline ?? ""} />
            </Field>
            <Field label="Cidade">
              <Input name="city" defaultValue={snapshot.profile?.city ?? ""} />
            </Field>
            <Field label="Estado">
              <Input name="state" defaultValue={snapshot.profile?.state ?? ""} />
            </Field>
            <Field label="País">
              <Input name="country" defaultValue={snapshot.profile?.country ?? "Brasil"} />
            </Field>
            <Field label="Telefone">
              <Input name="phone" defaultValue={snapshot.profile?.phone ?? ""} />
            </Field>
            <Field label="LinkedIn">
              <Input name="linkedinUrl" defaultValue={snapshot.profile?.linkedinUrl ?? ""} />
            </Field>
            <Field label="GitHub">
              <Input name="githubUrl" defaultValue={snapshot.profile?.githubUrl ?? ""} />
            </Field>
            <Field label="Resumo profissional" className="md:col-span-2">
              <Textarea name="summary" rows={3} defaultValue={snapshot.profile?.summary ?? ""} />
            </Field>
            <div className="md:col-span-2">
              <SubmitButton>Salvar etapa</SubmitButton>
            </div>
          </ActionForm>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            {snapshot.experiences.length ? (
              <ul className="space-y-2">
                {snapshot.experiences.map((exp) => (
                  <li key={exp.id} className="rounded-lg border border-border-subtle p-2.5 text-xs">
                    <span className="font-medium">
                      {exp.role} — {exp.company}
                    </span>
                    <span className="text-content-muted"> · {exp.technologies.join(", ") || "sem tecnologias"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <CardSubtitle>Nenhuma experiência cadastrada ainda.</CardSubtitle>
            )}
            <ActionForm action={saveExperienceAction} resetOnSuccess className="grid gap-3 md:grid-cols-2">
              <Field label="Empresa">
                <Input name="company" required />
              </Field>
              <Field label="Cargo">
                <Input name="role" required />
              </Field>
              <Field label="Início">
                <Input name="startDate" type="date" required />
              </Field>
              <Field label="Término">
                <Input name="endDate" type="date" />
              </Field>
              <Field label="Tecnologias (vírgula)" className="md:col-span-2">
                <Input name="technologies" />
              </Field>
              <Field label="Responsabilidades" className="md:col-span-2">
                <Textarea name="responsibilities" rows={3} />
              </Field>
              <Field label="Resultados alcançados" className="md:col-span-2">
                <Textarea name="achievements" rows={2} />
              </Field>
              <div className="md:col-span-2">
                <SubmitButton>Adicionar experiência</SubmitButton>
              </div>
            </ActionForm>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            {snapshot.education.length ? (
              <ul className="space-y-2">
                {snapshot.education.map((edu) => (
                  <li key={edu.id} className="rounded-lg border border-border-subtle p-2.5 text-xs">
                    {edu.course} — {edu.institution}
                  </li>
                ))}
              </ul>
            ) : (
              <CardSubtitle>Nenhuma formação cadastrada ainda.</CardSubtitle>
            )}
            <ActionForm action={saveEducationAction} resetOnSuccess className="grid gap-3 md:grid-cols-2">
              <Field label="Curso">
                <Input name="course" required />
              </Field>
              <Field label="Instituição">
                <Input name="institution" required />
              </Field>
              <Field label="Grau">
                <Input name="degree" />
              </Field>
              <Field label="Conclusão">
                <Input name="endDate" type="date" />
              </Field>
              <div className="md:col-span-2">
                <SubmitButton>Adicionar formação</SubmitButton>
              </div>
            </ActionForm>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {snapshot.skills.length ? (
                snapshot.skills.map((skill) => <Badge key={skill.id}>{skill.name}</Badge>)
              ) : (
                <CardSubtitle>Nenhuma competência cadastrada ainda.</CardSubtitle>
              )}
            </div>
            <ActionForm action={saveSkillAction} resetOnSuccess className="grid gap-3 md:grid-cols-3">
              <Field label="Competência">
                <Input name="name" required />
              </Field>
              <Field label="Categoria">
                <Select name="category" defaultValue="LANGUAGE">
                  <option value="LANGUAGE">Linguagem</option>
                  <option value="FRAMEWORK">Framework</option>
                  <option value="DATABASE">Banco de dados</option>
                  <option value="CLOUD">Cloud</option>
                  <option value="TOOL">Ferramenta</option>
                  <option value="METHODOLOGY">Metodologia</option>
                  <option value="SOFT_SKILL">Soft skill</option>
                </Select>
              </Field>
              <Field label="Nível (1-5)">
                <Input name="level" type="number" min={1} max={5} defaultValue={3} />
              </Field>
              <div className="md:col-span-3">
                <SubmitButton>Adicionar competência</SubmitButton>
              </div>
            </ActionForm>
          </div>
        ) : null}

        {step === 5 ? <GoalForm goal={goal} variant="objective" submitLabel="Salvar objetivo" /> : null}
        {step === 6 ? <GoalForm goal={goal} variant="preferences" submitLabel="Salvar preferências" /> : null}

        {step === 7 ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm">
                Seu perfil está <span className="font-semibold text-accent">{score}% completo</span>.
              </p>
              <ProgressBar value={score} />
              {missing.length ? (
                <ul className="space-y-0.5 text-xs text-content-muted">
                  {missing.map((item) => (
                    <li key={item}>• Falta: {item}</li>
                  ))}
                </ul>
              ) : null}
            </div>

            {aiProfile ? (
              <div className="rounded-lg border border-border-subtle p-3">
                {aiProfile.notice ? <p className="mb-2 text-[11px] text-warn">{aiProfile.notice}</p> : null}
                <p className="text-sm">{aiProfile.summary}</p>
                <div className="mt-2 space-y-1">
                  {aiProfile.recommendedRoles.slice(0, 4).map((role) => (
                    <div key={role.role} className="flex items-center justify-between text-xs">
                      <span>{role.role}</span>
                      <span className="text-accent">{Math.round(role.adherence)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <CardSubtitle>Gere a análise para ver cargos recomendados e pontos de melhoria.</CardSubtitle>
            )}

            <div className="flex flex-wrap gap-2">
              <GenerateAiProfileButton action={generateAiProfileAction} />
              <form action={finishOnboarding}>
                <Button type="submit" variant="outline">
                  Concluir onboarding
                </Button>
              </form>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between border-t border-border-subtle pt-4">
          {step > 1 ? (
            <LinkButton href={`/onboarding?step=${step - 1}`} variant="ghost" size="sm">
              Voltar
            </LinkButton>
          ) : (
            <span />
          )}
          {step < 7 ? (
            <LinkButton href={`/onboarding?step=${step + 1}`} variant="secondary" size="sm">
              Próxima etapa
            </LinkButton>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

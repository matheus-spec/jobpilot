import { Sparkles, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { loadCandidate, profileCompleteness, totalExperienceYears } from "@/lib/candidate";
import {
  deleteCertificationAction,
  deleteEducationAction,
  deleteExperienceAction,
  deleteLanguageAction,
  deleteSkillAction,
  generateAiProfileAction,
  saveCertificationAction,
  saveEducationAction,
  saveExperienceAction,
  saveLanguageAction,
  saveProfileAction,
  saveSkillAction,
} from "@/app/actions/profile";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { GenerateAiProfileButton } from "@/app/(app)/profile/generate-button";
import { Badge, Card, CardSubtitle, CardTitle, EmptyState, Field, Input, ProgressBar, SectionTitle, Select, Textarea } from "@/components/ui";
import { formatMonthYear } from "@/lib/utils";
import type { ProfileAnalysis } from "@/lib/ai/types";

const skillCategories = [
  { value: "LANGUAGE", label: "Linguagem" },
  { value: "FRAMEWORK", label: "Framework" },
  { value: "DATABASE", label: "Banco de dados" },
  { value: "CLOUD", label: "Cloud" },
  { value: "TOOL", label: "Ferramenta" },
  { value: "METHODOLOGY", label: "Metodologia" },
  { value: "SOFT_SKILL", label: "Soft skill" },
];

const languageLevels = [
  { value: "BASIC", label: "Básico" },
  { value: "INTERMEDIATE", label: "Intermediário" },
  { value: "ADVANCED", label: "Avançado" },
  { value: "FLUENT", label: "Fluente" },
  { value: "NATIVE", label: "Nativo" },
];

export default async function ProfilePage() {
  const user = await requireUser();
  const snapshot = await loadCandidate(user.id);
  const { score, missing } = profileCompleteness(snapshot);
  const aiProfile = snapshot.profile?.aiProfile as (ProfileAnalysis & { origin?: string; notice?: string; generatedAt?: string }) | null;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <SectionTitle>Meu Perfil</SectionTitle>
          <p className="text-sm text-content-muted">
            Estes dados alimentam o match, o currículo adaptativo e todas as análises. Nada é inventado pela IA.
          </p>
        </div>
        <Card className="w-full max-w-xs space-y-2 py-3">
          <div className="flex items-center justify-between">
            <CardTitle>Perfil {score}% completo</CardTitle>
          </div>
          <ProgressBar value={score} tone={score >= 80 ? "accent" : score >= 50 ? "warn" : "danger"} />
          {missing.length ? (
            <ul className="space-y-0.5 text-[11px] text-content-muted">
              {missing.slice(0, 3).map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          ) : (
            <CardSubtitle>Perfil completo. Mantenha as experiências atualizadas.</CardSubtitle>
          )}
        </Card>
      </header>

      <Card className="space-y-4">
        <CardTitle>Informações pessoais</CardTitle>
        <ActionForm action={saveProfileAction} className="grid gap-3 md:grid-cols-3">
          <Field label="Nome">
            <Input name="name" defaultValue={user.name} required />
          </Field>
          <Field label="Título profissional">
            <Input name="headline" defaultValue={snapshot.profile?.headline ?? ""} placeholder="Analista de Sistemas Jr" />
          </Field>
          <Field label="Foto (URL)">
            <Input name="photoUrl" defaultValue={snapshot.profile?.photoUrl ?? ""} placeholder="https://" />
          </Field>
          <Field label="Cidade">
            <Input name="city" defaultValue={snapshot.profile?.city ?? ""} />
          </Field>
          <Field label="Estado">
            <Input name="state" defaultValue={snapshot.profile?.state ?? ""} />
          </Field>
          <Field label="País">
            <Input name="country" defaultValue={snapshot.profile?.country ?? ""} />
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
          <Field label="Portfólio">
            <Input name="portfolioUrl" defaultValue={snapshot.profile?.portfolioUrl ?? ""} />
          </Field>
          <Field label="Site pessoal">
            <Input name="websiteUrl" defaultValue={snapshot.profile?.websiteUrl ?? ""} />
          </Field>
          <Field label="Resumo profissional" className="md:col-span-3">
            <Textarea name="summary" rows={4} defaultValue={snapshot.profile?.summary ?? ""} placeholder="Escreva 3 a 4 linhas sobre sua atuação, foco e resultados reais." />
          </Field>
          <div className="md:col-span-3">
            <SubmitButton>Salvar perfil</SubmitButton>
          </div>
        </ActionForm>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Experiências</CardTitle>
            <CardSubtitle>{totalExperienceYears(snapshot.experiences)} anos somados</CardSubtitle>
          </div>
        </div>

        {snapshot.experiences.length ? (
          <ul className="space-y-3">
            {snapshot.experiences.map((exp) => (
              <li key={exp.id} className="rounded-lg border border-border-subtle p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">
                      {exp.role} — {exp.company}
                    </p>
                    <p className="text-xs text-content-muted">
                      {formatMonthYear(exp.startDate)} → {exp.current ? "atual" : formatMonthYear(exp.endDate)}
                      {exp.location ? ` · ${exp.location}` : ""}
                      {exp.contractType ? ` · ${exp.contractType}` : ""}
                    </p>
                  </div>
                  <form action={deleteExperienceAction}>
                    <input type="hidden" name="id" value={exp.id} />
                    <button type="submit" aria-label="Remover experiência" className="text-content-muted hover:text-danger">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </form>
                </div>
                {exp.responsibilities ? <p className="mt-2 whitespace-pre-line text-xs text-content-muted">{exp.responsibilities}</p> : null}
                {exp.achievements ? <p className="mt-2 text-xs text-accent">Resultados: {exp.achievements}</p> : null}
                {exp.technologies.length ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {exp.technologies.map((tech) => (
                      <Badge key={tech}>{tech}</Badge>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nenhuma experiência cadastrada" description="Adicione sua experiência para habilitar match e currículo adaptativo." />
        )}

        <details className="rounded-lg border border-dashed border-border-subtle p-3">
          <summary className="cursor-pointer text-sm font-medium">Adicionar experiência</summary>
          <ActionForm action={saveExperienceAction} resetOnSuccess className="mt-3 grid gap-3 md:grid-cols-3">
            <Field label="Empresa">
              <Input name="company" required />
            </Field>
            <Field label="Cargo">
              <Input name="role" required />
            </Field>
            <Field label="Tipo de contrato">
              <Input name="contractType" placeholder="CLT, PJ, estágio..." />
            </Field>
            <Field label="Início">
              <Input name="startDate" type="date" required />
            </Field>
            <Field label="Término">
              <Input name="endDate" type="date" />
            </Field>
            <Field label="Localização">
              <Input name="location" />
            </Field>
            <label className="flex items-center gap-2 text-xs text-content-muted">
              <input type="checkbox" name="current" className="h-4 w-4 accent-[var(--accent)]" />
              Emprego atual
            </label>
            <Field label="Tecnologias (separadas por vírgula)" className="md:col-span-2">
              <Input name="technologies" placeholder="Python, SQL, Docker" />
            </Field>
            <Field label="Descrição" className="md:col-span-3">
              <Textarea name="description" rows={2} />
            </Field>
            <Field label="Responsabilidades (uma por linha)" className="md:col-span-3">
              <Textarea name="responsibilities" rows={3} />
            </Field>
            <Field label="Resultados alcançados" className="md:col-span-3">
              <Textarea name="achievements" rows={2} placeholder="Ex.: reduzi em 30% o tempo de atendimento de chamados" />
            </Field>
            <div className="md:col-span-3">
              <SubmitButton>Adicionar experiência</SubmitButton>
            </div>
          </ActionForm>
        </details>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <CardTitle>Formação</CardTitle>
          {snapshot.education.length ? (
            <ul className="space-y-2">
              {snapshot.education.map((edu) => (
                <li key={edu.id} className="flex items-start justify-between gap-3 rounded-lg border border-border-subtle p-3">
                  <div>
                    <p className="text-sm font-medium">
                      {edu.degree ? `${edu.degree} — ` : ""}
                      {edu.course}
                    </p>
                    <p className="text-xs text-content-muted">
                      {edu.institution} · {formatMonthYear(edu.startDate)} → {edu.current ? "cursando" : formatMonthYear(edu.endDate)}
                    </p>
                  </div>
                  <form action={deleteEducationAction}>
                    <input type="hidden" name="id" value={edu.id} />
                    <button type="submit" aria-label="Remover formação" className="text-content-muted hover:text-danger">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <CardSubtitle>Nenhuma formação cadastrada.</CardSubtitle>
          )}
          <ActionForm action={saveEducationAction} resetOnSuccess className="grid gap-3 md:grid-cols-2">
            <Field label="Curso">
              <Input name="course" required />
            </Field>
            <Field label="Instituição">
              <Input name="institution" required />
            </Field>
            <Field label="Grau">
              <Input name="degree" placeholder="Tecnólogo, Bacharelado..." />
            </Field>
            <Field label="Início">
              <Input name="startDate" type="date" />
            </Field>
            <Field label="Conclusão">
              <Input name="endDate" type="date" />
            </Field>
            <label className="flex items-center gap-2 text-xs text-content-muted">
              <input type="checkbox" name="current" className="h-4 w-4 accent-[var(--accent)]" />
              Em andamento
            </label>
            <div className="md:col-span-2">
              <SubmitButton size="sm">Adicionar formação</SubmitButton>
            </div>
          </ActionForm>
        </Card>

        <Card className="space-y-4">
          <CardTitle>Competências</CardTitle>
          {snapshot.skills.length ? (
            <div className="flex flex-wrap gap-2">
              {snapshot.skills.map((skill) => (
                <form key={skill.id} action={deleteSkillAction} className="inline-flex">
                  <input type="hidden" name="id" value={skill.id} />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-md bg-surface-3 px-2 py-1 text-[11px] hover:bg-danger/20"
                    title="Remover competência"
                  >
                    {skill.name}
                    <span className="text-content-muted">{skill.level}/5</span>
                    <Trash2 className="h-3 w-3 text-content-muted" />
                  </button>
                </form>
              ))}
            </div>
          ) : (
            <CardSubtitle>Nenhuma competência cadastrada.</CardSubtitle>
          )}
          <ActionForm action={saveSkillAction} resetOnSuccess className="grid gap-3 md:grid-cols-2">
            <Field label="Competência">
              <Input name="name" required placeholder="SQL" />
            </Field>
            <Field label="Categoria">
              <Select name="category" required defaultValue="LANGUAGE">
                {skillCategories.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nível (1 a 5)">
              <Input name="level" type="number" min={1} max={5} defaultValue={3} />
            </Field>
            <Field label="Anos de uso">
              <Input name="years" type="number" step="0.5" min={0} />
            </Field>
            <div className="md:col-span-2">
              <SubmitButton size="sm">Adicionar competência</SubmitButton>
            </div>
          </ActionForm>
        </Card>

        <Card className="space-y-4">
          <CardTitle>Cursos e certificações</CardTitle>
          {snapshot.certifications.length ? (
            <ul className="space-y-2">
              {snapshot.certifications.map((cert) => (
                <li key={cert.id} className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle p-2.5">
                  <div>
                    <p className="text-xs font-medium">{cert.name}</p>
                    <p className="text-[11px] text-content-muted">
                      {cert.institution ?? "—"} · {formatMonthYear(cert.issuedAt)}
                    </p>
                  </div>
                  <form action={deleteCertificationAction}>
                    <input type="hidden" name="id" value={cert.id} />
                    <button type="submit" aria-label="Remover certificação" className="text-content-muted hover:text-danger">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <CardSubtitle>Nenhuma certificação cadastrada.</CardSubtitle>
          )}
          <ActionForm action={saveCertificationAction} resetOnSuccess className="grid gap-3 md:grid-cols-2">
            <Field label="Nome">
              <Input name="name" required />
            </Field>
            <Field label="Instituição">
              <Input name="institution" />
            </Field>
            <Field label="Data">
              <Input name="issuedAt" type="date" />
            </Field>
            <Field label="URL do certificado">
              <Input name="url" />
            </Field>
            <div className="md:col-span-2">
              <SubmitButton size="sm">Adicionar certificação</SubmitButton>
            </div>
          </ActionForm>
        </Card>

        <Card className="space-y-4">
          <CardTitle>Idiomas</CardTitle>
          {snapshot.languages.length ? (
            <ul className="space-y-2">
              {snapshot.languages.map((language) => (
                <li key={language.id} className="flex items-center justify-between rounded-lg border border-border-subtle p-2.5">
                  <p className="text-xs">
                    {language.name} — <span className="text-content-muted">{language.level}</span>
                  </p>
                  <form action={deleteLanguageAction}>
                    <input type="hidden" name="id" value={language.id} />
                    <button type="submit" aria-label="Remover idioma" className="text-content-muted hover:text-danger">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <CardSubtitle>Nenhum idioma cadastrado.</CardSubtitle>
          )}
          <ActionForm action={saveLanguageAction} resetOnSuccess className="grid gap-3 md:grid-cols-2">
            <Field label="Idioma">
              <Input name="name" required placeholder="Inglês" />
            </Field>
            <Field label="Nível">
              <Select name="level" defaultValue="INTERMEDIATE">
                {languageLevels.map((level) => (
                  <option key={level.value} value={level.value}>
                    {level.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="md:col-span-2">
              <SubmitButton size="sm">Adicionar idioma</SubmitButton>
            </div>
          </ActionForm>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" /> Perfil profissional gerado por IA
            </CardTitle>
            <CardSubtitle>
              Gerado a partir dos dados acima. {aiProfile?.origin === "llm" ? "Fonte: modelo de linguagem." : aiProfile ? "Fonte: analisador determinístico local." : ""}
            </CardSubtitle>
          </div>
          <GenerateAiProfileButton action={generateAiProfileAction} />
        </div>

        {aiProfile ? (
          <div className="grid gap-4 md:grid-cols-2">
            {aiProfile.notice ? (
              <p className="md:col-span-2 rounded-lg bg-warn/10 px-3 py-2 text-[11px] text-warn">{aiProfile.notice}</p>
            ) : null}
            <div className="md:col-span-2">
              <p className="text-xs font-medium text-content-muted">Resumo</p>
              <p className="mt-1 text-sm">{aiProfile.summary}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-content-muted">Nível estimado</p>
              <p className="mt-1 text-sm">{aiProfile.estimatedLevel}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-content-muted">Tecnologias mais relevantes</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {aiProfile.topSkills.map((skill) => (
                  <Badge key={skill} tone="accent">
                    {skill}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-content-muted">Pontos fortes</p>
              <ul className="mt-1 space-y-1 text-xs text-content-muted">
                {aiProfile.strengths.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs font-medium text-content-muted">Pontos de melhoria</p>
              <ul className="mt-1 space-y-1 text-xs text-content-muted">
                {aiProfile.improvements.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>
            <div className="md:col-span-2">
              <p className="text-xs font-medium text-content-muted">Cargos com maior aderência</p>
              <ul className="mt-2 space-y-2">
                {aiProfile.recommendedRoles.map((role) => (
                  <li key={role.role} className="rounded-lg border border-border-subtle p-3">
                    <div className="flex items-center justify-between text-sm">
                      <span>{role.role}</span>
                      <span className="font-semibold text-accent">{Math.round(role.adherence)}%</span>
                    </div>
                    <ProgressBar value={role.adherence} />
                    <p className="mt-1 text-[11px] text-content-muted">{role.reason}</p>
                  </li>
                ))}
              </ul>
            </div>
            {aiProfile.skillsToLearn.length ? (
              <div className="md:col-span-2">
                <p className="text-xs font-medium text-content-muted">Tecnologias que deveriam ser estudadas</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {aiProfile.skillsToLearn.map((skill) => (
                    <Badge key={skill} tone="warn">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyState
            title="Nenhuma análise gerada ainda"
            description="Gere a análise para receber resumo, cargos recomendados, pontos fortes e lacunas com base nos seus dados."
          />
        )}
      </Card>
    </div>
  );
}

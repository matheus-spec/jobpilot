import type { CareerGoal } from "@prisma/client";
import { saveGoalAction } from "@/app/actions/profile";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { Field, Input, Select } from "@/components/ui";

const workModes = [
  { value: "REMOTE", label: "Remoto" },
  { value: "HYBRID", label: "Híbrido" },
  { value: "ONSITE", label: "Presencial" },
];

const seniorities = [
  { value: "", label: "Não definido" },
  { value: "INTERN", label: "Estágio" },
  { value: "JUNIOR", label: "Júnior" },
  { value: "MID", label: "Pleno" },
  { value: "SENIOR", label: "Sênior" },
  { value: "LEAD", label: "Líder" },
  { value: "MANAGER", label: "Gestor" },
];

export type GoalFormVariant = "all" | "objective" | "preferences";

/** Hidden inputs keep the fields that this variant does not render, so a partial form never erases data. */
function HiddenGoalFields({ goal, keys }: { goal: CareerGoal | null; keys: string[] }) {
  const values: Record<string, string> = {
    targetRole: goal?.targetRole ?? "",
    alternativeRoles: goal?.alternativeRoles.join(", ") ?? "",
    minSalary: goal?.minSalary?.toString() ?? "",
    desiredSalary: goal?.desiredSalary?.toString() ?? "",
    seniority: goal?.seniority ?? "",
    availability: goal?.availability ?? "",
    cities: goal?.cities.join(", ") ?? "",
    maxDistanceKm: goal?.maxDistanceKm?.toString() ?? "",
    desiredTechs: goal?.desiredTechs.join(", ") ?? "",
    desiredCompanies: goal?.desiredCompanies.join(", ") ?? "",
    interestAreas: goal?.interestAreas.join(", ") ?? "",
    contractTypes: goal?.contractTypes.join(", ") ?? "",
  };

  return (
    <>
      {keys.map((key) => (
        <input key={key} type="hidden" name={key} value={values[key] ?? ""} />
      ))}
      {keys.includes("workModes")
        ? (goal?.workModes ?? []).map((mode) => <input key={mode} type="hidden" name="workModes" value={mode} />)
        : null}
    </>
  );
}

export function GoalForm({
  goal,
  variant = "all",
  submitLabel = "Salvar objetivo",
}: {
  goal: CareerGoal | null;
  variant?: GoalFormVariant;
  submitLabel?: string;
}) {
  const showObjective = variant === "all" || variant === "objective";
  const showPreferences = variant === "all" || variant === "preferences";

  return (
    <ActionForm action={saveGoalAction} className="grid gap-3 md:grid-cols-2">
      {showObjective ? (
        <>
          <Field label="Cargo desejado">
            <Input name="targetRole" required defaultValue={goal?.targetRole ?? ""} placeholder="Analista de Sistemas Jr" />
          </Field>
          <Field label="Cargos alternativos (vírgula)">
            <Input name="alternativeRoles" defaultValue={goal?.alternativeRoles.join(", ") ?? ""} />
          </Field>
          <Field label="Salário mínimo (R$)">
            <Input name="minSalary" type="number" min={0} defaultValue={goal?.minSalary ?? ""} />
          </Field>
          <Field label="Salário desejado (R$)">
            <Input name="desiredSalary" type="number" min={0} defaultValue={goal?.desiredSalary ?? ""} />
          </Field>
          <Field label="Senioridade alvo">
            <Select name="seniority" defaultValue={goal?.seniority ?? ""}>
              {seniorities.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Disponibilidade">
            <Input name="availability" defaultValue={goal?.availability ?? ""} placeholder="Imediata, 30 dias..." />
          </Field>
        </>
      ) : (
        <HiddenGoalFields
          goal={goal}
          keys={["targetRole", "alternativeRoles", "minSalary", "desiredSalary", "seniority", "availability"]}
        />
      )}

      {showPreferences ? (
        <>
          <div className="md:col-span-2">
            <span className="text-xs font-medium text-content-muted">Modalidades aceitas</span>
            <div className="mt-1.5 flex flex-wrap gap-3">
              {workModes.map((mode) => (
                <label key={mode.value} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    name="workModes"
                    value={mode.value}
                    defaultChecked={goal?.workModes.some((item) => item === mode.value) ?? false}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  {mode.label}
                </label>
              ))}
            </div>
          </div>
          <Field label="Cidades desejadas (vírgula)">
            <Input name="cities" defaultValue={goal?.cities.join(", ") ?? ""} placeholder="São Paulo, Campinas" />
          </Field>
          <Field label="Distância máxima (km)">
            <Input name="maxDistanceKm" type="number" min={0} defaultValue={goal?.maxDistanceKm ?? ""} />
          </Field>
          <Field label="Tecnologias desejadas (vírgula)">
            <Input name="desiredTechs" defaultValue={goal?.desiredTechs.join(", ") ?? ""} />
          </Field>
          <Field label="Empresas desejadas (vírgula)">
            <Input name="desiredCompanies" defaultValue={goal?.desiredCompanies.join(", ") ?? ""} />
          </Field>
          <Field label="Áreas de interesse (vírgula)">
            <Input name="interestAreas" defaultValue={goal?.interestAreas.join(", ") ?? ""} placeholder="Suporte, Dados, Backend" />
          </Field>
          <Field label="Tipos de contratação (vírgula)">
            <Input name="contractTypes" defaultValue={goal?.contractTypes.join(", ") ?? ""} placeholder="CLT, PJ" />
          </Field>
        </>
      ) : (
        <HiddenGoalFields
          goal={goal}
          keys={["workModes", "cities", "maxDistanceKm", "desiredTechs", "desiredCompanies", "interestAreas", "contractTypes"]}
        />
      )}

      <div className="md:col-span-2">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}

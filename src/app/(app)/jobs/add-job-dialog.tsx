"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { createJobAction } from "@/app/actions/jobs";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";

export function AddJobDialog() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> Adicionar vaga
      </Button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
          <div className="mt-10 w-full max-w-2xl rounded-xl border border-border-subtle bg-surface-2 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Adicionar vaga ao radar</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="text-content-muted hover:text-content">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-content-muted">
              Cole a descrição original da vaga. O match e a análise são calculados a partir desse conteúdo.
            </p>

            <ActionForm action={createJobAction} resetOnSuccess className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="Cargo">
                <Input name="title" required />
              </Field>
              <Field label="Empresa">
                <Input name="company" required />
              </Field>
              <Field label="Local">
                <Input name="location" placeholder="São Paulo — SP" />
              </Field>
              <Field label="Modalidade">
                <Select name="workMode" defaultValue="">
                  <option value="">Não informada</option>
                  <option value="REMOTE">Remoto</option>
                  <option value="HYBRID">Híbrido</option>
                  <option value="ONSITE">Presencial</option>
                </Select>
              </Field>
              <Field label="Senioridade">
                <Select name="seniority" defaultValue="">
                  <option value="">Não informada</option>
                  <option value="INTERN">Estágio</option>
                  <option value="JUNIOR">Júnior</option>
                  <option value="MID">Pleno</option>
                  <option value="SENIOR">Sênior</option>
                  <option value="LEAD">Líder</option>
                  <option value="MANAGER">Gestor</option>
                </Select>
              </Field>
              <Field label="Link da vaga">
                <Input name="url" placeholder="https://" />
              </Field>
              <Field label="Salário mínimo">
                <Input name="salaryMin" type="number" min={0} />
              </Field>
              <Field label="Salário máximo">
                <Input name="salaryMax" type="number" min={0} />
              </Field>
              <Field label="Tecnologias (vírgula)">
                <Input name="technologies" placeholder="Python, SQL" />
              </Field>
              <Field label="Idioma exigido">
                <Input name="languageReq" placeholder="Inglês:ADVANCED" />
              </Field>
              <Field label="Requisitos obrigatórios (vírgula)" className="md:col-span-2">
                <Input name="requiredSkills" />
              </Field>
              <Field label="Requisitos desejáveis (vírgula)" className="md:col-span-2">
                <Input name="desiredSkills" />
              </Field>
              <Field label="Descrição original" className="md:col-span-2">
                <Textarea name="description" rows={8} required />
              </Field>
              <div className="flex gap-2 md:col-span-2">
                <SubmitButton>Salvar vaga</SubmitButton>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
              </div>
            </ActionForm>
          </div>
        </div>
      ) : null}
    </>
  );
}

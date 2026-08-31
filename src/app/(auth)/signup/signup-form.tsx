"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { signupAction, type AuthState } from "@/app/actions/auth";
import { Button, ErrorState, Field, Input } from "@/components/ui";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending}>
      {pending ? "Criando conta..." : "Criar conta"}
    </Button>
  );
}

export function SignupForm() {
  const [state, formAction] = useActionState<AuthState, FormData>(signupAction, {});

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? <ErrorState title="Não foi possível criar a conta" description={state.error} /> : null}
      <Field label="Nome completo">
        <Input name="name" required autoComplete="name" placeholder="Seu nome" />
      </Field>
      <Field label="E-mail">
        <Input name="email" type="email" required autoComplete="email" placeholder="voce@email.com" />
      </Field>
      <Field label="Senha" hint="Mínimo de 8 caracteres.">
        <Input name="password" type="password" required autoComplete="new-password" minLength={8} placeholder="••••••••" />
      </Field>
      <SubmitButton />
    </form>
  );
}

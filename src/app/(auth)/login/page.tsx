import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.onboardingDone ? "/dashboard" : "/onboarding");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Entrar no JobPilot</h2>
        <p className="mt-1 text-sm text-content-muted">Acesse sua conta para continuar sua busca.</p>
      </div>
      <LoginForm />
      <p className="text-xs text-content-muted">
        Ainda não tem conta?{" "}
        <Link href="/signup" className="text-accent hover:underline">
          Criar conta
        </Link>
      </p>
    </div>
  );
}

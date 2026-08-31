import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SignupForm } from "./signup-form";

export default async function SignupPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.onboardingDone ? "/dashboard" : "/onboarding");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Criar conta</h2>
        <p className="mt-1 text-sm text-content-muted">Leva menos de um minuto. Depois montamos seu perfil juntos.</p>
      </div>
      <SignupForm />
      <p className="text-xs text-content-muted">
        Já tem conta?{" "}
        <Link href="/login" className="text-accent hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}

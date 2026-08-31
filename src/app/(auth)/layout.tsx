import Link from "next/link";
import { Compass } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between border-r border-border-subtle bg-surface-2 p-10 lg:flex">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold">
          <Compass className="h-5 w-5 text-accent" />
          JobPilot
        </Link>
        <div className="max-w-md space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight">
            Seu copiloto inteligente para encontrar, conquistar e acompanhar oportunidades.
          </h1>
          <p className="text-sm text-content-muted">
            Radar de vagas com match explicável, currículos adaptados por vaga, ATS score, simulador de entrevistas e
            acompanhamento completo dos seus processos — tudo sobre os seus dados reais.
          </p>
        </div>
        <p className="text-xs text-content-muted">
          O JobPilot nunca inventa experiências no seu currículo: ele apenas reorganiza e destaca o que você cadastrou.
        </p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}

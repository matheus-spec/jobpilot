"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import type { ActionState } from "@/app/actions/profile";

export function GenerateAiProfileButton({ action }: { action: () => Promise<ActionState> }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <Button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await action();
          if (result.error) toast.error(result.error);
          else toast.success(result.success ?? "Análise gerada.");
          router.refresh();
        })
      }
    >
      <Sparkles className="h-4 w-4" />
      {pending ? "Analisando..." : "Gerar análise de perfil"}
    </Button>
  );
}

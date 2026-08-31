"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import type { ActionState } from "@/app/actions/profile";

export function FinishInterviewButton({
  interviewId,
  action,
}: {
  interviewId: string;
  action: (id: string) => Promise<ActionState>;
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <Button
      type="button"
      variant="secondary"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await action(interviewId);
          if (result.error) toast.error(result.error);
          else toast.success(result.success ?? "Entrevista finalizada.");
          router.refresh();
        })
      }
    >
      {pending ? "Gerando relatório..." : "Finalizar e gerar relatório"}
    </Button>
  );
}

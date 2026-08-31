"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import type { ActionState } from "@/app/actions/profile";

export function RecomputeButton({
  action,
  label = "Recalcular match",
  pendingLabel = "Calculando...",
}: {
  action: () => Promise<ActionState>;
  label?: string;
  pendingLabel?: string;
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
          const result = await action();
          if (result.error) toast.error(result.error);
          else toast.success(result.success ?? "Concluído.");
          router.refresh();
        })
      }
    >
      <RefreshCw className={pending ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
      {pending ? pendingLabel : label}
    </Button>
  );
}

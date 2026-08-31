"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { updateGoalProgressAction } from "@/app/actions/insights";
import { Button } from "@/components/ui";

export function ProgressControl({ goalId, progress }: { goalId: string; progress: number }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function change(delta: number) {
    startTransition(async () => {
      const result = await updateGoalProgressAction(goalId, progress + delta);
      if (result.error) toast.error(result.error);
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-1">
      <Button type="button" size="sm" variant="ghost" disabled={pending || progress === 0} onClick={() => change(-1)} aria-label="Diminuir progresso">
        <Minus className="h-3.5 w-3.5" />
      </Button>
      <span className="text-xs tabular-nums">{progress}</span>
      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => change(1)} aria-label="Aumentar progresso">
        <Plus className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

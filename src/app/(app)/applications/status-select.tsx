"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ApplicationStatus } from "@prisma/client";
import { updateApplicationStatusAction } from "@/app/actions/applications";
import { applicationStatuses } from "@/lib/application-status";
import { Select } from "@/components/ui";

export function StatusSelect({ applicationId, status }: { applicationId: string; status: ApplicationStatus }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <Select
      value={status}
      disabled={pending}
      onChange={(event) => {
        const next = event.target.value as ApplicationStatus;
        startTransition(async () => {
          const result = await updateApplicationStatusAction(applicationId, next);
          if (result.error) toast.error(result.error);
          else toast.success(result.success ?? "Status atualizado.");
          router.refresh();
        });
      }}
      className="text-[11px]"
    >
      {applicationStatuses.map((item) => (
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      ))}
    </Select>
  );
}

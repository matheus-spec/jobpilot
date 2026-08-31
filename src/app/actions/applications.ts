"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ApplicationStatus } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { syncNotifications } from "@/lib/notifications";
import { optionalDate, optionalNumber, optionalString } from "@/lib/utils";
import type { ActionState } from "@/app/actions/profile";
import { applicationStatuses } from "@/lib/application-status";


export async function updateApplicationStatusAction(applicationId: string, status: ApplicationStatus): Promise<ActionState> {
  const user = await requireUser();
  const application = await prisma.application.findFirst({ where: { id: applicationId, userId: user.id } });
  if (!application) return { error: "Candidatura não encontrada." };
  if (application.status === status) return { success: "Status já estava atualizado." };

  await prisma.application.update({
    where: { id: applicationId },
    data: {
      status,
      appliedAt: status === "SENT" && !application.appliedAt ? new Date() : application.appliedAt,
      events: {
        create: {
          title: `Status alterado para ${applicationStatuses.find((item) => item.value === status)?.label ?? status}`,
          fromStatus: application.status,
          toStatus: status,
        },
      },
    },
  });

  await syncNotifications(user.id);
  revalidatePath("/applications");
  revalidatePath(`/applications/${applicationId}`);
  revalidatePath("/dashboard");
  return { success: "Status atualizado." };
}

export async function updateApplicationAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  if (!id) return { error: "Candidatura inválida." };

  const application = await prisma.application.findFirst({ where: { id, userId: user.id } });
  if (!application) return { error: "Candidatura não encontrada." };

  await prisma.application.update({
    where: { id },
    data: {
      contactName: optionalString(formData.get("contactName")),
      contactEmail: optionalString(formData.get("contactEmail")),
      notes: optionalString(formData.get("notes")),
      salaryOffered: optionalNumber(formData.get("salaryOffered")),
      feedback: optionalString(formData.get("feedback")),
      nextActionAt: optionalDate(formData.get("nextActionAt")),
      appliedAt: optionalDate(formData.get("appliedAt")) ?? application.appliedAt,
      resumeId: optionalString(formData.get("resumeId")),
      coverLetterId: optionalString(formData.get("coverLetterId")),
    },
  });

  await syncNotifications(user.id);
  revalidatePath(`/applications/${id}`);
  return { success: "Candidatura atualizada." };
}

export async function addApplicationEventAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const applicationId = optionalString(formData.get("applicationId"));
  const title = optionalString(formData.get("title"));
  if (!applicationId || !title) return { error: "Descreva o evento." };

  const application = await prisma.application.findFirst({ where: { id: applicationId, userId: user.id } });
  if (!application) return { error: "Candidatura não encontrada." };

  await prisma.applicationEvent.create({
    data: { applicationId, title, detail: optionalString(formData.get("detail")) },
  });

  revalidatePath(`/applications/${applicationId}`);
  return { success: "Evento registrado." };
}

export async function deleteApplicationAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = optionalString(formData.get("id"));
  if (!id) return;
  await prisma.application.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/applications");
  redirect("/applications");
}

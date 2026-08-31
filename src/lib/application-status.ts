import type { ApplicationStatus } from "@prisma/client";

export const applicationStatuses: { value: ApplicationStatus; label: string }[] = [
  { value: "INTERESTED", label: "Interesse" },
  { value: "PREPARED", label: "Preparada" },
  { value: "SENT", label: "Enviada" },
  { value: "SCREENING", label: "Triagem" },
  { value: "HR_INTERVIEW", label: "Entrevista RH" },
  { value: "TECH_INTERVIEW", label: "Entrevista técnica" },
  { value: "FINAL_INTERVIEW", label: "Entrevista final" },
  { value: "OFFER", label: "Proposta" },
  { value: "HIRED", label: "Contratado" },
  { value: "REJECTED", label: "Rejeitado" },
  { value: "WITHDRAWN", label: "Desistência" },
  { value: "NO_RESPONSE", label: "Sem resposta" },
];

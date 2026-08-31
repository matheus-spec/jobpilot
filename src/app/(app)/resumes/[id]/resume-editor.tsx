"use client";

import { useState } from "react";
import { Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { saveResumeVersionAction } from "@/app/actions/resumes";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { Button, Card, CardSubtitle, CardTitle, Field, Input, Textarea } from "@/components/ui";
import type { AdaptedResumeContent } from "@/lib/ai/types";

export function resumeToPlainText(content: AdaptedResumeContent): string {
  const lines: string[] = [];
  lines.push(content.headline ?? "");
  lines.push("");
  lines.push("RESUMO");
  lines.push(content.summary);
  lines.push("");
  lines.push("COMPETÊNCIAS");
  lines.push(content.highlightedSkills.join(" · "));
  lines.push("");
  lines.push("EXPERIÊNCIA");
  for (const exp of content.experiences) {
    lines.push(`${exp.role} — ${exp.company} (${exp.period})`);
    for (const bullet of exp.bullets) lines.push(`• ${bullet}`);
    lines.push("");
  }
  lines.push("FORMAÇÃO");
  for (const edu of content.education) lines.push(`${edu.course} — ${edu.institution}${edu.period ? ` (${edu.period})` : ""}`);
  if (content.certifications.length) {
    lines.push("");
    lines.push("CERTIFICAÇÕES");
    for (const cert of content.certifications) lines.push(`• ${cert}`);
  }
  if (content.languages.length) {
    lines.push("");
    lines.push("IDIOMAS");
    for (const language of content.languages) lines.push(`• ${language}`);
  }
  return lines.join("\n").trim();
}

export function ResumeEditor({
  resumeId,
  content,
  targetJobId,
}: {
  resumeId: string;
  content: AdaptedResumeContent;
  targetJobId: string | null;
}) {
  const [draft, setDraft] = useState(JSON.stringify(content, null, 2));
  const plain = resumeToPlainText(content);

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Conteúdo da versão</CardTitle>
          <CardSubtitle>Edite e salve como uma nova versão — o histórico é preservado.</CardSubtitle>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={async () => {
              await navigator.clipboard.writeText(plain);
              toast.success("Currículo copiado em texto puro.");
            }}
          >
            <Copy className="h-3.5 w-3.5" /> Copiar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              const blob = new Blob([plain], { type: "text/plain;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const anchor = document.createElement("a");
              anchor.href = url;
              anchor.download = "curriculo.txt";
              anchor.click();
              URL.revokeObjectURL(url);
            }}
          >
            <Download className="h-3.5 w-3.5" /> Exportar .txt
          </Button>
        </div>
      </div>

      <ActionForm action={saveResumeVersionAction} className="space-y-3">
        <input type="hidden" name="resumeId" value={resumeId} />
        {targetJobId ? <input type="hidden" name="targetJobId" value={targetJobId} /> : null}
        <Field label="Rótulo da nova versão">
          <Input name="label" placeholder="Ajustes manuais" />
        </Field>
        <Textarea name="content" rows={20} value={draft} onChange={(event) => setDraft(event.target.value)} className="font-mono text-[11px]" />
        <SubmitButton>Salvar como nova versão</SubmitButton>
      </ActionForm>
    </Card>
  );
}

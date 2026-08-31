"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { confirmResumeImportAction } from "@/app/actions/resume-import";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { Button, Card, CardSubtitle, CardTitle, Textarea } from "@/components/ui";
import type { ExtractedResume } from "@/lib/resume-import";

export function ImportPanel() {
  const [extraction, setExtraction] = useState<ExtractedResume | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [draft, setDraft] = useState("");
  const router = useRouter();

  async function upload(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/resumes/extract", { method: "POST", body });
      const payload = (await response.json()) as { error?: string; data?: ExtractedResume; notice?: string };
      if (!response.ok || !payload.data) {
        toast.error(payload.error ?? "Falha ao ler o arquivo.");
        return;
      }
      setExtraction(payload.data);
      setDraft(JSON.stringify(payload.data, null, 2));
      setNotice(payload.notice ?? null);
      toast.success("Texto extraído. Revise antes de confirmar.");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <Card className="space-y-3">
      <CardTitle>Importar currículo (PDF, DOCX ou TXT)</CardTitle>
      <CardSubtitle>
        Nada é salvo automaticamente: a extração é exibida para revisão e só é gravada no perfil após a sua confirmação.
      </CardSubtitle>

      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border-subtle px-4 py-6 text-xs text-content-muted hover:border-accent">
        <Upload className="h-4 w-4" />
        {uploading ? "Lendo arquivo..." : "Escolher arquivo (até 5MB)"}
        <input
          type="file"
          accept=".pdf,.docx,.txt,.md"
          className="hidden"
          disabled={uploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
          }}
        />
      </label>

      {extraction ? (
        <div className="space-y-2">
          {notice ? <p className="rounded-lg bg-warn/10 px-3 py-2 text-[11px] text-warn">{notice}</p> : null}
          <p className="text-xs text-content-muted">
            Encontrados: {extraction.experiences.length} experiência(s), {extraction.education.length} formação(ões),{" "}
            {extraction.skills.length} competência(s), {extraction.languages.length} idioma(s).
          </p>
          <Textarea rows={14} value={draft} onChange={(event) => setDraft(event.target.value)} className="font-mono text-[11px]" />
          <ActionForm
            action={async (state, formData) => {
              const result = await confirmResumeImportAction(state, formData);
              if (result.success) {
                setExtraction(null);
                router.refresh();
              }
              return result;
            }}
            className="flex gap-2"
          >
            <input type="hidden" name="payload" value={draft} />
            <SubmitButton>Confirmar e salvar no perfil</SubmitButton>
            <Button type="button" variant="ghost" onClick={() => setExtraction(null)}>
              Descartar
            </Button>
          </ActionForm>
        </div>
      ) : null}
    </Card>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, FileText, MessageSquare, Sparkles, Star, ThumbsDown, ThumbsUp, Wand2 } from "lucide-react";
import { toast } from "sonner";
import type { FeedbackSignal } from "@prisma/client";
import { analyzeJobAction, sendJobFeedbackAction, toggleFavoriteAction } from "@/app/actions/jobs";
import { adaptResumeForJobAction } from "@/app/actions/resumes";
import { generateCoverLetterAction, generateRecruiterMessageAction } from "@/app/actions/messages";
import { Button, Card, CardTitle, Textarea } from "@/components/ui";

type Channel = "linkedin" | "email" | "whatsapp";

export function JobActions({ jobId, isFavorite }: { jobId: string; isFavorite: boolean }) {
  const [pending, startTransition] = useTransition();
  const [generated, setGenerated] = useState<{ title: string; body: string } | null>(null);
  const router = useRouter();

  function run(label: string, fn: () => Promise<{ error?: string; success?: string }>) {
    startTransition(async () => {
      const result = await fn();
      if (result.error) toast.error(result.error);
      else toast.success(result.success ?? label);
      router.refresh();
    });
  }

  function generate(title: string, fn: () => Promise<{ error?: string; success?: string; message?: { body: string }; notice?: string }>) {
    startTransition(async () => {
      const result = await fn();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      if (result.notice) toast.info(result.notice);
      if (result.message) setGenerated({ title, body: result.message.body });
      toast.success(result.success ?? "Conteúdo gerado.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <Card className="space-y-2">
        <CardTitle>Ações</CardTitle>
        <div className="grid gap-2">
          <Button type="button" disabled={pending} onClick={() => run("Análise atualizada.", () => analyzeJobAction(jobId))}>
            <Sparkles className="h-4 w-4" /> Analisar vaga com IA
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={() => run("Currículo adaptado.", () => adaptResumeForJobAction(jobId))}>
            <Wand2 className="h-4 w-4" /> Adaptar currículo para esta vaga
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={() => generate("Carta de apresentação", () => generateCoverLetterAction(jobId))}>
            <FileText className="h-4 w-4" /> Gerar carta de apresentação
          </Button>
          <div className="grid grid-cols-3 gap-2">
            {(["linkedin", "email", "whatsapp"] as Channel[]).map((channel) => (
              <Button
                key={channel}
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => generate(`Mensagem — ${channel}`, () => generateRecruiterMessageAction(jobId, channel))}
              >
                <MessageSquare className="h-3.5 w-3.5" /> {channel}
              </Button>
            ))}
          </div>
          <Button type="button" variant="outline" disabled={pending} onClick={() => run("Favorito atualizado.", () => toggleFavoriteAction(jobId))}>
            <Star className={isFavorite ? "h-4 w-4 fill-accent text-accent" : "h-4 w-4"} />
            {isFavorite ? "Remover dos favoritos" : "Marcar como favorita"}
          </Button>
        </div>
      </Card>

      <Card className="space-y-2">
        <CardTitle>Este resultado faz sentido?</CardTitle>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { signal: "RELEVANT", label: "Vaga relevante", icon: ThumbsUp },
              { signal: "IRRELEVANT", label: "Vaga irrelevante", icon: ThumbsDown },
              { signal: "WRONG_MATCH", label: "Match incorreto", icon: ThumbsDown },
              { signal: "BAD_RECOMMENDATION", label: "Recomendação ruim", icon: ThumbsDown },
            ] as { signal: FeedbackSignal; label: string; icon: typeof ThumbsUp }[]
          ).map((item) => (
            <Button
              key={item.signal}
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => run("Feedback registrado.", () => sendJobFeedbackAction(jobId, item.signal))}
            >
              <item.icon className="h-3.5 w-3.5" /> {item.label}
            </Button>
          ))}
        </div>
      </Card>

      {generated ? (
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <CardTitle>{generated.title}</CardTitle>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={async () => {
                await navigator.clipboard.writeText(generated.body);
                toast.success("Copiado para a área de transferência.");
              }}
            >
              <Copy className="h-3.5 w-3.5" /> Copiar
            </Button>
          </div>
          <Textarea rows={12} value={generated.body} onChange={(event) => setGenerated({ ...generated, body: event.target.value })} />
          <p className="text-[11px] text-content-muted">
            O texto foi salvo no histórico e pode ser vinculado a uma candidatura. Edite antes de enviar.
          </p>
        </Card>
      ) : null}
    </div>
  );
}

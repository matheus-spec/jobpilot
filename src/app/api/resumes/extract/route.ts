import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { extractResume, extractTextFromFile } from "@/lib/resume-import";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Envie um arquivo." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Arquivo maior que 5MB." }, { status: 400 });

  try {
    const text = await extractTextFromFile(file);
    if (text.trim().length < 50) {
      return NextResponse.json({ error: "Não foi possível ler texto suficiente deste arquivo." }, { status: 422 });
    }
    const result = await extractResume(text);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Resume extraction failed", error);
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}

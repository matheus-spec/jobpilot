import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runSearch } from "@/lib/search";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) return NextResponse.json({ interpretation: "", groups: [] });

  try {
    return NextResponse.json(await runSearch(user.id, query));
  } catch (error) {
    console.error("Search failed", error);
    return NextResponse.json({ error: "Falha ao buscar." }, { status: 500 });
  }
}

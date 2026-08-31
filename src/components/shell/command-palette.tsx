"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Loader2, CornerDownLeft } from "lucide-react";
import { navItems } from "@/components/shell/nav-items";

type SearchResult = {
  interpretation: string;
  groups: { label: string; items: { title: string; subtitle: string; href: string }[] }[];
};

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 10);
  }, [open]);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Falha na busca");
        setResult((await response.json()) as SearchResult);
      } catch (err) {
        if ((err as Error).name !== "AbortError") setError("Não foi possível buscar agora. Tente novamente.");
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, open]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      setQuery("");
      router.push(href);
    },
    [router],
  );

  const staticCommands = navItems
    .filter((item) => !query || item.label.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 5);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 min-w-40 items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3 text-xs text-content-muted hover:text-content lg:min-w-72"
      >
        <Search className="h-3.5 w-3.5" />
        <span className="flex-1 text-left">Buscar vagas, candidaturas, ações…</span>
        <kbd className="rounded border border-border-subtle px-1 text-[10px]">Ctrl K</kbd>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label="Fechar busca"
        className="fixed inset-0 z-50 bg-black/50"
        onClick={() => setOpen(false)}
      />
      <div className="fixed left-1/2 top-24 z-50 w-[min(640px,92vw)] -translate-x-1/2 overflow-hidden rounded-xl border border-border-subtle bg-surface-2 shadow-2xl">
        <div className="flex items-center gap-2 border-b border-border-subtle px-4">
          <Search className="h-4 w-4 text-content-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder='Ex.: "vagas de Python remoto acima de 5000" ou "entrevistas desta semana"'
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-content-muted"
          />
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-content-muted" /> : null}
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {error ? <p className="px-2 py-3 text-xs text-danger">{error}</p> : null}

          {result?.interpretation ? (
            <p className="px-2 pb-2 pt-1 text-[11px] text-content-muted">{result.interpretation}</p>
          ) : null}

          {staticCommands.length ? (
            <div className="mb-2">
              <p className="px-2 py-1 text-[10px] uppercase tracking-wide text-content-muted">Navegação</p>
              {staticCommands.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => go(item.href)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-3"
                >
                  <item.icon className="h-4 w-4 text-content-muted" />
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}

          {result?.groups.map((group) => (
            <div key={group.label} className="mb-2">
              <p className="px-2 py-1 text-[10px] uppercase tracking-wide text-content-muted">{group.label}</p>
              {group.items.length ? (
                group.items.map((item) => (
                  <button
                    key={item.href + item.title}
                    type="button"
                    onClick={() => go(item.href)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-surface-3"
                  >
                    <span>
                      <span className="block text-sm">{item.title}</span>
                      <span className="block text-[11px] text-content-muted">{item.subtitle}</span>
                    </span>
                    <CornerDownLeft className="h-3.5 w-3.5 text-content-muted" />
                  </button>
                ))
              ) : (
                <p className="px-2 py-2 text-xs text-content-muted">Nenhum resultado.</p>
              )}
            </div>
          ))}

          {!result && query.length >= 2 && !loading && !error ? (
            <p className="px-2 py-3 text-xs text-content-muted">Buscando…</p>
          ) : null}
        </div>
      </div>
    </>
  );
}

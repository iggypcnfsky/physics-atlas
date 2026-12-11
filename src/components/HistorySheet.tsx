"use client";

import { useEffect, useState } from "react";
import { PenTool, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { DOMAINS, DOMAIN_MAP } from "@/data/domains";
import { loadAllLocalDiagrams, type LocalHistoryEntry } from "@/lib/storage";
import type { DomainId, GeneratedProblem } from "@/types/physics";

interface HistorySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  localEntries: LocalHistoryEntry[];
  onOpenProblem: (problem: GeneratedProblem) => void;
  initialTab?: "catalog" | "history";
}

interface RemoteHistoryResponse {
  source: "postgres" | "local";
  problems: GeneratedProblem[];
  domainStats: Record<string, { total: number; passed: number }>;
}

interface RemoteCatalogResponse {
  source: "postgres" | "local";
  totalCount: number;
  problems: GeneratedProblem[];
}

export function HistorySheet({
  open,
  onOpenChange,
  localEntries,
  onOpenProblem,
  initialTab = "history",
}: HistorySheetProps) {
  const [tab, setTab] = useState<"catalog" | "history">(initialTab);
  const [domainFilter, setDomainFilter] = useState<DomainId | "all">("all");
  const [remote, setRemote] = useState<RemoteHistoryResponse | null>(null);
  const [catalogRemote, setCatalogRemote] =
    useState<RemoteCatalogResponse | null>(null);
  const [remoteFetchedAt, setRemoteFetchedAt] = useState(0);
  const [loading, setLoading] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [historyRes, catalogRes] = await Promise.all([
        fetch("/api/history"),
        fetch("/api/catalog"),
      ]);
      if (historyRes.ok) {
        const data = (await historyRes.json()) as RemoteHistoryResponse;
        setRemote(data);
      }
      if (catalogRes.ok) {
        const cat = (await catalogRes.json()) as RemoteCatalogResponse;
        setCatalogRemote(cat);
      }
      setRemoteFetchedAt(Date.now());
    } catch {
      // Fall back to local entries seamlessly
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([
      fetch("/api/history").then((res) =>
        res.ok ? (res.json() as Promise<RemoteHistoryResponse>) : null
      ),
      fetch("/api/catalog").then((res) =>
        res.ok ? (res.json() as Promise<RemoteCatalogResponse>) : null
      ),
    ])
      .then(([histData, catData]) => {
        if (!active) return;
        if (histData) setRemote(histData);
        if (catData) setCatalogRemote(catData);
        setRemoteFetchedAt(Date.now());
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  const mergeWithLocalDiagrams = (
    remoteLists: GeneratedProblem[][]
  ): GeneratedProblem[] => {
    const map = new Map<string, GeneratedProblem>();
    for (const list of remoteLists) {
      for (const p of list) {
        if (!map.has(p.id)) {
          map.set(p.id, p);
        }
      }
    }
    for (const entry of localEntries) {
      const existing = map.get(entry.problem.id);
      if (!existing) {
        map.set(entry.problem.id, entry.problem);
      } else if (!existing.diagram && entry.problem.diagram) {
        map.set(entry.problem.id, {
          ...existing,
          diagram: entry.problem.diagram,
        });
      }
    }
    const localDiagrams = loadAllLocalDiagrams();
    for (const [id, prob] of map.entries()) {
      const cached = localDiagrams[id];
      if (cached && (!prob.diagram || cached.updatedAt > remoteFetchedAt)) {
        map.set(id, { ...prob, diagram: cached.diagram });
      }
    }
    return Array.from(map.values());
  };

  const mergedCatalog = mergeWithLocalDiagrams([
    catalogRemote?.problems ?? [],
    remote?.problems ?? [],
  ]);

  const filteredCatalog =
    domainFilter === "all"
      ? mergedCatalog
      : mergedCatalog.filter((p) => p.domainIds.includes(domainFilter));

  const mergedProblems = mergeWithLocalDiagrams([remote?.problems ?? []]);

  const localStats = (() => {
    const stats: Record<string, { total: number; passed: number }> = {
      ...(remote?.domainStats ?? {}),
    };
    if (!remote || remote.source === "local") {
      for (const entry of localEntries) {
        for (const d of entry.problem.domainIds) {
          if (!stats[d]) stats[d] = { total: 0, passed: 0 };
          if (entry.stage1 || entry.stage2) {
            stats[d].total += 1;
            if (
              entry.stage2?.isCorrect ||
              (entry.stage1?.score ?? 0) >= 80
            ) {
              stats[d].passed += 1;
            }
          }
        }
      }
    }
    return stats;
  })();

  const renderProblemButton = (prob: GeneratedProblem) => {
    const localMatch = localEntries.find((e) => e.problem.id === prob.id);
    const domainNames = prob.domainIds
      .map((d) => DOMAIN_MAP[d]?.name ?? d)
      .slice(0, 2)
      .join(" · ");

    return (
      <button
        key={prob.id}
        type="button"
        onClick={() => {
          onOpenProblem(prob);
          onOpenChange(false);
        }}
        className="w-full text-left rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] hover:bg-[#F4F4F2] p-3.5 space-y-2 cursor-pointer transition-colors"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="font-semibold leading-snug text-[#111111]">
            {prob.title}
          </span>
          {prob.diagram && (
            <span
              className="inline-flex items-center gap-1 shrink-0 rounded-md border border-[#DCDCD9] bg-[#F7F7F5] px-2 py-0.5 text-[#111111]"
              title="Zadanie zawiera schemat"
            >
              <PenTool className="size-3.5 shrink-0" />
              <span>Schemat</span>
            </span>
          )}
        </div>
        {domainNames && (
          <div className="text-[#666664]">{domainNames}</div>
        )}
        <p className="text-[#666664] line-clamp-2 leading-relaxed">
          {prob.statement}
        </p>
        {localMatch?.stage2 && (
          <div className="font-semibold text-[#111111]">
            {localMatch.stage2.isCorrect
              ? "Rozwiązane poprawnie"
              : `Błąd ${localMatch.stage2.relativeErrorPct ?? "?"}%`}
          </div>
        )}
      </button>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0">
        <SheetHeader className="border-b border-[#DCDCD9] px-4 py-3 sm:px-5 sm:py-4 space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between pr-8">
            <SheetTitle>
              {tab === "history"
                ? "Historia zadań i postępy"
                : "Publiczny katalog zadań"}
            </SheetTitle>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={fetchAll}
              disabled={loading}
              title="Odśwież"
              aria-label="Odśwież"
            >
              <RefreshCw
                className={`size-4 ${loading ? "animate-spin" : ""}`}
              />
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F4F4F2] p-1 text-ui">
            <button
              type="button"
              onClick={() => setTab("history")}
              className={[
                "rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors truncate",
                tab === "history"
                  ? "bg-[#FFFFFF] font-semibold text-[#111111] shadow-xs"
                  : "text-[#666664] hover:text-[#111111]",
              ].join(" ")}
            >
              Historia ({mergedProblems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("catalog")}
              className={[
                "rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors truncate",
                tab === "catalog"
                  ? "bg-[#FFFFFF] font-semibold text-[#111111] shadow-xs"
                  : "text-[#666664] hover:text-[#111111]",
              ].join(" ")}
            >
              Katalog ({mergedCatalog.length})
            </button>
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0 p-4 sm:p-5">
          {tab === "catalog" ? (
            <div className="space-y-4 text-ui">
              <p className="text-[#666664] leading-relaxed">
                Gotowe zadania wygenerowane wcześniej w aplikacji — dostępne dla
                każdego bez klucza API. Kliknij zadanie, aby otworzyć je w stole
                modelowania.
              </p>

              <div className="flex items-center gap-1.5 overflow-x-auto bg-transparent pb-1">
                <button
                  type="button"
                  onClick={() => setDomainFilter("all")}
                  className={[
                    "shrink-0 rounded-xl border px-3 py-1 text-ui cursor-pointer transition-colors",
                    domainFilter === "all"
                      ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                      : "border-[#DCDCD9] bg-[#FFFFFF] text-[#111111] hover:bg-[#F7F7F5]",
                  ].join(" ")}
                >
                  Wszystkie ({mergedCatalog.length})
                </button>
                {DOMAINS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDomainFilter(d.id)}
                    className={[
                      "shrink-0 rounded-xl border px-3 py-1 text-ui cursor-pointer transition-colors",
                      domainFilter === d.id
                        ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                        : "border-[#DCDCD9] bg-[#FFFFFF] text-[#111111] hover:bg-[#F7F7F5]",
                    ].join(" ")}
                  >
                    {d.name}
                  </button>
                ))}
              </div>

              {filteredCatalog.length === 0 ? (
                <div className="rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] p-4 text-[#666664] leading-relaxed">
                  {mergedCatalog.length === 0
                    ? "Publiczny katalog zadań jest jeszcze pusty. Wpisz klucz OpenRouter w Ustawieniach i wygeneruj pierwsze zadanie."
                    : "Brak zadań w wybranym dziale."}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredCatalog.map(renderProblemButton)}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6 text-ui">
              {/* Per-domain stats */}
              <div className="space-y-2">
                <div className="font-semibold">Skuteczność według działów</div>
                {Object.keys(localStats).length === 0 ? (
                  <div className="rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] p-3 text-[#666664]">
                    Rozwiąż pierwsze zadanie, aby zobaczyć statystyki.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {Object.entries(localStats).map(([domainId, st]) => {
                      const dom = DOMAIN_MAP[domainId as DomainId];
                      const pct =
                        st.total > 0
                          ? Math.round((st.passed / st.total) * 100)
                          : 0;
                      return (
                        <div
                          key={domainId}
                          className="flex items-center justify-between rounded-lg border border-[#DCDCD9] bg-[#FFFFFF] px-3 py-2"
                        >
                          <span>{dom?.name ?? domainId}</span>
                          <span className="font-semibold">
                            {st.passed}/{st.total} ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent problems */}
              <div className="space-y-2">
                <div className="font-semibold">
                  Ostatnie zadania ({mergedProblems.length})
                </div>
                {mergedProblems.length === 0 ? (
                  <div className="rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] p-3 text-[#666664]">
                    Brak zapisanych zadań. Otwórz zadanie z katalogu albo wygeneruj
                    nowe.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {mergedProblems.map(renderProblemButton)}
                  </div>
                )}
              </div>
            </div>
          )}
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

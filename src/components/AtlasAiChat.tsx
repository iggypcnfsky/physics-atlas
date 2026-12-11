"use client";

import { useEffect, useRef, useState } from "react";
import {
  Crosshair,
  Gamepad2,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Latex } from "@/components/Latex";
import { DOMAIN_MAP } from "@/data/domains";
import { FORMULA_MAP } from "@/data/formulas";
import { getFormulaGradient } from "@/lib/gradients";
import { ATLAS_LAYOUT } from "@/lib/layout";
import type { AtlasChatApiResult } from "@/lib/problem-sanitizer";
import type { DomainId, GeneratedProblem } from "@/types/physics";

export interface AtlasChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  highlightFormulaIds?: string[];
  focusDomainId?: DomainId;
  gameProblem?: GeneratedProblem | null;
}

interface AtlasAiChatProps {
  messages: AtlasChatMessage[];
  onMessagesChange: React.Dispatch<React.SetStateAction<AtlasChatMessage[]>>;
  openRouterKey: string;
  model: string;
  selectedFormulaIds: string[];
  focusedFormulaId: string | null;
  onFocusCanvas: (
    formulaIds: string[],
    zoomTo: "none" | "formulas" | "domain",
    focusDomainId?: DomainId
  ) => void;
  onOpenGameProblem: (problem: GeneratedProblem) => void;
  onRequireSettings: () => void;
}

const STARTER_PROMPTS = [
  "Mam zadanie: ciało o masie 4 kg zsuwa się z wysokości 5 m bez tarcia. Jaką będzie miało prędkość na dole?",
  "Wytłumacz jak działają i kiedy łączyć równanie Bernoulliego z ciągłością strugi.",
  "Zrób mi zadanie łączące kinematykę z energią kinetyczną do przećwiczenia.",
];

const MATH_TOKEN_RE =
  /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$)/g;

function RichMathText({ text }: { text: string }) {
  const parts = text.split(MATH_TOKEN_RE);

  return (
    <div className="whitespace-pre-wrap leading-relaxed text-[16px]">
      {parts.map((part, idx) => {
        if (!part) return null;
        if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) {
          return (
            <div key={idx} className="my-2 overflow-x-auto text-center">
              <Latex math={part.slice(2, -2).trim()} displayMode />
            </div>
          );
        }
        if (part.startsWith("\\[") && part.endsWith("\\]") && part.length > 4) {
          return (
            <div key={idx} className="my-2 overflow-x-auto text-center">
              <Latex math={part.slice(2, -2).trim()} displayMode />
            </div>
          );
        }
        if (part.startsWith("\\(") && part.endsWith("\\)") && part.length > 4) {
          return <Latex key={idx} math={part.slice(2, -2).trim()} />;
        }
        if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
          return <Latex key={idx} math={part.slice(1, -1).trim()} />;
        }
        return <span key={idx}>{part}</span>;
      })}
    </div>
  );
}

export function AtlasAiChat({
  messages,
  onMessagesChange,
  openRouterKey,
  model,
  selectedFormulaIds,
  focusedFormulaId,
  onFocusCanvas,
  onOpenGameProblem,
  onRequireSettings,
}: AtlasAiChatProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [open, messages.length, sending]);

  const sendPrompt = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    setErrorMsg(null);
    const userMsg: AtlasChatMessage = {
      id: `chat-u-${crypto.randomUUID().slice(0, 8)}`,
      role: "user",
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    onMessagesChange(nextHistory);
    setInput("");
    setSending(true);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (openRouterKey) {
        headers["x-openrouter-key"] = openRouterKey;
      }
      if (model) {
        headers["x-openrouter-model"] = model;
      }

      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          selectedFormulaIds,
          focusedFormulaId,
        }),
      });

      const data = (await res.json()) as Partial<AtlasChatApiResult> & {
        error?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || "Nie udało się połączyć z asystentem AI.");
      }

      const assistantMsg: AtlasChatMessage = {
        id: `chat-a-${crypto.randomUUID().slice(0, 8)}`,
        role: "assistant",
        content: data.reply,
        highlightFormulaIds: data.highlightFormulaIds ?? [],
        focusDomainId: data.focusDomainId,
        gameProblem: data.gameProblem ?? null,
      };

      onMessagesChange((curr) => [...curr, assistantMsg]);

      const highlights = assistantMsg.highlightFormulaIds ?? [];
      if (highlights.length > 0 || data.focusDomainId) {
        onFocusCanvas(
          highlights,
          data.zoomTo ?? (highlights.length > 0 ? "formulas" : "none"),
          data.focusDomainId
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Błąd komunikacji z AI.";
      setErrorMsg(msg);
      if (msg.includes("Brak klucza OpenRouter")) {
        onRequireSettings();
      }
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <div className="fixed bottom-4 right-4 z-30">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-2xl border border-[#111111] bg-[#111111] px-4 py-2.5 text-[16px] font-semibold text-[#FFFFFF] shadow-lg hover:bg-[#111111]/90 transition-colors cursor-pointer"
          aria-label="Otwórz czat z asystentem AI"
          title="Porozmawiaj z AI, wklej własne zadanie lub poproś o wskazanie wzorów"
        >
          <MessageSquare className="size-4" />
          <span>Asystent AI</span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Czat z asystentem fizyki"
      className="fixed bottom-4 right-4 z-30 flex h-[min(580px,calc(100vh-7.5rem))] w-[calc(100vw-2rem)] sm:w-[420px] flex-col overflow-hidden rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] text-[#111111] shadow-xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#DCDCD9] px-4 py-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="size-4 shrink-0" />
          <span className="truncate font-semibold text-[16px]">
            Asystent fizyki
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onMessagesChange([]);
                setErrorMsg(null);
              }}
              className="inline-flex size-8 items-center justify-center rounded-lg text-[#666664] hover:bg-[#F4F4F2] hover:text-[#111111] cursor-pointer"
              title="Wyczyść rozmowę"
              aria-label="Wyczyść rozmowę"
            >
              <RotateCcw className="size-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex size-8 items-center justify-center rounded-lg text-[#666664] hover:bg-[#F4F4F2] hover:text-[#111111] cursor-pointer"
            title="Zwiń czat"
            aria-label="Zwiń czat"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Messages area */}
      <ScrollArea className="flex-1 min-h-0 px-4 py-4">
        <div className="space-y-4 text-[16px]">
          {messages.length === 0 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] p-3.5 text-[#111111]/85 leading-relaxed">
                Wklej treść zadania, zapytaj o dobór wzorów albo poproś o
                wyjaśnienie zależności. Wskażę odpowiednie wzory na mapie,
                przybliżę widok i przygotuję zadanie do stołu modelowania.
              </div>
              <div className="space-y-2">
                {STARTER_PROMPTS.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void sendPrompt(prompt)}
                    className="w-full rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] px-3.5 py-2.5 text-left text-[16px] text-[#111111] hover:bg-[#F4F4F2] transition-colors cursor-pointer leading-snug"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            if (msg.role === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl bg-[#111111] px-4 py-2.5 text-[#FFFFFF] whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const validFormulas = (msg.highlightFormulaIds ?? [])
              .map((id) => FORMULA_MAP[id])
              .filter((f): f is NonNullable<typeof f> => Boolean(f));

            return (
              <div key={msg.id} className="flex justify-start">
                <div className="w-full rounded-2xl border border-[#DCDCD9] bg-[#F7F7F5] p-4 space-y-3 text-[#111111]">
                  <RichMathText text={msg.content} />

                  {msg.focusDomainId && DOMAIN_MAP[msg.focusDomainId] && (
                    <button
                      type="button"
                      onClick={() =>
                        onFocusCanvas([], "domain", msg.focusDomainId)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] px-3 py-1.5 text-[16px] hover:bg-[#F4F4F2] cursor-pointer"
                    >
                      <Crosshair className="size-4" />
                      <span>
                        Pokaż dział: {DOMAIN_MAP[msg.focusDomainId].name}
                      </span>
                    </button>
                  )}

                  {validFormulas.length > 0 && (
                    <div className="space-y-2 border-t border-[#DCDCD9] pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        {validFormulas.map((f) => {
                          const grad = getFormulaGradient(
                            f.domainId,
                            f.id,
                            ATLAS_LAYOUT.positions[f.id]?.indexInDomain ?? 0
                          );
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => onFocusCanvas([f.id], "formulas")}
                              style={{
                                background: grad.background,
                                color: grad.ink,
                                borderColor: grad.borderColor,
                              }}
                              className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-[16px] cursor-pointer hover:opacity-90 transition-opacity"
                              title={`Przybliż na mapie: ${f.name}`}
                            >
                              <span className="font-semibold truncate max-w-[180px]">
                                {f.name}
                              </span>
                              <span className="shrink-0">
                                <Latex math={f.forms[f.defaultTarget].latex} />
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {validFormulas.length >= 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            onFocusCanvas(
                              validFormulas.map((f) => f.id),
                              "formulas"
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCDCD9] bg-[#FFFFFF] px-3 py-1.5 text-[16px] text-[#111111] hover:bg-[#F4F4F2] cursor-pointer"
                        >
                          <Crosshair className="size-4" />
                          <span>Pokaż wszystkie na mapie</span>
                        </button>
                      )}
                    </div>
                  )}

                  {msg.gameProblem && (
                    <div className="border-t border-[#DCDCD9] pt-3 space-y-2">
                      <div className="font-semibold text-[#111111]">
                        {msg.gameProblem.title}
                      </div>
                      <Button
                        onClick={() => onOpenGameProblem(msg.gameProblem!)}
                        className="w-full gap-2 bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85"
                      >
                        <Gamepad2 className="size-4" />
                        <span>Otwórz zadanie w trybie gry</span>
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[#DCDCD9] bg-[#F7F7F5] px-4 py-3 text-[16px] text-[#666664]">
                <Loader2 className="size-4 animate-spin" />
                <span>Analizuję i szukam wzorów na mapie...</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-[#111111] bg-[#FFFFFF] p-3 text-[16px] text-[#111111] flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-[#666664] hover:text-[#111111] cursor-pointer shrink-0"
                aria-label="Zamknij błąd"
              >
                <X className="size-4" />
              </button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="border-t border-[#DCDCD9] bg-[#FFFFFF] p-3 flex items-end gap-2 shrink-0"
      >
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void sendPrompt(input);
            }
          }}
          placeholder="Wpisz pytanie lub treść zadania..."
          className="flex-1 resize-none rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] px-3 py-2 text-[16px] text-[#111111] placeholder:text-[#666664] outline-none focus:border-[#111111]"
        />
        <Button
          type="submit"
          size="icon"
          disabled={sending || !input.trim()}
          className="size-10 shrink-0 bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85"
          title="Wyślij wiadomość"
          aria-label="Wyślij wiadomość"
        >
          {sending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
        </Button>
      </form>
    </section>
  );
}

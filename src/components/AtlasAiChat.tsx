"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Crosshair,
  Gamepad2,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Latex } from "@/components/Latex";
import { MarkdownMath } from "@/components/MarkdownMath";
import { DOMAIN_MAP } from "@/data/domains";
import { FORMULA_MAP } from "@/data/formulas";
import { getFormulaGradient } from "@/lib/gradients";
import { ATLAS_LAYOUT } from "@/lib/layout";
import type {
  AtlasChatAction,
  AtlasChatActionsResult,
} from "@/lib/problem-sanitizer";
import type { DomainId, GeneratedProblem } from "@/types/physics";

export interface AtlasChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  highlightFormulaIds?: string[];
  focusDomainId?: DomainId;
  actions?: AtlasChatAction[];
  gameProblem?: GeneratedProblem | null;
  isStreaming?: boolean;
  streamStatus?: string | null;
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
  onOpenGameProblem: (problem: GeneratedProblem, startEmpty?: boolean) => void;
  onGenerateGameFromFormulas: (
    formulaIds: string[],
    blindSelection?: boolean
  ) => Promise<void>;
  onSelectFormulasOnCanvas: (formulaIds: string[]) => void;
  onRequireSettings: () => void;
}

const STARTER_PROMPTS = [
  "Mam zadanie: ciało o masie 4 kg zsuwa się z wysokości 5 m bez tarcia. Jaką będzie miało prędkość na dole?",
  "Wytłumacz jak działają i kiedy łączyć równanie Bernoulliego z ciągłością strugi.",
  "Zaproponuj mi zadanie łączące kinematykę z energią kinetyczną do rozwiązania w stole modelowym.",
];

export function AtlasAiChat({
  messages,
  onMessagesChange,
  openRouterKey,
  model,
  selectedFormulaIds,
  focusedFormulaId,
  onFocusCanvas,
  onOpenGameProblem,
  onGenerateGameFromFormulas,
  onSelectFormulasOnCanvas,
  onRequireSettings,
}: AtlasAiChatProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [runningActionKey, setRunningActionKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [open, messages]);

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const sendPrompt = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    setErrorMsg(null);
    const userMsg: AtlasChatMessage = {
      id: `chat-u-${crypto.randomUUID().slice(0, 8)}`,
      role: "user",
      content: trimmed,
    };
    const assistantId = `chat-a-${crypto.randomUUID().slice(0, 8)}`;
    const assistantPlaceholder: AtlasChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      isStreaming: true,
      streamStatus: "Analizuję pytanie i łączę się z modelem...",
    };

    const historyForApi = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    onMessagesChange((curr) => [...curr, userMsg, assistantPlaceholder]);
    setInput("");
    setSending(true);

    const controller = new AbortController();
    abortRef.current = controller;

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
          messages: historyForApi,
          selectedFormulaIds,
          focusedFormulaId,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(
          errJson.error || "Nie udało się połączyć z asystentem AI."
        );
      }

      if (!res.body) {
        throw new Error("Brak strumienia odpowiedzi serwera.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const events = sseBuffer.split("\n\n");
        sseBuffer = events.pop() ?? "";

        for (const evt of events) {
          const lines = evt.split("\n");
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const dataStr = line.slice(5).trim();
            if (!dataStr) continue;

            let eventPayload:
              | { type: "delta"; text: string }
              | { type: "status"; text: string }
              | { type: "actions"; payload: AtlasChatActionsResult }
              | { type: "error"; message: string }
              | { type: "done" };
            try {
              eventPayload = JSON.parse(dataStr) as typeof eventPayload;
            } catch {
              continue;
            }

            if (eventPayload.type === "delta") {
              onMessagesChange((curr) =>
                curr.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        content: m.content + eventPayload.text,
                        streamStatus: null,
                      }
                    : m
                )
              );
            } else if (eventPayload.type === "status") {
              onMessagesChange((curr) =>
                curr.map((m) =>
                  m.id === assistantId
                    ? { ...m, streamStatus: eventPayload.text }
                    : m
                )
              );
            } else if (eventPayload.type === "actions") {
              const p = eventPayload.payload;
              onMessagesChange((curr) =>
                curr.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        highlightFormulaIds: p.highlightFormulaIds,
                        focusDomainId: p.focusDomainId,
                        actions: p.actions,
                        gameProblem: p.gameProblem,
                        streamStatus: null,
                        isStreaming: false,
                      }
                    : m
                )
              );
              if (
                p.zoomTo !== "none" &&
                (p.highlightFormulaIds.length > 0 || p.focusDomainId)
              ) {
                onFocusCanvas(p.highlightFormulaIds, p.zoomTo, p.focusDomainId);
              }
            } else if (eventPayload.type === "error") {
              throw new Error(eventPayload.message);
            } else if (eventPayload.type === "done") {
              onMessagesChange((curr) =>
                curr.map((m) =>
                  m.id === assistantId
                    ? { ...m, isStreaming: false, streamStatus: null }
                    : m
                )
              );
            }
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        onMessagesChange((curr) =>
          curr.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  isStreaming: false,
                  streamStatus: null,
                  content: m.content || "(Przerwano odpowiedź)",
                }
              : m
          )
        );
      } else {
        const msg =
          err instanceof Error ? err.message : "Błąd komunikacji z AI.";
        setErrorMsg(msg);
        onMessagesChange((curr) =>
          curr.filter((m) => !(m.id === assistantId && !m.content.trim()))
        );
        if (msg.includes("Brak klucza OpenRouter")) {
          onRequireSettings();
        }
      }
    } finally {
      abortRef.current = null;
      setSending(false);
    }
  };

  const handleActionClick = async (actionKey: string, action: AtlasChatAction) => {
    switch (action.type) {
      case "open_game":
        onOpenGameProblem(action.problem, action.startEmpty ?? true);
        break;
      case "generate_game":
        setErrorMsg(null);
        setRunningActionKey(actionKey);
        try {
          await onGenerateGameFromFormulas(
            action.formulaIds,
            action.blindSelection
          );
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Nie udało się utworzyć zadania."
          );
        } finally {
          setRunningActionKey(null);
        }
        break;
      case "focus_formulas":
        onFocusCanvas(action.formulaIds, "formulas");
        break;
      case "focus_domain":
        onFocusCanvas([], "domain", action.domainId);
        break;
      case "select_formulas":
        onSelectFormulasOnCanvas(action.formulaIds);
        break;
      case "ask_prompt":
        void sendPrompt(action.prompt);
        break;
    }
  };

  if (!open) {
    return (
      <div className="fixed right-3.5 bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] md:bottom-4 md:right-4 z-30">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex size-[44px] md:size-auto items-center justify-center gap-2 rounded-full md:rounded-2xl border border-[#111111] bg-[#111111] p-0 md:px-4 md:py-2.5 text-ui font-semibold text-[#FFFFFF] shadow-lg hover:bg-[#111111]/90 transition-colors cursor-pointer touch-manipulation"
          aria-label="Otwórz czat z asystentem AI"
          title="Porozmawiaj z AI, wklej własne zadanie lub poproś o wskazanie wzorów"
        >
          <MessageSquare className="size-4" />
          <span className="hidden md:inline">Asystent AI</span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Czat z asystentem fizyki"
      className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+14px)] left-3 right-3 md:left-auto md:bottom-4 md:right-4 z-50 flex h-[min(640px,calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-28px))] md:h-[min(640px,calc(100vh-6.5rem))] md:w-[460px] flex-col overflow-hidden rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] text-[#111111] shadow-xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#DCDCD9] px-6 py-4 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="size-4 shrink-0" />
          <span className="truncate font-semibold text-ui">
            Asystent fizyki
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopStreaming();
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
      <ScrollArea className="flex-1 min-h-0 px-6 py-6">
        <div className="space-y-6 pb-4 text-ui">
          {messages.length === 0 && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#DCDCD9] bg-[#F7F7F5] p-5 text-[#111111]/85 leading-[1.75]">
                Wklej treść zadania, zapytaj o dobór wzorów albo poproś o
                wyjaśnienie zależności. Wskażę odpowiednie wzory na mapie,
                przybliżę widok i zaproponuję akcje na stole modelowania.
              </div>
              <div className="space-y-3">
                {STARTER_PROMPTS.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void sendPrompt(prompt)}
                    className="w-full rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] px-4 py-3.5 text-left text-ui text-[#111111] hover:bg-[#F4F4F2] transition-colors cursor-pointer leading-relaxed"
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
                  <div className="max-w-[88%] rounded-2xl bg-[#111111] px-5 py-3.5 text-[#FFFFFF] whitespace-pre-wrap leading-[1.7]">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const validFormulas = (msg.highlightFormulaIds ?? [])
              .map((id) => FORMULA_MAP[id])
              .filter((f): f is NonNullable<typeof f> => Boolean(f));
            const actions = msg.actions ?? [];
            const hasOpenGameAction = actions.some((a) => a.type === "open_game");

            return (
              <div key={msg.id} className="flex justify-start">
                <div className="w-full rounded-2xl border border-[#DCDCD9] bg-[#F7F7F5] p-5 space-y-5 text-[#111111]">
                  {msg.content && <MarkdownMath content={msg.content} />}

                  {msg.isStreaming && (
                    <div className="flex items-center gap-2 text-[#666664]">
                      <Loader2 className="size-4 animate-spin shrink-0" />
                      <span>{msg.streamStatus || "Piszę..."}</span>
                    </div>
                  )}

                  {validFormulas.length > 0 && (
                    <div className="space-y-3 border-t border-[#DCDCD9] pt-4">
                      <div className="flex flex-wrap gap-2">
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
                              className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-ui cursor-pointer hover:opacity-90 transition-opacity"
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
                    </div>
                  )}

                  {actions.length > 0 && (
                    <div className="flex flex-col gap-2.5 border-t border-[#DCDCD9] pt-4">
                      {actions.map((action, aIdx) => {
                        const actionKey = `${msg.id}-act-${aIdx}`;
                        const isBusy = runningActionKey === actionKey;
                        const isPrimaryGame =
                          action.type === "open_game" ||
                          action.type === "generate_game";

                        const icon = isBusy ? (
                          <Loader2 className="size-4 animate-spin shrink-0" />
                        ) : action.type === "open_game" ||
                          action.type === "generate_game" ? (
                          <Gamepad2 className="size-4 shrink-0" />
                        ) : action.type === "focus_formulas" ||
                          action.type === "focus_domain" ? (
                          <Crosshair className="size-4 shrink-0" />
                        ) : action.type === "select_formulas" ? (
                          <CheckCircle2 className="size-4 shrink-0" />
                        ) : (
                          <Sparkles className="size-4 shrink-0" />
                        );

                        return (
                          <Button
                            key={actionKey}
                            variant={isPrimaryGame ? "default" : "outline"}
                            disabled={Boolean(runningActionKey)}
                            onClick={() =>
                              void handleActionClick(actionKey, action)
                            }
                            className={
                              isPrimaryGame
                                ? "w-full justify-start gap-2.5 bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85 h-auto px-4 py-3 text-left whitespace-normal"
                                : "w-full justify-start gap-2.5 bg-[#FFFFFF] border-[#DCDCD9] text-[#111111] hover:bg-[#ECECEB] h-auto px-4 py-3 text-left whitespace-normal"
                            }
                          >
                            {icon}
                            <span>{action.label}</span>
                          </Button>
                        );
                      })}
                    </div>
                  )}

                  {!hasOpenGameAction && msg.gameProblem && (
                    <div className="border-t border-[#DCDCD9] pt-4 space-y-3">
                      <div className="font-semibold text-[#111111]">
                        {msg.gameProblem.title}
                      </div>
                      <Button
                        onClick={() => onOpenGameProblem(msg.gameProblem!, true)}
                        className="w-full gap-2.5 bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85 h-auto py-3"
                      >
                        <Gamepad2 className="size-4" />
                        <span>Otwórz zadanie w trybie gry</span>
                      </Button>
                    </div>
                  )}

                  {actions.length === 0 &&
                    msg.focusDomainId &&
                    DOMAIN_MAP[msg.focusDomainId] && (
                      <button
                        type="button"
                        onClick={() =>
                          onFocusCanvas([], "domain", msg.focusDomainId)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] px-3 py-1.5 text-ui hover:bg-[#F4F4F2] cursor-pointer"
                      >
                        <Crosshair className="size-4" />
                        <span>
                          Pokaż dział: {DOMAIN_MAP[msg.focusDomainId].name}
                        </span>
                      </button>
                    )}
                </div>
              </div>
            );
          })}

          {errorMsg && (
            <div className="rounded-xl border border-[#111111] bg-[#FFFFFF] p-3 text-ui text-[#111111] flex items-center justify-between gap-2">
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
          if (sending) {
            stopStreaming();
          } else {
            void sendPrompt(input);
          }
        }}
        className="border-t border-[#DCDCD9] bg-[#FFFFFF] p-4 flex items-end gap-3 shrink-0"
      >
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (!sending) {
                void sendPrompt(input);
              }
            }
          }}
          placeholder="Wpisz pytanie lub treść zadania..."
          className="flex-1 resize-none rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] px-4 py-3 text-ui text-[#111111] placeholder:text-[#666664] outline-none focus:border-[#111111]"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!sending && !input.trim()}
          className="size-10 shrink-0 bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85"
          title={sending ? "Zatrzymaj generowanie" : "Wyślij wiadomość"}
          aria-label={sending ? "Zatrzymaj generowanie" : "Wyślij wiadomość"}
        >
          {sending ? <Square className="size-4" /> : <Send className="size-4" />}
        </Button>
      </form>
    </section>
  );
}

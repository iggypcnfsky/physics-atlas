"use client";

import { useState } from "react";
import { Check, Database, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { saveLocalSettings, type LocalSettings } from "@/lib/storage";

interface ServerConfigInfo {
  hasServerKey: boolean;
  hasDatabase: boolean;
  defaultModel: string;
  recommendedModels: { id: string; label: string }[];
}

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: LocalSettings;
  onSave: (next: LocalSettings) => void;
  serverConfig: ServerConfigInfo;
}

export function SettingsDialog({
  open,
  onOpenChange,
  settings,
  onSave,
  serverConfig,
}: SettingsDialogProps) {
  const [keyInput, setKeyInput] = useState(settings.openRouterKey);
  const [modelInput, setModelInput] = useState(
    settings.model || serverConfig.defaultModel
  );
  const [savedFlag, setSavedFlag] = useState(false);

  const handleSave = () => {
    const next: LocalSettings = {
      openRouterKey: keyInput.trim(),
      model: modelInput.trim() || serverConfig.defaultModel,
    };
    saveLocalSettings(next);
    onSave(next);
    setSavedFlag(true);
    setTimeout(() => {
      setSavedFlag(false);
      onOpenChange(false);
    }, 400);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ustawienia modelu i połączeń</DialogTitle>
          <DialogDescription>
            Klucz OpenRouter zapisywany jest wyłącznie lokalnie w Twojej
            przeglądarce (BYOK) i wysyłany bezpośrednio w nagłówku zapytania.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-[14px]">
          <div className="rounded-xl border border-[#DCDCD9] bg-[#F6F6F5] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[#666664]">
                <KeyRound className="size-4" />
                <span>Klucz serwerowy OpenRouter</span>
              </span>
              <span className="font-semibold">
                {serverConfig.hasServerKey ? "aktywny" : "brak (wymagany BYOK)"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[#666664]">
                <Database className="size-4" />
                <span>Baza Postgres (Railway)</span>
              </span>
              <span className="font-semibold">
                {serverConfig.hasDatabase ? "połączona" : "tryb lokalny"}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-semibold">
              Twój klucz API OpenRouter (opcjonalny przy kluczu serwerowym)
            </label>
            <Input
              type="password"
              placeholder="sk-or-v1-..."
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="block font-semibold">Model OpenRouter</label>
            <div className="flex flex-wrap gap-1.5">
              {serverConfig.recommendedModels.map((m) => {
                const active = modelInput === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModelInput(m.id)}
                    className={[
                      "rounded-lg border px-2.5 py-1 text-[14px] cursor-pointer transition-colors",
                      active
                        ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                        : "border-[#DCDCD9] bg-[#FFFFFF] text-[#111111] hover:bg-[#F4F4F2]",
                    ].join(" ")}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <Input
              placeholder="Lub wpisz dowolny identyfikator modelu, np. openai/gpt-4o"
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Anuluj
          </Button>
          <Button onClick={handleSave} className="gap-1.5">
            {savedFlag && <Check className="size-4" />}
            <span>{savedFlag ? "Zapisano" : "Zapisz ustawienia"}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

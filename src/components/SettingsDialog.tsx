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
  const [savedFlag, setSavedFlag] = useState(false);

  const deepSeekModel =
    serverConfig.recommendedModels[0] ?? {
      id: serverConfig.defaultModel || "deepseek/deepseek-v4.1-flash-1017",
      label: "DeepSeek V4.1 Flash",
    };
  const aiActive = Boolean(keyInput.trim() || serverConfig.hasServerKey);

  const handleSave = () => {
    const next: LocalSettings = {
      openRouterKey: keyInput.trim(),
      model: deepSeekModel.id,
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
            Bez klucza OpenRouter możesz przeglądać atlas wzorów oraz rozwiązywać
            zadania z publicznego katalogu. Po wpisaniu własnego klucza odblokujesz
            czat AI, generator nowych zadań oraz rysowanie schematów (BYOK — klucz
            zapisywany wyłącznie lokalnie).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-[16px]">
          <div className="rounded-xl border border-[#DCDCD9] bg-[#F6F6F5] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[#666664]">
                <KeyRound className="size-4" />
                <span>Tryb AI</span>
              </span>
              <span className="font-semibold">
                {aiActive ? "aktywny" : "wyłączony (bez klucza AI)"}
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
              Twój klucz API OpenRouter
            </label>
            <Input
              type="password"
              placeholder="sk-or-v1-..."
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-semibold">Model OpenRouter</label>
            <div className="rounded-xl border border-[#111111] bg-[#111111] text-[#FFFFFF] px-3 py-2 flex items-center justify-between gap-2">
              <span className="font-semibold">{deepSeekModel.label}</span>
              <span className="text-[#FFFFFF]/70 truncate">{deepSeekModel.id}</span>
            </div>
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

import { NextRequest } from "next/server";

export const DEFAULT_OPENROUTER_MODEL = "deepseek/deepseek-v4.1-flash-1017";

export const RECOMMENDED_MODELS = [
  { id: "deepseek/deepseek-v4.1-flash-1017", label: "DeepSeek V4.1 Flash (domyślny)" },
  { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (szybki)" },
  { id: "anthropic/claude-sonnet-4", label: "Claude Sonnet 4 (precyzyjny)" },
  { id: "openai/gpt-4o-mini", label: "GPT-4o mini (ekonomiczny)" },
];

interface RateEntry {
  count: number;
  resetAt: number;
}

const serverRateStore = new Map<string, RateEntry>();
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

export function resolveOpenRouterAuth(req: NextRequest): {
  apiKey: string | null;
  model: string;
  usingServerKey: boolean;
} {
  const byokKey = req.headers.get("x-openrouter-key")?.trim() || "";
  const serverKey = process.env.OPENROUTER_API_KEY?.trim() || "";
  const requestedModel = req.headers.get("x-openrouter-model")?.trim() || "";
  const defaultModel =
    process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;

  if (byokKey) {
    return {
      apiKey: byokKey,
      model: requestedModel || defaultModel,
      usingServerKey: false,
    };
  }

  return {
    apiKey: serverKey || null,
    model: requestedModel || defaultModel,
    usingServerKey: Boolean(serverKey),
  };
}

export function checkServerRateLimit(req: NextRequest): boolean {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  const now = Date.now();
  const existing = serverRateStore.get(ip);

  if (!existing || now > existing.resetAt) {
    serverRateStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (existing.count >= RATE_LIMIT_MAX) {
    return false;
  }

  existing.count += 1;
  return true;
}

export function extractJsonObject<T>(raw: string): T {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("Odpowiedź modelu nie zawiera poprawnego obiektu JSON.");
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
}

export type OpenRouterChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

async function fetchOpenRouterCompletion(options: {
  apiKey: string;
  model: string;
  messages: OpenRouterChatMessage[];
  temperature?: number;
  stream: boolean;
  signal?: AbortSignal;
}): Promise<Response> {
  const payload: Record<string, unknown> = {
    model: options.model,
    temperature: options.temperature ?? 0.4,
    messages: options.messages,
    stream: options.stream,
  };
  if (!options.stream) {
    payload.response_format = { type: "json_object" };
  }

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://physics-atlas.up.railway.app",
      "X-Title": "Atlas Fizyki",
    },
    body: JSON.stringify(payload),
    signal: options.signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 401 || res.status === 403) {
      throw new Error("Nieprawidłowy lub odrzucony klucz OpenRouter.");
    }
    if (res.status === 402) {
      throw new Error("Brak środków na koncie OpenRouter.");
    }
    if (res.status === 429) {
      throw new Error("Przekroczono limit zapytań OpenRouter — spróbuj za chwilę.");
    }
    throw new Error(
      `Błąd OpenRouter (${res.status}): ${text.slice(0, 180) || "brak szczegółów"}`
    );
  }

  return res;
}

async function postOpenRouterJson<T>(options: {
  apiKey: string;
  model: string;
  messages: OpenRouterChatMessage[];
  temperature?: number;
}): Promise<T> {
  const res = await fetchOpenRouterCompletion({
    ...options,
    stream: false,
  });

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Model OpenRouter zwrócił pustą odpowiedź.");
  }

  return extractJsonObject<T>(content);
}

export async function openOpenRouterChatStream(options: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: { role: "user" | "assistant"; content: string }[];
  temperature?: number;
  signal?: AbortSignal;
}): Promise<Response> {
  const res = await fetchOpenRouterCompletion({
    apiKey: options.apiKey,
    model: options.model,
    temperature: options.temperature,
    stream: true,
    signal: options.signal,
    messages: [
      { role: "system", content: options.systemPrompt },
      ...options.messages,
    ],
  });
  if (!res.body) {
    throw new Error("Strumień odpowiedzi OpenRouter jest pusty.");
  }
  return res;
}

export async function callOpenRouterJson<T>(options: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<T> {
  return postOpenRouterJson<T>({
    apiKey: options.apiKey,
    model: options.model,
    temperature: options.temperature,
    messages: [
      { role: "system", content: options.systemPrompt },
      { role: "user", content: options.userPrompt },
    ],
  });
}

export async function callOpenRouterChatJson<T>(options: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: { role: "user" | "assistant"; content: string }[];
  temperature?: number;
}): Promise<T> {
  return postOpenRouterJson<T>({
    apiKey: options.apiKey,
    model: options.model,
    temperature: options.temperature,
    messages: [
      { role: "system", content: options.systemPrompt },
      ...options.messages,
    ],
  });
}

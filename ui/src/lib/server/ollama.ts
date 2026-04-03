import { getResolvedOllamaConfig } from "@/lib/server/config";
import type { SettingsData } from "@/lib/types";

export type OllamaChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type OllamaResult = {
  ok: boolean;
  model: string;
  error?: string;
};

export type OllamaGenerateResult = OllamaResult & {
  response?: string;
};

export type OllamaChatResult = OllamaResult & {
  response?: string;
};

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateWithOllama(
  prompt: string,
  options?: {
    settings?: SettingsData;
    temperature?: number;
  },
): Promise<OllamaGenerateResult> {
  const ollama = await getResolvedOllamaConfig(options?.settings);
  const body: Record<string, unknown> = {
    model: ollama.model,
    prompt,
    stream: false,
  };

  if (typeof options?.temperature === "number") {
    body.options = { temperature: options.temperature };
  }

  try {
    const response = await fetchWithTimeout(
      ollama.generateUrl,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      ollama.timeoutMs,
    );

    if (!response.ok) {
      return {
        ok: false,
        model: ollama.model,
        error: `Ollama returned ${response.status}.`,
      };
    }

    const data = (await response.json()) as { response?: string };
    if (!data.response) {
      return {
        ok: false,
        model: ollama.model,
        error: "Ollama returned an empty response.",
      };
    }

    return {
      ok: true,
      model: ollama.model,
      response: data.response,
    };
  } catch (error) {
    return {
      ok: false,
      model: ollama.model,
      error: error instanceof Error ? error.message : "Ollama request failed.",
    };
  }
}

export async function chatWithOllama(
  messages: OllamaChatMessage[],
  options?: {
    settings?: SettingsData;
    temperature?: number;
  },
): Promise<OllamaChatResult> {
  const ollama = await getResolvedOllamaConfig(options?.settings);
  const body: Record<string, unknown> = {
    model: ollama.model,
    messages,
    stream: false,
  };

  if (typeof options?.temperature === "number") {
    body.options = { temperature: options.temperature };
  }

  try {
    const response = await fetchWithTimeout(
      `${ollama.baseUrl}/api/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      ollama.timeoutMs,
    );

    if (!response.ok) {
      return {
        ok: false,
        model: ollama.model,
        error: `Ollama returned ${response.status}.`,
      };
    }

    const data = (await response.json()) as {
      message?: {
        content?: string;
      };
    };

    if (!data.message?.content) {
      return {
        ok: false,
        model: ollama.model,
        error: "Ollama returned an empty chat response.",
      };
    }

    return {
      ok: true,
      model: ollama.model,
      response: data.message.content,
    };
  } catch (error) {
    return {
      ok: false,
      model: ollama.model,
      error: error instanceof Error ? error.message : "Ollama chat request failed.",
    };
  }
}

export async function testOllamaConnection(settings?: SettingsData) {
  const ollama = await getResolvedOllamaConfig(settings);

  try {
    const response = await fetchWithTimeout(
      `${ollama.baseUrl}/api/tags`,
      { method: "GET" },
      ollama.timeoutMs,
    );

    if (!response.ok) {
      return {
        ok: false,
        model: ollama.model,
        models: [] as string[],
        error: `Ollama returned ${response.status}.`,
      };
    }

    const data = (await response.json()) as {
      models?: Array<{ name?: string; model?: string }>;
    };

    const models = (data.models || [])
      .map((item) => item.name || item.model || "")
      .filter(Boolean);

    return {
      ok: true,
      model: ollama.model,
      models,
      modelAvailable: models.some((name) => name === ollama.model || name.startsWith(`${ollama.model}:`)),
    };
  } catch (error) {
    return {
      ok: false,
      model: ollama.model,
      models: [] as string[],
      error: error instanceof Error ? error.message : "Could not reach Ollama.",
    };
  }
}

export async function apiFetch<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (!response.ok) {
    const text = await response.text();
    let parsedError = "";

    try {
      const parsed = JSON.parse(text) as { error?: string };
      parsedError = parsed.error || "";
    } catch {
      // Fall through to the plain-text error below.
    }

    throw new Error(parsedError || text || `Request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

export function jsonRequest(body: unknown, init?: RequestInit): RequestInit {
  return {
    ...init,
    body: JSON.stringify(body),
  };
}

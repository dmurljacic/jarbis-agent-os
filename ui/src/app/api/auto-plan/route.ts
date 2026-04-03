import { NextRequest, NextResponse } from "next/server";

const backendBaseUrl = process.env.JARBIS_BACKEND_URL?.trim() || "http://127.0.0.1:8000";

export async function POST(request: NextRequest) {
  const body = await request.json();

  try {
    const response = await fetch(`${backendBaseUrl}/api/auto-plan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const text = await response.text();
    let parsed: unknown = {};

    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { error: text || "Auto-plan request failed." };
    }

    if (!response.ok) {
      const payload = parsed as { error?: string; detail?: string };
      return NextResponse.json(
        {
          error: payload.error || payload.detail || `Auto-plan request failed with status ${response.status}.`,
        },
        { status: response.status },
      );
    }

    return NextResponse.json(parsed);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Could not reach the Python auto-plan backend.",
      },
      { status: 503 },
    );
  }
}

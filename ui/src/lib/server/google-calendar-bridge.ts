import { spawn } from "child_process";
import { delimiter, join } from "path";
import { getRuntimeEnvironment } from "@/lib/server/persistence";

export type GoogleCalendarBridgeResponse = {
  ok: boolean;
  error?: string;
  events?: Array<Record<string, unknown>>;
  event?: Record<string, unknown>;
  calendars?: Array<Record<string, unknown>>;
};

function parseBridgeResponse(stdout: string): GoogleCalendarBridgeResponse | null {
  const trimmed = stdout.trim();
  if (!trimmed) {
    return null;
  }

  try {
    return JSON.parse(trimmed) as GoogleCalendarBridgeResponse;
  } catch {
    return null;
  }
}

export async function runGoogleCalendarBridge(
  action: "list-calendars" | "list-events" | "create-event",
  payload: Record<string, unknown>,
): Promise<GoogleCalendarBridgeResponse> {
  const runtime = getRuntimeEnvironment();
  const projectRoot = runtime.roots.project;
  const preferredPython = join(projectRoot, "venv", "bin", "python3");
  const scriptPath = join(projectRoot, "scripts", "google_calendar_bridge.py");

  const attempts = [preferredPython, "python3"];
  let lastError = "Calendar bridge failed.";

  for (const python of attempts) {
    const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve) => {
      const child = spawn(python, [scriptPath, action], {
        cwd: projectRoot,
        env: {
          ...process.env,
          PYTHONPATH: [projectRoot, process.env.PYTHONPATH].filter(Boolean).join(delimiter),
        },
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (data) => {
        stdout += data.toString();
      });

      child.stderr.on("data", (data) => {
        stderr += data.toString();
      });

      child.on("close", (code) => {
        resolve({ code, stdout, stderr });
      });

      child.on("error", (error) => {
        resolve({ code: 1, stdout: "", stderr: error.message });
      });

      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    });

    const parsed = parseBridgeResponse(result.stdout);

    if (result.code === 0) {
      return parsed || { ok: false, error: "Failed to parse calendar bridge output." };
    }

    lastError = parsed?.error || result.stderr || result.stdout || lastError;
    if (python === attempts[attempts.length - 1]) {
      return parsed || { ok: false, error: lastError };
    }
  }

  return { ok: false, error: lastError };
}

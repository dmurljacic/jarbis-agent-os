export function FeedbackMessage({
  tone = "neutral",
  message,
}: {
  tone?: "neutral" | "success" | "error";
  message: string;
}) {
  const styles = {
    neutral: "border-border bg-background text-muted-foreground",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
    error: "border-rose-200 bg-rose-50 text-rose-900",
  } as const;

  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      className={`rounded-2xl border px-4 py-3 text-sm ${styles[tone]}`}
    >
      {message}
    </p>
  );
}

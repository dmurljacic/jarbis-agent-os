export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="h-3 w-24 rounded-full bg-muted" />
        <div className="h-10 w-72 rounded-2xl bg-muted" />
        <div className="h-4 w-[32rem] max-w-full rounded-full bg-muted" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-36 rounded-3xl border border-border bg-card/70" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-80 rounded-3xl border border-border bg-card/70" />
        <div className="h-80 rounded-3xl border border-border bg-card/70" />
      </div>
    </div>
  );
}

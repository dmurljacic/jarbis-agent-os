import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="rounded-3xl border border-border bg-card p-8">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        The page or record you asked for does not exist anymore. It may have been deleted or the URL may be out of date.
      </p>
      <div className="mt-5">
        <Link href="/">
          <Button>Return home</Button>
        </Link>
      </div>
    </div>
  );
}

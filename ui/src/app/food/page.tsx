import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const foodLinks = [
  {
    title: "Meal plan",
    detail: "Plan the week and keep dinner decisions calm.",
    href: "/meal-plan",
  },
  {
    title: "Grocery list",
    detail: "Open the grouped shopping list with recipe context.",
    href: "/grocery",
  },
  {
    title: "Recipes",
    detail: "Review ingestion, edit recipes, and build the library.",
    href: "/recipes",
  },
];

export default function FoodModulePage() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Food"
        title="Food planning"
        description="ChefBoyarbis keeps recipes, meal planning, and groceries connected so the food workflow feels like one module."
      />

      <section className="grid gap-4 md:grid-cols-3">
        {foodLinks.map((item) => (
          <Link key={item.title} href={item.href} className="block rounded-[1.75rem] border border-border bg-card/90 p-5 transition hover:border-primary/30 hover:bg-primary/5">
            <div className="text-lg font-semibold">{item.title}</div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.detail}</p>
          </Link>
        ))}
      </section>

      <Card className="rounded-[1.75rem] border-border bg-card/90">
        <CardHeader>
          <CardTitle>How this module works</CardTitle>
          <CardDescription>ChefBoyarbis leads the flow, while Alfred helps prioritize prep and follow-up work when planning turns into action items.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm leading-6 text-muted-foreground">
          Food remains human-readable and practical: recipes feed meal planning, meal planning feeds groceries, and any real work can become tasks without leaving the module.
        </CardContent>
      </Card>
    </div>
  );
}

export const dynamic = "force-dynamic";

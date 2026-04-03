import { GroceryPageClient } from "@/components/grocery/grocery-page-client";
import { listGroceryItems, listRecipes } from "@/lib/server/store";

export default async function GroceryPage() {
  const [items, recipes] = await Promise.all([listGroceryItems(), listRecipes()]);
  return <GroceryPageClient initialItems={items} recipes={recipes} />;
}
export const dynamic = "force-dynamic";

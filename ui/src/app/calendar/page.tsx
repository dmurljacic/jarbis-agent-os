import { CalendarPageClient } from "@/components/calendar/calendar-page-client";
import { getCalendarViewData } from "@/lib/server/calendar";
import { getMealPlan, listRecipes } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const [calendarData, mealPlan, recipes] = await Promise.all([
    getCalendarViewData(),
    getMealPlan(),
    listRecipes(),
  ]);

  return <CalendarPageClient initialData={calendarData} initialMealPlan={mealPlan} recipes={recipes} />;
}

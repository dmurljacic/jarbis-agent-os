import type {
  AssistantCalendarAction,
  CalendarDefinition,
  CalendarDisplayItem,
  CalendarEvent,
  CalendarFilterState,
  CalendarFilterPreset,
  CalendarFilterSource,
  CalendarProvider,
  CalendarRecurringRule,
  CalendarSourcePreference,
  CalendarSyncState,
  CalendarViewData,
  CalendarVisibilityPreference,
  CalendarWriteRequest,
  ConnectedCalendar,
  MealPlan,
  SettingsData,
} from "@/lib/types";
import { getIntegrationFieldValue } from "@/lib/server/config";
import { getPersistenceAdapter } from "@/lib/server/persistence";
import { runGoogleCalendarBridge } from "@/lib/server/google-calendar-bridge";
import { generateWithOllama } from "@/lib/server/ollama";
import { getMealPlan, getSettings } from "@/lib/server/store";

type CalendarFile = {
  calendars?: CalendarDefinition[];
  events?: CalendarEvent[];
  visibilityPreferences?: CalendarVisibilityPreference[];
  sourcePreferences?: CalendarSourcePreference[];
  filterPresets?: CalendarFilterPreset[];
};

const persistence = getPersistenceAdapter();
const FILTER_SOURCES: CalendarFilterSource[] = ["personal", "meal_plan", "money", "task", "assistant", "calendar"];

function nowIso() {
  return new Date().toISOString();
}

function createId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function asBoolean(value: string) {
  return value.trim().toLowerCase() === "true";
}

function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
}

function toDateTime(date: string, time = "00:00") {
  return `${date}T${time}:00`;
}

function normalizeCalendarEvent(input: Partial<CalendarEvent>): CalendarEvent {
  const createdAt = input.createdAt || nowIso();
  return {
    id: input.id || createId("calendar_event"),
    calendarId: input.calendarId || "meal_planning",
    title: (input.title || "").trim() || "Untitled event",
    start: input.start || nowIso(),
    end: input.end || input.start || nowIso(),
    allDay: Boolean(input.allDay),
    description: input.description || "",
    location: input.location || "",
    provider: (input.provider as CalendarProvider) || "local",
    providerEventId: input.providerEventId || "",
    sourceModule: input.sourceModule || "assistant",
    linkedItemId: input.linkedItemId || "",
    recurrenceRule: normalizeRecurrenceRule(input.recurrenceRule),
    syncState: (input.syncState as CalendarSyncState) || "local",
    errorMessage: input.errorMessage || "",
    createdAt,
    updatedAt: input.updatedAt || createdAt,
  };
}

async function readCalendarFile(): Promise<CalendarFile> {
  return persistence.readDocument<CalendarFile>("calendar", {
    calendars: [],
    events: [],
    visibilityPreferences: [],
    sourcePreferences: [],
    filterPresets: [],
  });
}

async function writeCalendarFile(data: CalendarFile) {
  await persistence.writeDocument("calendar", data);
}

function defaultCalendars(settings: SettingsData): CalendarDefinition[] {
  const writesEnabled = asBoolean(getIntegrationFieldValue(settings, "google-calendar", "enableWrites", "false"));
  const personalCalendarId = getIntegrationFieldValue(settings, "google-calendar", "personalCalendarId", "primary");
  const tasksCalendarId = getIntegrationFieldValue(settings, "google-calendar", "tasksCalendarId", "");
  const mealPlanningCalendarId = getIntegrationFieldValue(settings, "google-calendar", "mealPlanningCalendarId", "");
  const moneyCalendarId = getIntegrationFieldValue(settings, "google-calendar", "moneyCalendarId", "");

  return [
    {
      id: "personal",
      label: "Personal",
      provider: personalCalendarId ? "google" : "local",
      providerCalendarId: personalCalendarId,
      writable: false,
      readOnly: true,
      sourceModule: "personal",
      color: "#64748b",
    },
    {
      id: "tasks",
      label: "Tasks & planning",
      provider: tasksCalendarId ? "google" : "local",
      providerCalendarId: tasksCalendarId,
      writable: writesEnabled,
      readOnly: !writesEnabled,
      sourceModule: "task",
      color: "#2563eb",
    },
    {
      id: "meal_planning",
      label: "Meal planning",
      provider: mealPlanningCalendarId ? "google" : "local",
      providerCalendarId: mealPlanningCalendarId,
      writable: true,
      readOnly: false,
      sourceModule: "meal_plan",
      color: "#16a34a",
    },
    {
      id: "money",
      label: "Money",
      provider: moneyCalendarId ? "google" : "local",
      providerCalendarId: moneyCalendarId,
      writable: false,
      readOnly: true,
      sourceModule: "money",
      color: "#b45309",
    },
  ];
}

function normalizeColor(value: string | undefined, fallback: string) {
  return value?.trim() || fallback;
}

function uniqueStrings(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

function uniqueFilterSources(values: CalendarFilterSource[]) {
  return [...new Set(values.filter((value): value is CalendarFilterSource => FILTER_SOURCES.includes(value)))];
}

function defaultVisibleCalendarIds(connectedCalendars: ConnectedCalendar[]) {
  return connectedCalendars
    .filter((calendar) => calendar.metadata.isVisibleByDefault || calendar.metadata.isPrimary)
    .map((calendar) => calendar.id);
}

function defaultVisibleSources() {
  return [...FILTER_SOURCES];
}

function normalizeRecurrenceRule(rule?: Partial<CalendarRecurringRule>) {
  if (!rule?.frequency) {
    return undefined;
  }

  return {
    frequency: rule.frequency,
    interval: Math.max(1, Number(rule.interval) || 1),
    count: rule.count ? Math.max(1, Number(rule.count)) : undefined,
    until: rule.until || undefined,
  } satisfies CalendarRecurringRule;
}

function recurrenceToGoogleRRule(rule?: CalendarRecurringRule) {
  if (!rule) {
    return undefined;
  }

  const segments = [
    `FREQ=${rule.frequency.toUpperCase()}`,
    `INTERVAL=${rule.interval}`,
  ];

  if (rule.count) {
    segments.push(`COUNT=${rule.count}`);
  }

  if (rule.until) {
    const until = rule.until.includes("T")
      ? new Date(rule.until).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")
      : `${rule.until.replace(/-/g, "")}T235959Z`;
    segments.push(`UNTIL=${until}`);
  }

  return [`RRULE:${segments.join(";")}`];
}

function sourceCategoryFromContext(sourceModule: CalendarDefinition["sourceModule"], calendarId: string, calendar?: ConnectedCalendar): CalendarFilterSource {
  if (sourceModule === "assistant") {
    return "assistant";
  }

  if (sourceModule === "meal_plan" || sourceModule === "meal_prep") {
    return "meal_plan";
  }

  if (sourceModule === "money") {
    return "money";
  }

  if (sourceModule === "task") {
    return "task";
  }

  if (calendarId === "personal" || calendar?.metadata.moduleBadges.includes("Personal")) {
    return "personal";
  }

  return "calendar";
}

function resolveActivePresetId(filterState: Pick<CalendarFilterState, "visibleCalendarIds" | "visibleSources">, presets: CalendarFilterPreset[]) {
  const calendarKey = [...filterState.visibleCalendarIds].sort().join("|");
  const sourceKey = [...filterState.visibleSources].sort().join("|");
  return presets.find((preset) =>
    [...preset.visibleCalendarIds].sort().join("|") === calendarKey
    && [...preset.visibleSources].sort().join("|") === sourceKey,
  )?.id || "";
}

function sourceModuleForConnectedCalendar(calendar: ConnectedCalendar): CalendarDefinition["sourceModule"] {
  if (calendar.metadata.moduleBadges.includes("Meal planning")) {
    return "meal_plan";
  }

  if (calendar.metadata.moduleBadges.includes("Money")) {
    return "money";
  }

  if (calendar.metadata.moduleBadges.includes("Tasks")) {
    return "task";
  }

  return "calendar";
}

function localConnectedCalendars(routingCalendars: CalendarDefinition[]): ConnectedCalendar[] {
  return routingCalendars.map((calendar) => ({
    id: `local:${calendar.id}`,
    name: calendar.label,
    metadata: {
      provider: "local",
      externalCalendarId: calendar.id,
      description: `${calendar.label} inside Jarbis`,
      color: calendar.color,
      isPrimary: calendar.id === "personal",
      isReadOnly: calendar.readOnly,
      isWritable: calendar.writable,
      accessRole: calendar.writable ? "writer" : "reader",
      isVisibleByDefault: true,
      isConnected: true,
      moduleBadges: [calendar.sourceModule === "personal" ? "Personal" : calendar.label],
    },
  }));
}

async function googleConnectedCalendars(settings: SettingsData): Promise<{
  calendars: ConnectedCalendar[];
  providerStatus: CalendarViewData["sync"]["providerStatus"];
  providerDetail: string;
}> {
  const personalCalendarId = getIntegrationFieldValue(settings, "google-calendar", "personalCalendarId", "primary");
  const tasksCalendarId = getIntegrationFieldValue(settings, "google-calendar", "tasksCalendarId", "");
  const mealPlanningCalendarId = getIntegrationFieldValue(settings, "google-calendar", "mealPlanningCalendarId", "");
  const moneyCalendarId = getIntegrationFieldValue(settings, "google-calendar", "moneyCalendarId", "");
  const moduleBadgesById = new Map<string, string[]>();

  [
    [personalCalendarId, "Personal"],
    [tasksCalendarId, "Tasks"],
    [mealPlanningCalendarId, "Meal planning"],
    [moneyCalendarId, "Money"],
  ].forEach(([id, badge]) => {
    if (!id) {
      return;
    }
    const existing = moduleBadgesById.get(id) || [];
    existing.push(badge);
    moduleBadgesById.set(id, existing);
  });

  const response = await runGoogleCalendarBridge("list-calendars", {});
  if (!response.ok) {
    return {
      calendars: [],
      providerStatus: "not_connected",
      providerDetail: String(response.error || "Google Calendar is not available."),
    };
  }

  const seenCalendarIds = new Set<string>();
  const calendars = Array.isArray(response.calendars) ? response.calendars
    .map((calendar): ConnectedCalendar | null => {
      const externalCalendarId = String(calendar.id || "");
      if (!externalCalendarId || seenCalendarIds.has(externalCalendarId)) {
        return null;
      }

      seenCalendarIds.add(externalCalendarId);
      const accessRole = String(calendar.accessRole || "reader") as ConnectedCalendar["metadata"]["accessRole"];
      const isReadOnly = accessRole === "reader" || accessRole === "freeBusyReader";
      const moduleBadges = uniqueStrings(moduleBadgesById.get(externalCalendarId) || []);
      return {
        id: `google:${externalCalendarId}`,
        name: String(calendar.summaryOverride || calendar.summary || "Google Calendar"),
        metadata: {
          provider: "google" as const,
          externalCalendarId,
          description: String(calendar.description || ""),
          color: normalizeColor(String(calendar.backgroundColor || ""), "#64748b"),
          isPrimary: Boolean(calendar.primary),
          isReadOnly,
          isWritable: !isReadOnly,
          accessRole,
          isVisibleByDefault: Boolean(moduleBadges.length) || Boolean(calendar.primary) || (calendar.hidden ? false : calendar.selected !== false),
          isConnected: true,
          lastSyncedAt: nowIso(),
          moduleBadges,
        },
      };
    })
    .filter((calendar): calendar is ConnectedCalendar => calendar !== null)
    .sort((left, right) => {
      if (left.metadata.isPrimary !== right.metadata.isPrimary) {
        return left.metadata.isPrimary ? -1 : 1;
      }

      if (left.metadata.provider !== right.metadata.provider) {
        return left.metadata.provider.localeCompare(right.metadata.provider);
      }

      return left.name.localeCompare(right.name);
    }) : [];

  return {
    calendars,
    providerStatus: "connected",
    providerDetail: calendars.length > 0
      ? "Google Calendar sources are connected and available in the planner."
      : "Google Calendar is connected, but no accessible calendars were returned.",
  };
}

function calendarVisibilityState(
  connectedCalendars: ConnectedCalendar[],
  preferences: CalendarVisibilityPreference[],
  sourcePreferences: CalendarSourcePreference[],
  presets: CalendarFilterPreset[],
  requestedVisibleCalendarIds?: string[],
  requestedVisibleSources?: CalendarFilterSource[],
): CalendarFilterState {
  const preferenceMap = new Map(preferences.map((item) => [item.calendarId, item.isVisible]));
  const sourcePreferenceMap = new Map(sourcePreferences.map((item) => [item.source, item.isVisible]));
  const fallbackVisibleIds = defaultVisibleCalendarIds(connectedCalendars);
  const fallbackVisibleSources = defaultVisibleSources();

  const visibleSources = requestedVisibleSources !== undefined
    ? uniqueFilterSources(requestedVisibleSources)
    : FILTER_SOURCES.filter((source) => sourcePreferenceMap.has(source) ? sourcePreferenceMap.get(source) : fallbackVisibleSources.includes(source));

  if (requestedVisibleCalendarIds !== undefined) {
    const state = {
      visibleCalendarIds: requestedVisibleCalendarIds.filter((id) => connectedCalendars.some((calendar) => calendar.id === id)),
      visibleSources,
      updatedAt: [...preferences.map((item) => item.updatedAt), ...sourcePreferences.map((item) => item.updatedAt)].sort().at(-1) || nowIso(),
      activePresetId: "",
    } satisfies CalendarFilterState;

    return {
      ...state,
      activePresetId: resolveActivePresetId(state, presets),
    };
  }

  const visibleCalendarIds = connectedCalendars
    .filter((calendar) => preferenceMap.has(calendar.id) ? preferenceMap.get(calendar.id) : fallbackVisibleIds.includes(calendar.id))
    .map((calendar) => calendar.id);

  const state = {
    visibleCalendarIds,
    visibleSources,
    updatedAt: [...preferences.map((item) => item.updatedAt), ...sourcePreferences.map((item) => item.updatedAt)].sort().at(-1) || nowIso(),
    activePresetId: "",
  } satisfies CalendarFilterState;

  return {
    ...state,
    activePresetId: resolveActivePresetId(state, presets),
  };
}

export async function saveCalendarFilterPreferences(visibleCalendarIds: string[], visibleSources: CalendarFilterSource[]) {
  const file = await readCalendarFile();
  const settings = await getSettings();
  const routingCalendars = defaultCalendars(settings);
  const googleCalendars = await googleConnectedCalendars(settings);
  const connectedCalendars = [...localConnectedCalendars(routingCalendars), ...googleCalendars.calendars];
  const preservedPreferences = (file.visibilityPreferences || []).filter((preference) =>
    !connectedCalendars.some((calendar) => calendar.id === preference.calendarId),
  );
  const nextPreferences: CalendarVisibilityPreference[] = connectedCalendars.map((calendar) => ({
    calendarId: calendar.id,
    isVisible: visibleCalendarIds.includes(calendar.id),
    updatedAt: nowIso(),
  }));
  const nextSourcePreferences: CalendarSourcePreference[] = FILTER_SOURCES.map((source) => ({
    source,
    isVisible: visibleSources.includes(source),
    updatedAt: nowIso(),
  }));

  await writeCalendarFile({
    calendars: file.calendars || [],
    events: file.events || [],
    visibilityPreferences: [...preservedPreferences, ...nextPreferences],
    sourcePreferences: nextSourcePreferences,
    filterPresets: file.filterPresets || [],
  });

  return calendarVisibilityState(
    connectedCalendars,
    [...preservedPreferences, ...nextPreferences],
    nextSourcePreferences,
    file.filterPresets || [],
  );
}

function findCalendar(calendars: CalendarDefinition[], calendarId: string, sourceModule: CalendarWriteRequest["sourceModule"]) {
  if (calendarId) {
    return calendars.find((item) => item.id === calendarId) || null;
  }

  if (sourceModule === "meal_plan" || sourceModule === "meal_prep") {
    return calendars.find((item) => item.id === "meal_planning") || null;
  }

  if (sourceModule === "money") {
    return calendars.find((item) => item.id === "money") || null;
  }

  if (sourceModule === "task" || sourceModule === "assistant") {
    return calendars.find((item) => item.id === "tasks") || null;
  }

  return calendars.find((item) => item.id === "personal") || null;
}

function inRange(start: string, from: string, to: string) {
  return start >= from && start <= to;
}

function eventToDisplayItem(event: CalendarEvent): CalendarDisplayItem {
  const sourceCategory = sourceCategoryFromContext(event.sourceModule, event.calendarId);
  return {
    id: event.id,
    calendarId: `local:${event.calendarId}`,
    calendarLabel: event.calendarId,
    calendarColor: "#64748b",
    title: event.title,
    start: event.start,
    end: event.end,
    allDay: event.allDay,
    itemType: "calendar_event",
    sourceModule: event.sourceModule,
    sourceCategory,
    notes: event.description,
    provider: event.provider,
    linkedItemId: event.linkedItemId,
    recurrenceRule: event.recurrenceRule,
    syncState: event.syncState,
  };
}

function mealPlanToDisplayItems(plan: MealPlan, from: string, to: string): CalendarDisplayItem[] {
  const mealItems = plan.entries
    .filter((entry) => inRange(entry.date, from, to))
    .map((entry) => ({
      id: entry.id,
      calendarId: "local:meal_planning",
      calendarLabel: "Meal planning",
      calendarColor: "#16a34a",
      title: entry.title || entry.recipeName || `Meal · ${entry.mealType}`,
      start: entry.date,
      end: entry.date,
      allDay: true,
      itemType: "meal" as const,
      sourceModule: "meal_plan" as const,
      sourceCategory: "meal_plan" as const,
      notes: entry.notes,
      provider: "local" as const,
      linkedItemId: entry.id,
      syncState: "local" as const,
    }));

  const prepItems = plan.prepSessions
    .filter((session) => inRange(session.date, from, to))
    .map((session) => ({
      id: session.id,
      calendarId: "local:meal_planning",
      calendarLabel: "Meal planning",
      calendarColor: "#16a34a",
      title: session.title,
      start: session.startTime ? toDateTime(session.date, session.startTime) : session.date,
      end: session.endTime ? toDateTime(session.date, session.endTime) : session.date,
      allDay: !session.startTime,
      itemType: "prep" as const,
      sourceModule: "meal_prep" as const,
      sourceCategory: "meal_plan" as const,
      notes: session.notes,
      provider: "local" as const,
      linkedItemId: session.id,
      syncState: "local" as const,
    }));

  return [...mealItems, ...prepItems];
}

function googleEventToDisplayItem(event: Record<string, unknown>, calendarId: string, sourceModule: CalendarDefinition["sourceModule"], sourceCategory: CalendarFilterSource): CalendarDisplayItem {
  const start = event.start as Record<string, string> | undefined;
  const end = event.end as Record<string, string> | undefined;
  const startValue = start?.dateTime || start?.date || nowIso().slice(0, 10);
  const endValue = end?.dateTime || end?.date || startValue;

  return {
    id: String(event.id || createId("google_event")),
    calendarId,
    calendarLabel: calendarId,
    calendarColor: normalizeColor(String(event.backgroundColor || ""), "#64748b"),
    title: String(event.summary || "Calendar event"),
    start: startValue,
    end: endValue,
    allDay: Boolean(start?.date && !start?.dateTime),
    itemType: "calendar_event",
    sourceModule: sourceModule === "personal" ? "calendar" : sourceModule,
    sourceCategory,
    notes: String(event.description || ""),
    provider: "google",
    linkedItemId: "",
    recurrenceRule: undefined,
    syncState: "synced",
  };
}

export async function saveCalendarFilterPreset(name: string, visibleCalendarIds: string[], visibleSources: CalendarFilterSource[]) {
  const file = await readCalendarFile();
  const preset: CalendarFilterPreset = {
    id: createId("calendar_preset"),
    name: name.trim(),
    visibleCalendarIds: uniqueStrings(visibleCalendarIds),
    visibleSources: uniqueFilterSources(visibleSources),
    updatedAt: nowIso(),
  };
  const nextPresets = [...(file.filterPresets || []).filter((item) => item.name.trim().toLowerCase() !== preset.name.toLowerCase()), preset]
    .sort((left, right) => left.name.localeCompare(right.name));

  await writeCalendarFile({
    calendars: file.calendars || [],
    events: file.events || [],
    visibilityPreferences: file.visibilityPreferences || [],
    sourcePreferences: file.sourcePreferences || [],
    filterPresets: nextPresets,
  });

  return nextPresets;
}

export async function deleteCalendarFilterPreset(id: string) {
  const file = await readCalendarFile();
  const nextPresets = (file.filterPresets || []).filter((preset) => preset.id !== id);

  await writeCalendarFile({
    calendars: file.calendars || [],
    events: file.events || [],
    visibilityPreferences: file.visibilityPreferences || [],
    sourcePreferences: file.sourcePreferences || [],
    filterPresets: nextPresets,
  });

  return nextPresets;
}

export async function getCalendarViewData(range?: {
  from?: string;
  to?: string;
  visibleCalendarIds?: string[];
  visibleSources?: CalendarFilterSource[];
}): Promise<CalendarViewData> {
  const settings = await getSettings();
  const calendars = defaultCalendars(settings);
  const file = await readCalendarFile();
  const plan = await getMealPlan();
  const from = range?.from || shiftDate(new Date().toISOString().slice(0, 10), -14);
  const to = range?.to || shiftDate(new Date().toISOString().slice(0, 10), 45);
  const localCalendars = localConnectedCalendars(calendars);
  const googleCalendarState = await googleConnectedCalendars(settings);
  const connectedCalendars = [...localCalendars, ...googleCalendarState.calendars];
  const filterPresets = (file.filterPresets || []).map((preset) => ({
    ...preset,
    visibleCalendarIds: uniqueStrings(preset.visibleCalendarIds || []),
    visibleSources: uniqueFilterSources(preset.visibleSources || []),
  }));
  const filterState = calendarVisibilityState(
    connectedCalendars,
    file.visibilityPreferences || [],
    file.sourcePreferences || [],
    filterPresets,
    range?.visibleCalendarIds,
    range?.visibleSources,
  );
  const visibleCalendarIds = new Set(filterState.visibleCalendarIds);
  const visibleSources = new Set(filterState.visibleSources);
  const connectedById = new Map(connectedCalendars.map((calendar) => [calendar.id, calendar]));

  const localEvents = (file.events || []).map(normalizeCalendarEvent);
  const localProviderEventIds = new Set(localEvents.filter((event) => event.providerEventId).map((event) => event.providerEventId));
  const googleItems: CalendarDisplayItem[] = [];
  let providerStatus: CalendarViewData["sync"]["providerStatus"] = googleCalendarState.providerStatus;
  let providerDetail = googleCalendarState.providerDetail;
  const googleErrors: string[] = [];

  const googleCalendarsToLoad = connectedCalendars.filter((calendar) =>
    calendar.metadata.provider === "google" && visibleCalendarIds.has(calendar.id),
  );
  if (googleCalendarsToLoad.length === 0 && googleCalendarState.providerStatus === "connected") {
    providerDetail = filterState.visibleCalendarIds.length === 0
      ? "All calendar sources are currently hidden. Turn calendars back on in the source panel to repopulate the planner."
      : "Google calendars are connected. Turn Google sources on in the source panel to include them in the planner.";
  }

  if (googleCalendarsToLoad.length > 0) {
    const seenGoogleSignatures = new Set<string>();
    let loadedGoogleCalendarCount = 0;
    for (const calendar of googleCalendarsToLoad) {
      const response = await runGoogleCalendarBridge("list-events", {
        calendarId: calendar.metadata.externalCalendarId,
        timeMin: `${from}T00:00:00Z`,
        timeMax: `${to}T23:59:59Z`,
        maxResults: 500,
      });

      if (!response.ok) {
        googleErrors.push(`${calendar.name}: ${String(response.error || "Google Calendar bridge is not available.")}`);
        continue;
      }

      const events = Array.isArray(response.events) ? response.events : [];
      loadedGoogleCalendarCount += 1;
      events.forEach((event) => {
        const eventId = String(event.id || "");
        if (eventId && localProviderEventIds.has(eventId)) {
          return;
        }
        const start = event.start as Record<string, string> | undefined;
        const signature = `${String(event.iCalUID || event.id || "")}:${start?.dateTime || start?.date || ""}:${String(event.summary || "")}`;
        if (seenGoogleSignatures.has(signature)) {
          return;
        }
        seenGoogleSignatures.add(signature);
        const sourceModule = sourceModuleForConnectedCalendar(calendar);
        const sourceCategory = sourceCategoryFromContext(sourceModule, calendar.id, calendar);
        const item = googleEventToDisplayItem(event, calendar.id, sourceModule, sourceCategory);
        item.calendarLabel = calendar.name;
        item.calendarColor = calendar.metadata.color || "#64748b";
        googleItems.push(item);
      });
    }

    if (loadedGoogleCalendarCount > 0) {
      providerStatus = "connected";
      providerDetail = googleErrors.length > 0
        ? `Loaded ${loadedGoogleCalendarCount} Google calendar ${loadedGoogleCalendarCount === 1 ? "source" : "sources"}. ${googleErrors.length} source${googleErrors.length === 1 ? "" : "s"} could not be refreshed.`
        : `Showing ${loadedGoogleCalendarCount} Google calendar ${loadedGoogleCalendarCount === 1 ? "source" : "sources"} in the planner.`;
    } else if (googleErrors.length > 0) {
      providerStatus = "not_connected";
      providerDetail = googleErrors[0];
    }
  }

  const mealItems = visibleCalendarIds.has("local:meal_planning")
    ? mealPlanToDisplayItems(plan, from, to).filter((item) => visibleSources.has(item.sourceCategory))
    : [];
  const localEventItems = localEvents
    .filter((event) => inRange(event.start.slice(0, 10), from, to))
    .filter((event) => visibleCalendarIds.has(`local:${event.calendarId}`))
    .map((event) => {
      const item = eventToDisplayItem(event);
      const localCalendar = connectedById.get(`local:${event.calendarId}`);
      item.calendarLabel = localCalendar?.name || event.calendarId;
      item.calendarColor = localCalendar?.metadata.color || "#64748b";
      item.sourceCategory = sourceCategoryFromContext(event.sourceModule, event.calendarId, localCalendar);
      return item;
    })
    .filter((item) => visibleSources.has(item.sourceCategory));

  return {
    calendars,
    connectedCalendars,
    filterState,
    filterPresets,
    items: [
      ...mealItems,
      ...localEventItems,
      ...googleItems.filter((item) => visibleSources.has(item.sourceCategory)),
    ].sort((left, right) => left.start.localeCompare(right.start)),
    sync: {
      providerStatus,
      detail: providerDetail,
    },
  };
}

export async function createCalendarEvent(request: CalendarWriteRequest) {
  const settings = await getSettings();
  const calendars = defaultCalendars(settings);
  const target = findCalendar(calendars, request.calendarId, request.sourceModule);

  if (!target) {
    throw new Error("No target calendar could be resolved for this event.");
  }

  if (!target.writable) {
    throw new Error(`${target.label} is read-only in the current calendar routing rules.`);
  }

  if (request.end < request.start) {
    throw new Error("Event end must be the same as or later than the start.");
  }

  const file = await readCalendarFile();
  const createdAt = nowIso();
  const event = normalizeCalendarEvent({
    calendarId: target.id,
    title: request.title,
    start: request.start,
    end: request.end,
    allDay: request.allDay,
    description: request.description,
    location: request.location,
    provider: target.provider,
    sourceModule: request.sourceModule,
    linkedItemId: request.linkedItemId || "",
    recurrenceRule: request.recurrenceRule,
    syncState: target.provider === "google" ? "error" : "local",
    createdAt,
    updatedAt: createdAt,
  });

  if (target.provider === "google" && target.providerCalendarId) {
    const response = await runGoogleCalendarBridge("create-event", {
      calendarId: target.providerCalendarId,
      event: {
        summary: request.title,
        description: request.description,
        location: request.location,
        start: request.allDay
          ? { date: request.start.slice(0, 10) }
          : { dateTime: request.start },
        end: request.allDay
          ? { date: request.end.slice(0, 10) || request.start.slice(0, 10) }
          : { dateTime: request.end },
        recurrence: recurrenceToGoogleRRule(event.recurrenceRule),
      },
    });

    if (response.ok && response.event && typeof response.event === "object") {
      event.providerEventId = String((response.event as Record<string, unknown>).id || "");
      event.syncState = "synced";
      event.errorMessage = "";
    } else {
      event.syncState = "error";
      event.errorMessage = String(response.error || "Failed to write to Google Calendar.");
    }
  }

  const nextEvents = [...(file.events || []).map(normalizeCalendarEvent), event];
  await writeCalendarFile({
    calendars: calendars,
    events: nextEvents,
    visibilityPreferences: file.visibilityPreferences || [],
    sourcePreferences: file.sourcePreferences || [],
    filterPresets: file.filterPresets || [],
  });

  return {
    event,
    calendar: target,
  };
}

function extractJsonObject(raw: string): AssistantCalendarAction | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  try {
    return JSON.parse(raw.slice(start, end + 1)) as AssistantCalendarAction;
  } catch {
    return null;
  }
}

export async function parseAssistantCalendarAction(prompt: string, selectedDate?: string) {
  const result = await generateWithOllama([
    "You are converting a planning request into a safe calendar create-event action.",
    "Return JSON only.",
    'Return this exact shape: {"action":"create_event","calendarId":"auto|tasks|meal_planning","title":"string","start":"ISO-8601 or YYYY-MM-DD","end":"ISO-8601 or YYYY-MM-DD","allDay":true,"description":"string","location":"string","sourceModule":"assistant|meal_plan|meal_prep|task|money|calendar","recurrenceRule":{"frequency":"daily|weekly|monthly|yearly","interval":1}}',
    "Only return create_event actions.",
    `If the user does not specify a date, default to ${selectedDate || new Date().toISOString().slice(0, 10)} as an all-day event.`,
    "Prefer meal_planning for meal prep or cooking requests.",
    "Prefer tasks for general planning, reminders, admin work, or money reminders.",
    `User request: ${prompt}`,
  ].join("\n"), { temperature: 0 });

  if (!result.ok || !result.response) {
    throw new Error(result.error || "Ollama could not parse the calendar action.");
  }

  const action = extractJsonObject(result.response);
  if (!action || action.action !== "create_event" || !action.title || !action.start) {
    throw new Error("Assistant output could not be validated as a calendar action.");
  }

  return action;
}

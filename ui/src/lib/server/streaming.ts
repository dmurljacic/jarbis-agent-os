import { buildStreamingDashboard, createDefaultStreamingData, normalizeStreamingData, normalizeStreamingTitle } from "@/lib/streaming";
import { getPersistenceAdapter } from "@/lib/server/persistence";
import { getSettings } from "@/lib/server/store";
import type { StreamingDashboard, StreamingData, StreamingProvider, StreamingTitle } from "@/lib/types";

const persistence = getPersistenceAdapter();

function nowIso() {
  return new Date().toISOString();
}

function defaultProviders(mediaStatus: StreamingProvider["status"]): StreamingProvider[] {
  return [
    {
      key: "tmdb",
      label: "TMDB",
      status: mediaStatus,
      detail: "Can provide metadata, artwork, trending titles, and richer discovery results.",
      capabilities: ["discover", "metadata", "releases"],
    },
    {
      key: "watchmode",
      label: "Watchmode",
      status: mediaStatus,
      detail: "Can add streaming availability and service lookup for platform-aware suggestions.",
      capabilities: ["availability", "discover"],
    },
    {
      key: "omdb",
      label: "OMDb",
      status: mediaStatus,
      detail: "Can fill in ratings and lightweight metadata for saved titles.",
      capabilities: ["metadata", "ratings"],
    },
  ];
}

export async function getStreamingData() {
  const data = await persistence.readDocument<StreamingData>("streaming", createDefaultStreamingData());
  return normalizeStreamingData(data);
}

export async function saveStreamingData(input: StreamingData) {
  const normalized = normalizeStreamingData({
    ...input,
    updatedAt: nowIso(),
  });
  await persistence.writeDocument("streaming", normalized);
  return normalized;
}

export async function createStreamingTitle(input: Partial<StreamingTitle>) {
  const data = await getStreamingData();
  const title = normalizeStreamingTitle({
    ...input,
    id: undefined,
    dateAdded: nowIso(),
  });
  const nextData = {
    ...data,
    titles: [title, ...data.titles],
    updatedAt: nowIso(),
  };
  await persistence.writeDocument("streaming", nextData);
  return title;
}

export async function updateStreamingTitle(id: string, input: Partial<StreamingTitle>) {
  const data = await getStreamingData();
  const existing = data.titles.find((title) => title.id === id);
  if (!existing) {
    return null;
  }

  const title = normalizeStreamingTitle({
    ...existing,
    ...input,
    id,
  });
  const nextData = {
    ...data,
    titles: data.titles.map((item) => (item.id === id ? title : item)),
    updatedAt: nowIso(),
  };
  await persistence.writeDocument("streaming", nextData);
  return title;
}

export async function deleteStreamingTitle(id: string) {
  const data = await getStreamingData();
  await persistence.writeDocument("streaming", {
    ...data,
    titles: data.titles.filter((title) => title.id !== id),
    updatedAt: nowIso(),
  });
}

export async function getStreamingProviders() {
  const settings = await getSettings();
  const mediaIntegration = settings.integrations.find((item) => item.key === "media");
  return defaultProviders(mediaIntegration?.status || "coming_soon");
}

export async function getStreamingDashboard(): Promise<StreamingDashboard> {
  const [data, providers] = await Promise.all([getStreamingData(), getStreamingProviders()]);
  return buildStreamingDashboard(data, providers);
}

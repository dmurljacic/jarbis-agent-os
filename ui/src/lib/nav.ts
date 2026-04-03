import { listSystemNavItems, listToolNavItems, toModuleNavItems } from "@/lib/module-registry";

export const moduleNavItems = toModuleNavItems();
export const toolNavItems = listToolNavItems();
export const systemNavItems = listSystemNavItems();

export const appNavItems = [...moduleNavItems, ...toolNavItems, ...systemNavItems];

export const mobilePrimaryNavItems = moduleNavItems.filter((item) =>
  ["/", "/tasks", "/calendar", "/money"].includes(item.href),
);

export const mobileMoreNavItems = appNavItems.filter((item) =>
  !mobilePrimaryNavItems.some((primaryItem) => primaryItem.href === item.href),
);

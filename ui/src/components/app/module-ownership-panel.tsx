import { getAgentRegistryEntry } from "@/lib/agent-registry";
import { getEngineDefinition } from "@/lib/engine-registry";
import type { JarbisModuleDefinition } from "@/lib/types";

export function ModuleOwnershipPanel({ module }: { module: JarbisModuleDefinition }) {
  const leadAgent = getAgentRegistryEntry(module.leadAgentSystemName);
  const supportingAgents = module.supportingAgentSystemNames.map((systemName) => getAgentRegistryEntry(systemName));
  const sharedEngines = module.sharedEngines.map((engine) => getEngineDefinition(engine));

  return (
    <div className="rounded-3xl border border-border bg-card/70 p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Agent ownership</div>
          <div className="text-sm text-foreground">
            <span className="font-medium">{leadAgent.displayName}</span>
            {sharedEngines.length > 0
              ? ` leads ${module.label.toLowerCase()} with ${sharedEngines.map((engine) => engine.label).join(" and ")} support.`
              : ` leads ${module.label.toLowerCase()}.`}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            Lead: {leadAgent.displayName}
          </span>
          {supportingAgents.map((agent) => (
            <span key={agent.systemName} className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground">
              Support: {agent.displayName}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-border bg-background px-4 py-3">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Lead agent</div>
          <div className="mt-2 text-sm font-medium text-foreground">{leadAgent.displayName}</div>
          <div className="mt-1 text-xs leading-5 text-muted-foreground">{leadAgent.responsibilities[0]}</div>
        </div>

        <div className="rounded-2xl border border-border bg-background px-4 py-3">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Supporting agents</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {supportingAgents.map((agent) => (
              <span key={agent.systemName} className="rounded-full border border-border px-2 py-1 text-xs text-muted-foreground">
                {agent.displayName}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-background px-4 py-3">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Shared engines</div>
          <div className="mt-2 space-y-2">
            {sharedEngines.length > 0 ? (
              sharedEngines.map((engine) => {
                return (
                  <div key={engine.key}>
                    <div className="text-sm font-medium text-foreground">{engine.label}</div>
                    <div className="text-xs leading-5 text-muted-foreground">{engine.summary}</div>
                  </div>
                );
              })
            ) : (
              <div className="text-xs leading-5 text-muted-foreground">This module does not use a shared planning engine yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

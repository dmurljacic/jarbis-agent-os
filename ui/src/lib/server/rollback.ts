/**
 * Explicit rollback helpers built on top of the local backup layer.
 *
 * This module keeps restore decisions typed and narrow so Builder artifacts can
 * be restored safely without turning backup metadata into ad hoc route logic.
 */
import { getBackupEntry, readBackupContent, restoreFileBackup, BackupServiceError } from "@/lib/server/backup";
import {
  restoreStoredBuildPlan,
  restoreStoredBuildRequest,
  restoreStoredBuilderRunSummary,
} from "@/lib/server/builder-store";
import {
  validateBuilderAgentRunSummaryCollection,
  validateBuilderStoredPlanCollection,
  validateBuilderStoredRequestCollection,
} from "@/lib/server/validators";
import type { BackupRestoreResult } from "@/lib/types";

function parseSingleRequestRecord(content: string) {
  const parsed = JSON.parse(content) as unknown;
  const result = validateBuilderStoredRequestCollection([parsed]);
  if (!result.ok || result.value.length === 0) {
    throw new BackupServiceError("Backup content does not contain a valid stored Builder request snapshot.", 400);
  }
  return result.value[0];
}

function parseSinglePlanRecord(content: string) {
  const parsed = JSON.parse(content) as unknown;
  const result = validateBuilderStoredPlanCollection([parsed]);
  if (!result.ok || result.value.length === 0) {
    throw new BackupServiceError("Backup content does not contain a valid stored Builder plan snapshot.", 400);
  }
  return result.value[0];
}

function parseSingleRunSummaryRecord(content: string) {
  const parsed = JSON.parse(content) as unknown;
  const result = validateBuilderAgentRunSummaryCollection([parsed]);
  if (!result.ok || result.value.length === 0) {
    throw new BackupServiceError("Backup content does not contain a valid stored Builder run summary snapshot.", 400);
  }
  return result.value[0];
}

export async function restoreBackupByPath(backupPath: string): Promise<BackupRestoreResult> {
  const entry = await getBackupEntry(backupPath);

  if (entry.contentType !== "json_record") {
    return restoreFileBackup(backupPath);
  }

  const { content } = await readBackupContent(backupPath);

  if (entry.recordScope === "builder_requests") {
    const record = parseSingleRequestRecord(content);
    const restored = await restoreStoredBuildRequest(record);
    return {
      restored: true,
      backupPath: entry.backupPath,
      restoredTo: `builder_request:${restored.id}`,
      restoredAt: new Date().toISOString(),
    };
  }

  if (entry.recordScope === "build_plans") {
    const record = parseSinglePlanRecord(content);
    const restored = await restoreStoredBuildPlan(record);
    return {
      restored: true,
      backupPath: entry.backupPath,
      restoredTo: `build_plan:${restored.id}`,
      restoredAt: new Date().toISOString(),
    };
  }

  if (entry.recordScope === "agent_run_summaries") {
    const record = parseSingleRunSummaryRecord(content);
    const restored = await restoreStoredBuilderRunSummary(record);
    return {
      restored: true,
      backupPath: entry.backupPath,
      restoredTo: `builder_run_summary:${restored.id}`,
      restoredAt: new Date().toISOString(),
    };
  }

  throw new BackupServiceError(
    `Rollback is not implemented yet for record scope "${entry.recordScope || "unknown"}".`,
    400,
  );
}

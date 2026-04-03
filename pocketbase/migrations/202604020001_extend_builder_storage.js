/// <reference path="../pb_data/types.d.ts" />

const BUILD_PLANS_COLLECTION_ID = "bldplans000001x";
const BUILD_REQUESTS_COLLECTION_ID = "bldrqsts000001x";
const AGENT_RUN_SUMMARIES_COLLECTION_ID = "agentruns000001x";

function timestamp() {
  return "2026-04-02 00:00:00.000Z";
}

function textField(id, name, required = false) {
  return new SchemaField({
    system: false,
    id,
    name,
    type: "text",
    required,
    presentable: false,
    unique: false,
    options: {
      min: null,
      max: null,
      pattern: "",
    },
  });
}

function jsonField(id, name, required = false) {
  return new SchemaField({
    system: false,
    id,
    name,
    type: "json",
    required,
    presentable: false,
    unique: false,
    options: {
      maxSize: 0,
    },
  });
}

function relationField(id, name, collectionId, required = false, displayField = "title") {
  return new SchemaField({
    system: false,
    id,
    name,
    type: "relation",
    required,
    presentable: false,
    unique: false,
    options: {
      collectionId,
      cascadeDelete: false,
      minSelect: required ? 1 : null,
      maxSelect: 1,
      displayFields: [displayField],
    },
  });
}

function baseCollection(id, name, schema, indexes = []) {
  return new Collection({
    id,
    created: timestamp(),
    updated: timestamp(),
    name,
    type: "base",
    system: false,
    schema,
    indexes,
    listRule: "",
    viewRule: "",
    createRule: "",
    updateRule: "",
    deleteRule: "",
    options: {},
  });
}

function addFieldIfMissing(collection, field) {
  try {
    collection.schema.getFieldByName(field.name);
    return;
  } catch {
    collection.schema.addField(field);
  }
}

function removeFieldIfPresent(collection, name) {
  try {
    const field = collection.schema.getFieldByName(name);
    if (field) {
      collection.schema.removeField(field.id);
    }
  } catch {
    return;
  }
}

migrate((db) => {
  const dao = new Dao(db);
  const buildPlans = dao.findCollectionByNameOrId("build_plans");

  addFieldIfMissing(buildPlans, textField("bp_rttl_000001x", "request_title", false));
  addFieldIfMissing(buildPlans, textField("bp_domn_000001x", "domain", false));
  addFieldIfMissing(buildPlans, jsonField("bp_artf_000001x", "artifacts", false));

  buildPlans.indexes = [
    ...buildPlans.indexes,
    "CREATE INDEX IF NOT EXISTS idx_build_plans_domain ON build_plans (domain)",
    "CREATE INDEX IF NOT EXISTS idx_build_plans_request_title ON build_plans (request_title)",
  ];
  dao.saveCollection(buildPlans);

  const agentRunSummaries = baseCollection(
    AGENT_RUN_SUMMARIES_COLLECTION_ID,
    "agent_run_summaries",
    [
      relationField("ars_reqr_000001x", "build_request_id", BUILD_REQUESTS_COLLECTION_ID, true, "title"),
      relationField("ars_plan_000001x", "build_plan_id", BUILD_PLANS_COLLECTION_ID, true, "summary"),
      textField("ars_rttl_000001x", "request_title", false),
      textField("ars_domn_000001x", "domain", false),
      textField("ars_summ_000001x", "summary", true),
      textField("ars_prov_000001x", "provider", true),
      textField("ars_modl_000001x", "model", true),
      jsonField("ars_artf_000001x", "artifact_kinds", false),
      jsonField("ars_chng_000001x", "changed_areas", false),
      jsonField("ars_outs_000001x", "outstanding_work", false),
      textField("ars_gend_000001x", "generated_at", true),
    ],
    [
      "CREATE INDEX idx_agent_run_summaries_request ON agent_run_summaries (build_request_id)",
      "CREATE INDEX idx_agent_run_summaries_plan ON agent_run_summaries (build_plan_id)",
      "CREATE INDEX idx_agent_run_summaries_generated_at ON agent_run_summaries (generated_at)",
    ],
  );

  dao.saveCollection(agentRunSummaries);
}, (db) => {
  const dao = new Dao(db);

  try {
    const buildPlans = dao.findCollectionByNameOrId("build_plans");
    removeFieldIfPresent(buildPlans, "request_title");
    removeFieldIfPresent(buildPlans, "domain");
    removeFieldIfPresent(buildPlans, "artifacts");
    buildPlans.indexes = buildPlans.indexes.filter((index) =>
      !index.includes("idx_build_plans_domain") && !index.includes("idx_build_plans_request_title"));
    dao.saveCollection(buildPlans);
  } catch {
    // No-op rollback if the collection is unavailable.
  }

  try {
    const collection = dao.findCollectionByNameOrId("agent_run_summaries");
    dao.deleteCollection(collection);
  } catch {
    // No-op rollback if the collection was never created.
  }
});

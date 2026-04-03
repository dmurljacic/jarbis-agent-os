/// <reference path="../pb_data/types.d.ts" />

const AGENT_PROMPTS_COLLECTION_ID = "agntprmpts0001x";
const BUILD_REQUESTS_COLLECTION_ID = "bldrqsts000001x";
const BUILD_PLANS_COLLECTION_ID = "bldplans000001x";
const FEATURE_FLAGS_COLLECTION_ID = "ftrflags000001x";
const INTEGRATION_REGISTRY_COLLECTION_ID = "intgrgstry0001x";

function timestamp() {
  return "2026-04-01 00:00:00.000Z";
}

function textField(id, name, required = false) {
  return {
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
  };
}

function boolField(id, name, required = false) {
  return {
    system: false,
    id,
    name,
    type: "bool",
    required,
    presentable: false,
    unique: false,
    options: {},
  };
}

function jsonField(id, name, required = false) {
  return {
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
  };
}

function relationField(id, name, collectionId, required = false) {
  return {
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
      displayFields: ["title"],
    },
  };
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

function saveCollection(dao, collection) {
  return dao.saveCollection(collection);
}

function deleteCollectionByName(dao, name) {
  try {
    const collection = dao.findCollectionByNameOrId(name);
    if (collection) {
      return dao.deleteCollection(collection);
    }
  } catch {
    return null;
  }

  return null;
}

migrate((db) => {
  const dao = new Dao(db);

  saveCollection(
    dao,
    baseCollection(
      AGENT_PROMPTS_COLLECTION_ID,
      "agent_prompts",
      [
        textField("ap_name_000001x", "name", true),
        textField("ap_type_000001x", "agent_type", true),
        textField("ap_sysp_000001x", "system_prompt", true),
        textField("ap_vers_000001x", "version", true),
        boolField("ap_actv_000001x", "active", true),
      ],
      [
        "CREATE UNIQUE INDEX idx_agent_prompts_name_type_version ON agent_prompts (name, agent_type, version)",
      ],
    ),
  );

  saveCollection(
    dao,
    baseCollection(
      BUILD_REQUESTS_COLLECTION_ID,
      "build_requests",
      [
        textField("br_titl_000001x", "title", true),
        textField("br_desc_000001x", "description", true),
        textField("br_stat_000001x", "status", true),
        textField("br_prio_000001x", "priority", true),
        textField("br_reqb_000001x", "requested_by", true),
        textField("br_domn_000001x", "domain", false),
        textField("br_note_000001x", "notes", false),
        jsonField("br_payl_000001x", "request_payload", true),
      ],
      [
        "CREATE INDEX idx_build_requests_status_priority ON build_requests (status, priority)",
        "CREATE INDEX idx_build_requests_domain ON build_requests (domain)",
      ],
    ),
  );

  saveCollection(
    dao,
    baseCollection(
      BUILD_PLANS_COLLECTION_ID,
      "build_plans",
      [
        relationField("bp_reqr_000001x", "build_request_id", BUILD_REQUESTS_COLLECTION_ID, true),
        textField("bp_summ_000001x", "summary", true),
        jsonField("bp_arch_000001x", "architecture", true),
        jsonField("bp_phas_000001x", "phased_plan", true),
        textField("bp_code_000001x", "codex_prompt", true),
        jsonField("bp_risk_000001x", "risks", false),
        jsonField("bp_acpt_000001x", "acceptance_criteria", false),
        jsonField("bp_payl_000001x", "plan_payload", true),
      ],
      [
        "CREATE UNIQUE INDEX idx_build_plans_request ON build_plans (build_request_id)",
      ],
    ),
  );

  saveCollection(
    dao,
    baseCollection(
      FEATURE_FLAGS_COLLECTION_ID,
      "feature_flags",
      [
        textField("ff_key__000001x", "key", true),
        textField("ff_desc_000001x", "description", false),
        boolField("ff_enab_000001x", "enabled", true),
        textField("ff_scop_000001x", "scope", false),
      ],
      [
        "CREATE UNIQUE INDEX idx_feature_flags_key ON feature_flags (key)",
      ],
    ),
  );

  saveCollection(
    dao,
    baseCollection(
      INTEGRATION_REGISTRY_COLLECTION_ID,
      "integration_registry",
      [
        textField("ir_name_000001x", "name", true),
        boolField("ir_enab_000001x", "enabled", true),
      ],
      [
        "CREATE UNIQUE INDEX idx_integration_registry_name ON integration_registry (name)",
      ],
    ),
  );
}, (db) => {
  const dao = new Dao(db);

  deleteCollectionByName(dao, "build_plans");
  deleteCollectionByName(dao, "build_requests");
  deleteCollectionByName(dao, "agent_prompts");
  deleteCollectionByName(dao, "feature_flags");
  deleteCollectionByName(dao, "integration_registry");
});

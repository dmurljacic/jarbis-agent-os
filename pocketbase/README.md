# PocketBase Local Layout

Keep the local PocketBase binary in this folder:

```bash
pocketbase/pocketbase
```

The shared dev launcher expects the data directory here:

```bash
pocketbase/pb_data/
```

Recommended local flow:

```bash
cd /Users/dmurljacic/jarbis
./pocketbase/pocketbase serve --dir ./pocketbase/pb_data
```

PocketBase migration files live here:

```bash
pocketbase/migrations/
```

Builder-management collections now have a checked-in migration:

- `agent_prompts`
- `build_requests`
- `build_plans`
- `feature_flags`
- `integration_registry`

Jarbis still expects the shared document collection used by the persistence adapter:

- `jarbis_documents`

Default environment-backed collection names:

- `POCKETBASE_DOCUMENTS_COLLECTION=jarbis_documents`
- `POCKETBASE_AGENT_PROMPTS_COLLECTION=agent_prompts`
- `POCKETBASE_BUILD_REQUESTS_COLLECTION=build_requests`
- `POCKETBASE_BUILD_PLANS_COLLECTION=build_plans`
- `POCKETBASE_FEATURE_FLAGS_COLLECTION=feature_flags`
- `POCKETBASE_INTEGRATION_REGISTRY_COLLECTION=integration_registry`

The binary and `pb_data/` are ignored by git so you can keep local state without committing it.

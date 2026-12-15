# Integration architecture

## Design goal

Make Daksha feel like a capable personal assistant without turning it into an uncontrolled collection of autonomous services. Separate canonical product behavior from model-driven interpretation and computer execution.

## Recommended responsibility map

~~~text
Web / Mobile / Desktop clients
          |
          v
     Daksha Core API  <---- identity, session, workspace scope
          |            <---- consent, policy, approvals, audit
          |            <---- canonical journal, memory, people, tasks
          |
    +-----+--------------------+
    |                          |
    v                          v
 PostgreSQL + pgvector     Private object storage
    |                          |
    |                    Durable media jobs
    |                          |
    |                    Isolated media workers
    |                    FFmpeg / STT / diarization /
    |                    scenes / OCR / vision
    |
    +------> Mastra runtime <----> model/provider adapters
                  |
                  +--> typed Daksha tools
                  |
                  +--> durable workflows
                  |
                  +--> optional LiveKit voice agent
                  |
                  +--> approved task request
                            |
                       Daksha policy
                            |
                     explicit approval
                            |
                     OpenBot workspace
                     browser/computer executor
                            |
                     verified result + audit
~~~

## Authority and trust boundaries

### Daksha Core is authoritative

Only Core owns:
- User identity, workspaces, resource ownership, and session validity.
- Consent state and its scope, purpose, and expiry/revocation.
- Journal entries, original media metadata, memory provenance, people records, and user corrections.
- Tool permissions, approval state, connected-account scopes, audit, and deletion lineage.

An LLM, agent framework, vector store, browser workspace, or third-party integration is never an authorization authority.

### Mastra reasons; it does not own access control

Expose narrow typed tools such as:
- search_journal(query, time_range, source_types)
- get_memory(memory_id)
- propose_memory_update(source_id, proposed_fact)
- create_task(draft)
- request_action_approval(action, arguments, reason)
- get_calendar_availability(range)

Every tool resolves the authenticated actor from trusted server context, validates inputs, applies policy, limits returned data, and logs the operation. Never accept a user ID or workspace ID supplied only by the model as proof of scope.

### OpenBot executes bounded computer tasks

OpenBot receives a task envelope containing:
- Short-lived task identity/token.
- Allowed domain list, browser profile, file roots, and tool set.
- Time, network, resource, and action limits.
- A minimal task-specific context.
- Human-approval state where required.

No broad DB credentials. No direct writes to canonical memory. No unrestricted shell or filesystem by default. Return structured execution events and evidence; Core verifies results and stores canonical outcomes.

Licensing note: the OpenBot application source is MIT, while CopilotKit Intelligence is separately licensed. Confirm the exact deployment and license route before adopting the complete workspace.

### LiveKit voice agents are session-scoped

A voice participant receives only the current authenticated session context and approved tools. Separate:
- Realtime transport and media.
- Speech recognition and synthesis.
- Conversation/agent orchestration.
- Journal retention choice.
- Telephony permissions and call schedule.

Saving a live session is an explicit user choice: raw audio, transcript, summary, or nothing. Calls require opt-in, visible identity, quiet hours, cancellation, and appropriate participant consent.

## Data pipeline contracts

### Media ingestion

1. Core creates an upload intent with user, media type, size/duration limits, and expiry.
2. Client uploads using a short-lived signed URL.
3. Core verifies object existence, checksum, MIME/container, size, and ownership.
4. Core persists an asset and emits an idempotent job.
5. Workers create versioned derivatives and stage results.
6. Core validates outputs, stores provenance, and updates status.
7. Search indexes are updated after canonical writes succeed.

Use durable states such as PENDING, VALIDATING, QUEUED, PROCESSING, READY and terminal states FAILED, CANCELLED, or DELETION_PENDING. A retry must not duplicate journal entries, external calls, or billing.

### Memory extraction

Treat generated facts as proposals, not truth:
- Store source IDs and source spans/timecodes.
- Retain extractor/model/version and timestamps.
- Distinguish direct user statements from model inference.
- Ask the user to confirm ambiguous identity or high-impact facts.
- Support inspect, edit, merge, reject, export, and delete.
- Rebuild derived embeddings from canonical records.

### Retrieval

Use a hybrid retrieval plan:
1. Enforce user/workspace filter in SQL before returning candidates.
2. Use metadata and full-text filters for exact constraints.
3. Add vector similarity for semantic ranking.
4. Rerank only within the already authorized candidate set.
5. Return source references and timecodes with generated answers.

A vector query must never be the only access-control check.

## Protocol strategy

Use internal typed TypeScript interfaces first. Add MCP or AG-UI adapters when a real external client or UI needs them. Version the public contracts and validate all incoming/outgoing payloads with schemas. Protocol compatibility is not a substitute for tenant isolation, consent, or approval.

## Failure isolation

- Core API remains useful when agent/model providers are down.
- Journal writes do not wait for embeddings or summaries.
- Media uploads remain retryable even if workers fail.
- Voice sessions can end safely if a provider disconnects.
- Agent tasks are cancellable and expose partial progress.
- External action retries use stable idempotency keys and reconcile ambiguous outcomes before retrying.

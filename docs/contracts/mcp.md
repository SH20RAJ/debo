# Model Context Protocol (MCP) Contract Specification

This document defines the formal JSON Schema contracts for Debo's Model Context Protocol (MCP) server endpoints.

---

## 1. Remote Endpoint
- **Target URL**: `https://mcp.debo.life/mcp`
- **Transport**: Streamable HTTP
- **MCP and Debo/application headers must follow the pinned 2026-07-28 SDK/spec.
  - Debo authentication is carried in the configured Authorization mechanism.
- Under the 2026-07-28 baseline, `/mcp` accepts POST only. GET and DELETE return HTTP 405 with `Allow: POST`; `/health` is a separate liveness endpoint.


---

## 2. Standard Tool Schemas (JSON Schema)

### `debo_search_memory`
```json
{
  "name": "debo_search_memory",
  "description": "Performs hybrid semantic and keyword search across indexed memories in the active Debo workspace.",
  "parameters": {
    "type": "object",
    "required": ["query"],
    "properties": {
      "query": {
        "type": "string",
        "description": "The search query or concept to recall."
      },
      "limit": {
        "type": "integer",
        "description": "Maximum number of memory items to return (default: 10, max: 25).",
        "default": 10
      },
      "timeframe_start": {
        "type": "string",
        "format": "date-time",
        "description": "Optional ISO 8601 timestamp filtering for memories valid after this date."
      },
      "timeframe_end": {
        "type": "string",
        "format": "date-time",
        "description": "Optional ISO 8601 timestamp filtering for memories valid before this date."
      }
    }
  }
}
```

### `debo_get_source`
```json
{
  "name": "debo_get_source",
  "description": "Retrieves source container metadata and a temporary pre-signed preview URL for an original document.",
  "parameters": {
    "type": "object",
    "required": ["source_id"],
    "properties": {
      "source_id": {
        "type": "string",
        "description": "The unique ULID of the source container (src_...)."
      }
    }
  }
}
```

## 3. Runtime tool capability boundary

The server advertises only read-only tools with an explicit scope mapping. API keys need memory.read for search and recall; `debo_get_source` is advertised only when both R2 storage and a canonical source lookup are configured. debo_get_memory is not advertised because no canonical tenant-scoped getter exists in the current MemoryProvider contract. Write-capable tools and permanent memory deletion are not advertised until the server-owned approval/executor lifecycle is verified; when re-enabled, they will require memory.write and the applicable approval policy. read and write are compatibility aliases only for their matching memory capability; wildcard and unknown scopes grant nothing. tools/list filters tools by scope and runtime availability, and tools/call plus the dispatcher independently enforce the boundary.

The destructive `debo_forget_memory` operation is unavailable and is not advertised until server-owned approval issuance, atomic consumption and safe execution are implemented and verified. This contract records the current fail-closed behavior, not a production-readiness claim.


## 4. MCP HTTP and resource safety

- Tool outputs containing user source material MUST be wrapped in an untrusted-source delimiter after escaping source-controlled opening/closing tags matching that delimiter; a payload MUST NOT be able to introduce a second literal wrapper boundary.
- Authenticated POST bodies MUST be limited to 1 MiB using actual streamed-byte counting; Content-Length is an early-rejection hint only. The endpoint accepts JSON only and validates the JSON-RPC envelope before dispatch.
- Successful responses and errors MUST use Cache-Control: no-store and X-Content-Type-Options: nosniff. Authentication-service and tool-dispatch exceptions MUST NOT expose raw provider, database, credential, or implementation details.
- Resource URI length, route names, duplicate query parameters, and dynamic graph-node counts/fields are bounded. Dynamic HTML/SVG content MUST be HTML-escaped before rendering.
- Citation previews MUST be labeled unverified; caller-provided confidence values MUST NOT be presented as verification. Approval frames are non-interactive previews and MUST NOT claim to approve or execute an action.
- R2 pre-signed upload/download URL lifetimes MUST be integers from 1 through 900 seconds. A source-preview tool MUST fail closed if storage is unavailable and MUST NOT return a mock URL.
- The in-process rate limiter MUST bound its identity-bucket map (default maximum 10,000), prune expired buckets when capacity is needed, and never evict active buckets. When all slots are active, requests from new identities MUST fail closed with HTTP 429 until a bucket expires.
- This limiter is per process, not distributed; production ingress must also apply shared/edge limits.
- Source preview is available only when both R2 storage and a canonical source lookup are configured. The lookup resolves `sources.id` together with the authenticated `workspace_id`, requires `status = ready`, and uses only the row's `raw_storage_key`. The dispatcher independently checks row identity, workspace and the exact `workspaces/{workspaceId}/sources/{sourceId}/{safeFilename}` namespace. Caller-supplied filenames are rejected; missing, non-ready, mismatched or malformed rows fail closed before signing. Responses expose only the canonical source ID and short-lived preview URL, not caller-controlled source titles. The production app wires the lookup to Neon/Drizzle; source preview remains unavailable when R2 credentials are not configured.

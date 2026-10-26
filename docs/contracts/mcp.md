# Model Context Protocol (MCP) Contract Specification

This document defines the formal JSON Schema contracts for Debo's Model Context Protocol (MCP) server endpoints.

---

## 1. Remote Endpoint
- **Target URL**: `https://mcp.debo.life/mcp`
- **Transport**: Streamable HTTP
- **MCP and Debo/application headers must follow the pinned 2026-07-28 SDK/spec.
  - Debo authentication is carried in the configured Authorization mechanism.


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

The server currently advertises only read-only tools with an explicit scope mapping. API keys need `memory.read` for search/recall/get-memory/get-source. Write-capable tools (save/update-memory) and permanent memory deletion are not advertised and are rejected by dispatch until the server-owned approval/executor lifecycle is verified; when re-enabled, they will require `memory.write` and the applicable approval policy. `read` and `write` are compatibility aliases only for their matching memory capability; wildcard and unknown scopes grant nothing. `tools/list` filters tools by scope, and `tools/call` plus the dispatcher independently enforce the boundary.

The destructive `debo_forget_memory` operation is unavailable and is not advertised until server-owned approval issuance, atomic consumption and safe execution are implemented and verified. This contract records the current fail-closed behavior, not a production-readiness claim.

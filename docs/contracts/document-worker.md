# Document Worker Contract (TypeScript ↔ Python)

This document defines the serialization format, HTTP job contract, and data exchange between TypeScript background tasks (`@debo/workflows`) and the Python Docling worker (`apps/document-worker`).

---

## 1. Job Invocation Topology

```text
[ Trigger.dev Task (TS) ]
           │
           ▼ HTTP POST /jobs/parse (Internal Docker Network)
[ Document Worker (Python 3.12 + Docling) ]
  - Downloads raw PDF from Cloudflare R2 via Pre-signed URL
  - Runs Docling OCR & Layout Pipeline
  - Extracts Markdown, Table structures, Bounding Box coordinates
  - Uploads structured JSON to R2
           │
           ▼
[ Returns HTTP 200 with Extraction Manifest ]
           │
           ▼
[ Ingestion Continues in TypeScript ]
```

---

## 2. Job Request Schema (JSON)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "DocumentParseJobRequest",
  "type": "object",
  "required": ["jobId", "workspaceId", "sourceId", "rawFileUrl", "storageKey"],
  "properties": {
    "jobId": { "type": "string" },
    "workspaceId": { "type": "string" },
    "sourceId": { "type": "string" },
    "rawFileUrl": {
      "type": "string",
      "format": "uri",
      "description": "Short-lived pre-signed R2 download URL."
    },
    "storageKey": { "type": "string" },
    "options": {
      "type": "object",
      "properties": {
        "enableOcr": { "type": "boolean", "default": true },
        "extractTables": { "type": "boolean", "default": true },
        "generateBoundingBoxes": { "type": "boolean", "default": true }
      }
    }
  }
}
```

---

## 3. Job Response Schema (JSON)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "DocumentParseJobResponse",
  "type": "object",
  "required": [
    "jobId",
    "status",
    "pageCount",
    "markdownOutputUrl",
    "structuredChunksOutputUrl"
  ],
  "properties": {
    "jobId": { "type": "string" },
    "status": { "enum": ["COMPLETED", "FAILED"] },
    "pageCount": { "type": "integer" },
    "processingDurationMs": { "type": "integer" },
    "markdownOutputUrl": {
      "type": "string",
      "description": "R2 URL to full parsed markdown document."
    },
    "structuredChunksOutputUrl": {
      "type": "string",
      "description": "R2 URL to JSON array of paragraphs with page numbers and bounding boxes."
    },
    "errorMessage": { "type": "string" }
  }
}
```

---

## 4. Operational Bounds & Security

1. **Internal authentication**: DEBO_INTERNAL_AUTH_SECRET MUST be provided at runtime, contain at least 32 UTF-8 bytes, and MUST NOT have a code/default fallback. Credential comparison MUST be constant-time. Missing/weak configuration makes /ready and protected endpoints return HTTP 503.
2. **Upload bounds**: /process-file MUST reject uploads larger than 50 MiB before reading the full file into application memory. Inline JSON content MUST be bounded to 8 MiB of characters and MUST use valid base64 by default or contentEncoding: "text" for literal UTF-8 text. Missing content MUST be rejected.
3. **PDF conversion bounds**: the Docling path MUST pass `max_num_pages=500` and `max_file_size=50 MiB` to `DocumentConverter.convert` so Docling rejects over-limit documents before page processing. The pypdf and regex fallback paths MUST retain independent page-count checks; an over-limit document MUST NOT be returned as `COMPLETED`.
4. **No synthetic completion**: a job MUST NOT report COMPLETED or emit artifact URLs unless the raw source was actually downloaded and the derived artifacts were durably written to R2.
5. **Job Timeout**: 300 seconds maximum per document. Documents exceeding 300s are aborted and marked `PROCESSING_TIMEOUT`.
6. **Memory Bounds**: Worker container is capped at 4096MB RAM. If memory exceeds 90%, the worker gracefully rejects new jobs until current jobs complete.
7. **Network Isolation**: The Python worker has zero public ingress. It communicates strictly over the private Docker bridge network (`debo-internal`) with `debo-worker`.

8. **Pre-parse authentication and streamed transport bounds**: `/process-document`, `/process-file`, and `/jobs/parse` MUST authenticate the bearer token at an outer ASGI boundary before FastAPI reads `request.body()`, calls `request.form()`, decodes JSON, or performs Pydantic validation. A route-level `Depends(verify_bearer_token)` is insufficient for body-bearing routes: FastAPI 0.115.0 and 0.128.2 read/parse the body before `solve_dependencies()`. Unauthorized requests MUST be rejected without consuming the body. The outer boundary MUST count actual streamed ASGI body bytes against an endpoint-specific limit for JSON and multipart (including multipart framing); `Content-Length` is an early-rejection hint only. Regression tests MUST prove unauthorized oversized/malformed JSON and multipart requests are rejected before parsing, and that authenticated requests cannot exceed the configured byte budget.

9. **Secret syntax and readiness parity**: `DEBO_INTERNAL_AUTH_SECRET` MUST contain at least 32 UTF-8 bytes and MUST contain no whitespace characters. The exact same validator MUST be used by `/ready` and Bearer authentication. Readiness MUST return HTTP 503 for any secret that cannot be represented as exactly one Bearer credential.

10. **Usable extraction required for success**: `/process-document` and `/process-file` MUST NOT return `COMPLETED` when extraction produces zero usable chunks. Whitespace-only input, zero-item Docling output, empty extraction, or chunks without valid source-specific provenance MUST return a typed failure (for example `NO_EXTRACTABLE_CONTENT` or `PROVENANCE_UNAVAILABLE`). Non-empty Markdown alone is insufficient when no source-grounded structured chunks are available.

11. **Sanitized public errors**: HTTP responses MUST NOT include raw exception strings, stack traces, filesystem paths, credentials, upstream URLs, or internal runtime details. Return a stable operation-specific error code and correlation ID. Detailed diagnostics MUST remain server-side and be redacted before logging.

## Current implementation limitation — 2026-10-25

POST /jobs/parse currently returns a typed HTTP 503 because the repository does not yet implement an SSRF-resistant signed-URL download and durable derived-artifact upload path. This is intentional fail-closed behavior: it must not parse fixed sample bytes or return guessed R2 URLs. The endpoint can be enabled only after the real pipeline, idempotency, URL/redirect/IP validation, tenant-bound storage keys, and integration tests exist.


## Production provenance caveat — 2026-10-30

The active `/process-document` and `/process-file` routes currently call `DocumentParser`, whose PDF path falls through from Docling to pypdf and then a regex-based heuristic fallback. That fallback can synthesize page layout boxes and the placeholder text `Document content extracted.`; the Docling path also supplies a generic box when source provenance is missing. These routes can therefore return `COMPLETED` without the contract's required authentic extraction provenance. Do not use their output as verified production citations until a strict Docling-only mode rejects missing provenance and coordinate metadata is normalized or preserved. The existing hand-built PDF test is not evidence of real Docling extraction. `POST /jobs/parse` remains fail-closed with HTTP 503 until its SSRF-safe R2 download and durable artifact-write pipeline is implemented.

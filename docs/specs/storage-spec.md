# Normative Specification: Object Storage Architecture

This document is a normative specification using RFC 2119 language.

---

## 1. Storage Invariants

1. **Provider Standard**: Debo MUST use Cloudflare R2 as its primary S3-compatible raw object store to ensure zero egress bandwidth fees.
2. **Access Control**: R2 storage buckets MUST NOT be configured with public read access. Direct public access is strictly PROHIBITED.
3. **Key Namespace Convention**: Storage keys for uploaded user content MUST strictly adhere to the path convention:
   ```text
   workspaces/${workspaceId}/sources/${sourceId}/${contentHash}.${extension}
   ```
4. **Pre-signed URLs**: All client uploads and downloads MUST utilize short-lived (maximum 15 minutes) AWS Signature Version 4 pre-signed URLs generated deterministically by `@debo/storage`.
5. **CORS Restrictions**: Bucket CORS policies MUST restrict allowed origins exclusively to verified Debo domains (`app.debo.life`).


## 2. Authenticated Source Upload and Processing Boundary

- A pre-signed URL MUST be issued only after a verified actor and current workspace membership are resolved and a canonical Source row is created in Neon.
- Workspace ID, user ID, source ID, and storage key MUST be server-derived. Callers MUST NOT choose an arbitrary object key.
- The key MUST be generated from canonical workspace/source IDs and validated with `isSourceStorageKeyFor` before signing or reading an object.
- Upload URLs MUST be private, short-lived (maximum 900 seconds), and bound to the expected content type and supported integrity/size constraints. Bucket credentials MUST never reach the browser.
- The process endpoint MUST verify the persisted source/workspace relationship and actual R2 object metadata (presence, size, checksum where available, and content type) before dispatch.
- A process request MUST create one stable, versioned, idempotent source event through the accepted durable workflow engine. HTTP 202 is allowed only after durable dispatch is accepted; process-local queues or synthetic job IDs are not production dispatch.
- **Implementation status at audited main SHA `b4195a43ce1e98818578a0bbe60cee97a61cde81`:** the normative HTTP contract lists source upload/process endpoints, but no corresponding `apps/web/src/app/api/sources` handlers exist. DEBO-0032 owns implementation; the routes MUST remain marked unavailable until verified.

# Normative Specification: Object Storage Architecture

This document is a normative specification using RFC 2119 language.

## ADR reconciliation gate — 2026-11-03

Accepted ADR-0010 currently chooses a cryptographically random object key and uses the ambiguous placeholder `fileHash`; it does not define the path segment as the SHA-256 digest. This specification currently requires a content-addressed SHA-256 path. Under the repository's source-of-truth hierarchy, the accepted ADR outranks this specification until a superseding/clarifying ADR is accepted. **Do not implement or migrate the object-key path from this specification until that ADR decision is accepted.** The exact-byte SHA-256 integrity check, private storage, conditional creation, replay/overwrite prevention and tenant-bound authorization remain mandatory regardless of the chosen key identity.


---

## 1. Storage Invariants

1. **Provider Standard**: Debo MUST use Cloudflare R2 as its primary S3-compatible raw object store to ensure zero egress bandwidth fees.
2. **Access Control**: R2 storage buckets MUST NOT be configured with public read access. Direct public access is strictly PROHIBITED.
3. **Key Namespace Convention**: Storage keys for uploaded user content MUST strictly adhere to the content-addressed path convention. `sha256Hex` is exactly 64 lowercase hexadecimal characters representing the SHA-256 digest of the exact uploaded bytes. The original filename and extension belong in canonical Neon metadata, not in the object key:
   ```text
   workspaces/${workspaceId}/sources/${sourceId}/${sha256Hex}
   ```
4. **Pre-signed URLs**: All client uploads and downloads MUST utilize short-lived (maximum 15 minutes) AWS Signature Version 4 pre-signed URLs generated deterministically by `@debo/storage`. A presigned PUT is a bearer capability and may be reused until expiry; upload signing MUST bind the expected content type and a conditional-create header (`If-None-Match: *`, or an equivalent primitive verified against the configured R2 API). Reuse MUST NOT overwrite an existing object. If conditional creation cannot be verified, direct presigned PUT MUST remain disabled.
5. **CORS Restrictions**: Bucket CORS policies MUST restrict allowed origins exclusively to the exact verified browser origins in the accepted deployment topology. The current canonical web host is `web.debo.life`; do not assume `app.debo.life` is active until its redirect/proxy route is reconciled and verified.


## 2. Authenticated Source Upload and Processing Boundary

- A pre-signed URL MUST be issued only after a verified actor and current workspace membership are resolved and a canonical Source row is created in Neon.
- Workspace ID, user ID, source ID, and storage key MUST be server-derived. Callers MUST NOT choose an arbitrary object key.
- The key MUST be generated from canonical workspace/source IDs and validated with `isSourceStorageKeyFor` before signing or reading an object.
- Upload URLs MUST be private, short-lived (maximum 900 seconds), and bound to the expected content type, conditional-create semantics, and supported integrity/size constraints. Bucket credentials MUST never reach the browser. The browser-provided SHA-256 is only an expected value, not proof; the server MUST independently verify the exact stored bytes against it before accepting or processing the source.
- The process endpoint MUST verify the persisted source/workspace relationship and actual R2 object metadata (presence, size, checksum where available, and content type) before dispatch.
- A process request MUST create one stable, versioned, idempotent source event through the accepted durable workflow engine. HTTP 202 is allowed only after durable dispatch is accepted; process-local queues or synthetic job IDs are not production dispatch.
- **Implementation status at audited main SHA `8d53098d33b5f57f361ceda6bf9ac9e3f836f651`:** the normative HTTP contract lists source upload/process endpoints, but no corresponding `apps/web/src/app/api/sources` handlers exist. DEBO-0032 owns implementation; the routes MUST remain marked unavailable until verified. The current key helper still uses a sanitized filename and the current PUT signer binds only Content-Type; neither implements the content-addressed conditional-create invariant above.

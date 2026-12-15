# Multimodal media

Original media is private, immutable, and stored separately from derivatives. Use short-lived signed upload/playback URLs, MIME/size/duration/codec limits, checksums, and quotas.

FFmpeg extracts audio, thumbnails, and representative frames. PySceneDetect or equivalent proposes scene boundaries. Vision models describe selected scenes; OCR runs only when useful. Transcript segments and frame/scene records use the same media-relative timebase and link back to original timestamps.

Search combines transcript full-text, metadata filters, scene descriptions, and optional embeddings. Every result links to the original source and timestamp.

Control cost by sampling keyframes rather than analyzing every frame, using asynchronous workers, user-selected quality tiers, and per-user limits. Imported files are untrusted and must be processed in a constrained environment.

# Journaling pipeline

All capture modes create a JournalSession with one or more immutable source assets.

## Text
Validate content -> persist entry -> optionally summarize/extract memories -> attach source references -> index.

## Audio
Upload privately -> verify object -> enqueue durable job -> normalize with FFmpeg -> transcribe with timestamps -> diarize anonymous speakers -> summarize/extract candidate memories -> index transcript -> mark ready.

## Video
Upload privately -> verify media -> extract audio and keyframes/scenes -> transcribe/diarize -> analyze selected frames/OCR -> align timestamps -> extract event/memory candidates -> optional confirmed people links -> index.

## Live voice
A LiveKit session can be saved as a journal only according to the user's explicit choice of raw audio, transcript, summary, or none.

## Reliability
Use a persisted state machine, idempotency keys, retries, bounded concurrency, cancellation, and dead-letter handling. Deletion cancels queued work and removes all derivatives.

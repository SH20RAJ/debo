# Data model

PostgreSQL is canonical. This is the conceptual model; migrations are created during implementation.

## Identity
users, sessions, user_preferences, consent_records, connected_accounts, encrypted_credentials.

## Journaling/media
journal_sessions, journal_entries, media_assets, media_derivatives, processing_jobs.

## Audio/video
transcripts, transcript_segments, speaker_tracks, video_scenes, video_frames, media_annotations.

## People
people, person_aliases, person_media_appearances, identity_match_suggestions, protected_biometric_templates.

## Memory
memory_items, memory_sources, memory_embeddings, memory_relationships, memory_audit_events.

## Life intelligence
events, event_sources, goals, goal_progress, tasks, reflections, decisions.

## Agent operations
agent_runs, tool_invocations, approval_requests, approval_decisions, execution_audit_events.

## Rules
All user-owned rows require owner scope. Use tenant-consistent foreign keys and indexes. Vector similarity is never authorization. Embeddings carry model/version and source references. Biometric templates live in separate encrypted storage. Deletion covers originals, derivatives, transcripts, memories, embeddings, caches, and provider copies.

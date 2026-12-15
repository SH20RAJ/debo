# Environment variables

Planned inventory; exact names are decided during scaffolding. Never commit real secrets.

- App: NODE_ENV, APP_URL, API_URL, LOG_LEVEL
- Auth: BETTER_AUTH_SECRET, BETTER_AUTH_URL, OAuth client credentials
- Database: DATABASE_URL, DATABASE_URL_DIRECT
- Storage: S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY
- Models: provider API keys, EMBEDDING_PROVIDER, EMBEDDING_MODEL
- Workflows: INNGEST_EVENT_KEY, INNGEST_SIGNING_KEY
- Voice: LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, STT/TTS provider credentials
- OpenBot: OPENBOT_BASE_URL, OPENBOT_SERVICE_TOKEN
- Observability: SENTRY_DSN, LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, POSTHOG_KEY

Validate required values at process start. Keep server secrets out of NEXT_PUBLIC variables. Use separate credentials for local, preview, staging, and production, and rotate/revoke them safely.

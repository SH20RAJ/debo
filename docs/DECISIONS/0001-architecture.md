# ADR 0001: Modular TypeScript architecture

- Status: Accepted for initial design
- Date: 2026-12-15

Daksha spans web, media processing, memory, voice, and computer agents. Use a TypeScript monorepo with explicit domain and deployment boundaries. Daksha Core remains canonical for data and policy. Split workers and voice execution into separate services when isolation or scale requires it.

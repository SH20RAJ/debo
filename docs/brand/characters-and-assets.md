# Debo & Friends — Character Bible

## Brand promise
**Debo — Your AI companion for a more organized, capable life.**

The mascot communicates supportive interface tone; it is not a claim that AI has human emotions or consciousness. Expressions communicate UI tone, not an internal feeling.

## Debo
A friendly white-and-silver robot with a deep midnight-blue face screen, cyan features, electric-blue ear modules, and a two-leaf green sprout representing growth and memory.

### Expressions
The expression sprite sheet is `apps/web/public/brand/emotions/sprite.svg`, arranged in four columns and three rows. Its adjacent `manifest.json` maps each expression to a row, column, and intended use.

| Index | Expression | Intended use |
|---:|---|---|
| 0 | Happy | Greetings and friendly default |
| 1 | Excited | Delightful discoveries and milestones |
| 2 | Thinking | Processing and reasoning; communicate delays clearly |
| 3 | Curious | Exploration and follow-up questions |
| 4 | Determined | Focused work and planning |
| 5 | Confused | Clarification needed; never blame the user |
| 6 | Sad | Gentle acknowledgement of disappointment |
| 7 | Empathetic | Supportive conversations |
| 8 | Surprised | Unexpected findings and alerts |
| 9 | Sleepy | Rest and quiet states |
| 10 | Proud | Verified progress |
| 11 | Celebrating | Confirmed success only |

**Trust rule:** never show proud/celebrating success before the related action succeeds. On failure, prefer empathetic or thoughtful expressions over exaggerated sadness.

## Companions
- **Memo — Memory cloud:** lavender cloud archivist for capture, recall, and context.
- **Lumi — Learning owl:** golden owl companion for teaching, exploration, and connecting ideas.
- **Orbit — Focus orb:** mint-and-navy space bot for planning, tasks, habits, and momentum.

## Visual system
Navy `#101B35`; electric blue `#3B82F6`; soft white `#F8FAFC`; growth green `#65C878`; cyan `#67E8F9`.

## Production integration
`apps/web/src/app/icon.tsx` generates the app icon PNG; `apple-icon.tsx` generates the Apple touch icon; `opengraph-image.tsx` generates the 1200×630 social preview; `manifest.ts` declares install metadata and icon sources. SVG art under `apps/web/public/brand/` stays editable and scalable.

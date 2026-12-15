# Marketing and distribution strategy

## Positioning

**Daksha (formerly Debo.life): a private AI memory and life assistant that turns your journals, voice notes, conversations, and media into searchable, source-linked context — and helps you act with permission.**

Avoid positioning it as another generic chatbot or claiming a fully autonomous Jarvis before the product earns that trust. The defensible story is the combination of:
- Multimodal personal capture.
- Searchable memories with visible sources and timestamps.
- User-controlled correction, export, and deletion.
- Voice companionship and useful workflows.
- Explicit permissions around external actions.

### Suggested one-line message

“Remember your life. Find the context. Decide what happens next.”

## Audience sequence

1. **Open-source builders and AI developers** — easiest to reach through the repository, demos, issues, architecture notes, and integrations.
2. **Privacy-conscious productivity and journaling users** — validate whether source-linked memory solves a recurring problem.
3. **Creators, students, and knowledge workers** — test voice capture, reflections, weekly recaps, and project continuity.
4. **Teams / professional users** — defer until access control, retention, admin, audit, and support are mature.

Do not try to sell every audience at once. Start with developers and technically curious early adopters; learn from their actual repeated usage.

## Messaging pillars

| Pillar | Proof to publish |
|---|---|
| A journal that becomes useful | Record a voice note, see a transcript, then search the exact moment |
| Memory with receipts | Ask a question and inspect the journal/source/timecode behind the answer |
| Personal, not presumptive | Show memory review, correction, forget, export, and delete controls |
| Useful actions, not magic claims | Demo one bounded task with permission, confirmation, and an audit trail |
| Open and extensible | Document architecture, adapters, self-hosting, integrations, and contribution path |

Never claim end-to-end encryption, offline operation, biometric safety, legal compliance, or production readiness until independently demonstrated and tested.

## Distribution loop

1. **GitHub as the canonical home:** clean README, roadmap, screenshots/video demo, issue templates, security policy, contribution guide, releases, and a clear “what works today” status.
2. **A landing page:** problem statement, 60–90 second product demo, privacy model, feature availability, waitlist or install CTA, FAQ, and documentation links.
3. **Build in public:** publish small weekly engineering updates with a real result, limitation, and next step.
4. **Developer channels:** relevant Hacker News launch, Product Hunt when onboarding is polished, Dev.to, Hashnode, Reddit communities where self-promotion is allowed, and focused AI/open-source Discord communities.
5. **Direct feedback:** recruit a small cohort, interview users, watch onboarding, and measure whether they return to capture/search after the novelty wears off.
6. **Partnerships:** seek integration demos with adjacent open-source tools (notes, calendars, task systems, AI agent frameworks) only after an actual working integration exists.

## Content plan

A practical four-week launch cadence:

| Week | Main asset | Supporting posts |
|---|---|---|
| 1 — Problem | “Why your AI forgets the context that matters” | Personal memory architecture, privacy principles, project origin |
| 2 — Capture | Voice journal demo: record → transcript → search | Media processing decisions, local vs cloud transcription |
| 3 — Recall | “Ask a question and jump to the source moment” demo | Provenance, memory correction, retrieval evaluation |
| 4 — Agency | One safe, approved workflow end-to-end | Tool permissions, audit trail, roadmap and contributor call |

Keep videos short and concrete. Show the interface and the failure/permission states, not only polished AI output. Reuse a single demo as a short vertical clip, a longer walkthrough, a blog post, and a GitHub discussion.

## Launch checklist

### Before public launch
- A reproducible install or hosted demo that actually works.
- Honest feature matrix: shipped, experimental, planned.
- Demo data is synthetic or explicitly consented.
- Privacy policy, retention/deletion explanation, and security contact.
- Cost limits and provider setup are documented.
- README explains self-hosting, local/cloud boundaries, and known limitations.
- One crisp quickstart and issue templates.
- A few real users complete the core journey without developer intervention.

### Launch week
- Publish one canonical release post with screenshots, demo, repo, docs, and clear limitations.
- Ask for one specific kind of feedback, such as memory source quality or onboarding friction.
- Reply to issues and comments with reproducible steps and follow-up commits.
- Track referral source, onboarding completion, first successful capture, first successful recall, and week-one return.

### After launch
- Ship a short changelog weekly.
- Close the loop publicly on user-reported bugs.
- Publish evaluations and architecture decisions, not only feature announcements.
- Grow the roadmap from repeated user problems, not social engagement alone.

## Website and SEO

Build pages around concrete intent, not a generic wall of keywords:
- Open-source AI journal.
- Private voice journal with searchable transcripts.
- Personal AI memory with source citations.
- Self-hosted personal AI assistant.
- How to build source-grounded personal memory.

Each page should contain a genuine demonstration, setup steps, comparison or architecture details, and a clear availability status. Add structured metadata, fast performance, accessible headings, and canonical URLs. Avoid fake testimonials, keyword stuffing, and landing pages for unimplemented features.

## Monetization options

Keep the core project open and useful. Validate willingness to pay before building a complex billing system.

Potential sequence:
1. Free self-hosted core.
2. Optional hosted sync/backup and managed processing, with transparent limits and data controls.
3. Paid premium compute or larger media quotas.
4. Team administration, policy/audit features, or paid support only after proven demand.

Publish a cost model before selling an unlimited plan. Separate infrastructure costs from model usage; offer a clear path to export and self-hosting. Check third-party licenses before commercial packaging.

## Metrics that matter

- Activation: first journal successfully saved.
- Value: first source-grounded answer or transcript search.
- Retention: recurring capture and recall in week 1 and week 4.
- Trust: memory corrections, consent revocations, deletion completion, and user confidence feedback.
- Product quality: task success, source correctness, latency, crash/error rate, and cost per active user.
- Community: contributors who merge work, reproducible bug reports, and integration usage.

Followers, stars, and impressions are distribution signals, not proof of product-market fit.

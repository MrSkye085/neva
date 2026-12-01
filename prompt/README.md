# Prompt Folder

System prompt fragments read at runtime by `utils/grop.ts` / `events/messageCreate.ts` and assembled into the AI request.

## Structure
- `system.md` — base moderation system prompt (always included)
- `rules/*.md` — optional rule/momentum fragments; loaded and appended when present
- `responses/*.md` — optional response templates for `respond` / `none` actions

## Adding a new fragment
1. Add a `.md` file under `rules/` or `responses/`.
2. Restart the bot; `loadPrompts()` re-reads the folder on boot.

## Format
Plain markdown. The moderation handler wraps each fragment with a header; keep fragments focused on one topic (spam, harassment, raid, tone, etc.).

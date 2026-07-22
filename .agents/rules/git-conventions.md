---
trigger: always_on
---

# Git Conventions.md

Violating a **MUST** below means the task failed, even if the commit was made and the code runs.

## Commit messages

- **MUST**: Every commit message starts with a type prefix: `feat`, `fix`, `chore`, `refactor`, `test`, `docs`, or `migration`, followed by a short, specific description of what changed and why, in plain English. Example: `fix(uploads): reject files failing magic-byte validation`.
- **MUST**: A commit message never says only "fix," "update," "wip," or similar non-description. Future readers, human or agent, must be able to understand the change from the message alone without opening the diff.
- **PREFER**: Include a scope in parentheses when the change is localized to one area (`feat(billing): ...`), omit it when the change spans multiple areas.

## What must never be committed

- **MUST**: No API keys, secrets, `.env` files, database connection strings, or credentials of any kind are ever committed, including in commit messages, code comments, or test fixtures. If a secret is accidentally committed, it must be treated as compromised and rotated, not just removed in a follow-up commit.
- **MUST**: No generated build output, `node_modules`, or binary uploads (test images, sample exports) are committed to version control.

## Schema changes

- **MUST**: Any commit that modifies `prisma/schema.prisma` includes the generated migration file in the same commit or the same pull request. See `database-schema.md`.

## Branching and merging

- **MUST**: No direct commits to the main/production branch. All changes go through a branch and a pull request/review step, even for small fixes.
- **MUST**: A pull request that touches money, authentication, deletion logic, or webhook handling requires explicit review before merge — it is not auto-mergeable regardless of CI status.
- **PREFER**: Branch names follow `type/short-description` (e.g. `fix/upload-batch-resume`), but this is a convention, not a blocking rule.

## Pull requests

- **MUST**: A pull request description states which PRD requirement(s) or AGENTS.md rule(s) the change addresses, by number where they exist.
- **MUST**: If a change required deviating from a locked decision in AGENTS.md or the PRD (for example, the Flutterwave field-naming exception), the pull request description states the deviation explicitly. Silent deviations are not acceptable even if the reviewer might not notice.
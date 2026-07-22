---
trigger: always_on
---

# Coding Standards.md

These rules govern how code is written in this repository. Violating a rule marked **MUST** means the task has failed, even if the code builds and the feature works. Rules marked **PREFER** are strong defaults, not failure conditions — use judgment, but don't ignore them without reason.

## Language and typing

- **MUST**: TypeScript strict mode is enabled project-wide. Do not weaken `tsconfig.json` strictness to make code compile faster.
- **MUST**: Do not use `any`. If a type genuinely cannot be expressed more precisely, use `unknown` and narrow it, and leave a comment explaining why a stricter type wasn't feasible.
- **MUST**: Use Prisma's generated types for all database entities. Do not hand-roll parallel interfaces that duplicate a Prisma model's shape.
- **PREFER**: Favor explicit, readable code over clever one-liners. Optimize for a future maintainer with no context, not for fewest characters.

## Structure

- **MUST**: Business logic lives in `src/server/`. API route handlers and server actions are thin: validate input, call a `src/server/` function, return a response. Do not write multi-step business logic directly inside a route handler.
- **MUST**: Code under `src/server/` must never be imported into a file under `src/components/` or any client component. If client code needs server data, it goes through a server action or API route, never a direct import.
- **MUST**: Any function that calls an external service (Anthropic, Flutterwave, S3-compatible storage) lives in its dedicated `src/server/` subfolder (`ai/`, `billing/`, `storage/`), not scattered inline elsewhere.

## Error handling

- **MUST**: Every I/O boundary (AI API calls, Flutterwave calls, storage calls, database calls, job queue calls) has explicit error handling. An unhandled rejection is never allowed to silently fail a background job.
- **MUST**: User-facing errors do not leak internal details (stack traces, database error text, internal file paths, third-party API error bodies) to the client. Log the detail server-side; return a generic, safe message to the client.

## Naming

- **PREFER**: Name functions for what they do, not how they're implemented (`transcribePage`, not `callClaudeApi1`).
- **MUST**: Do not leave commented-out code in commits. Do not leave a `TODO` without a linked issue or a one-line reason.

## Testing

- **MUST**: Any code touching money, authentication, or data deletion has at least one test covering its main path and its main failure path. This is not optional to save time.
- **PREFER**: New business logic in `src/server/` has a corresponding unit test, even outside the mandatory categories above.

## When unsure

- **MUST**: Do not invent new features or expand scope beyond what the PRD and AGENTS.md describe. If unsure, implement the narrowest correct interpretation and flag the ambiguity rather than guessing bigger.
- **MUST**: Do not write code you know is messy "to get it working for now." A smaller, correct, well-structured piece of work is required over a larger, tangled one.
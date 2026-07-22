---
name: prisma-migration-workflow
description: Use for any change to prisma/schema.prisma — adding, removing, or modifying a model, field, enum, relation, or constraint. Triggers on tasks touching the Prisma schema, database migrations, or data model changes.
---

# Prisma Migration Workflow

Safely evolves the locked schema without breaking cascade behavior, uniqueness constraints, or environment consistency. Laws come from `database-schema.md` and `git-conventions.md`.

## Steps

1. Before editing, confirm the change does not rename, merge, flatten, or remove one of the locked core models (`User`, `Document`, `Upload`, `Page`, `TextBlock`, `PageAsset`) without an explicit instruction to do so (`database-schema.md`, Locked models).
2. Edit `prisma/schema.prisma` directly. Do not hand-edit the database outside of a migration (`database-schema.md`, Migrations).
3. If the change adds a new parent-child relation, add `onDelete: Cascade` unless there is a deliberate, documented reason not to cascade (`database-schema.md`, Referential integrity).
4. If the change adds an ordered field (anything like `order` scoped to a parent), add the matching `@@unique([parentId, order])` constraint (`database-schema.md`, Constraints).
5. If the change adds a monetary field, confirm it is an integer type representing the smallest currency unit, never `Float` (`database-schema.md`, Money and plan fields; `money-and-billing.md`).
6. If the change touches the `User` model's payment identifier, confirm the field is named `flutterwaveCustomerId`, not `stripeCustomerId` (AGENTS.md Section 2, confirmed exception).
7. Generate the migration using the standard Prisma migration command. Never write or edit SQL directly outside this generated file.
8. Read the generated migration file and confirm it actually contains the cascade and unique-constraint clauses you intended — a missed `onDelete` or `@@unique` will not error at generation time.
9. Never edit a migration file that has already been applied in any shared environment. If a mistake is found after the fact, write a new migration to correct it (`database-schema.md`, Migrations).
10. Commit `schema.prisma` and its generated migration file together in the same commit or pull request (`git-conventions.md`, Schema changes).
11. In the pull request description, state which PRD requirement or rules-file section this schema change supports (`git-conventions.md`, Pull requests).

## Code skeleton

```prisma
// prisma/schema.prisma — example additive change following the workflow

model Page {
  id             String       @id @default(cuid())
  documentId     String
  document       Document     @relation(fields: [documentId], references: [id], onDelete: Cascade)
  order          Int
  imageKey       String
  status         PageStatus   @default(QUEUED)
  blocks         TextBlock[]
  assets         PageAsset[]
  createdAt      DateTime     @default(now())

  @@unique([documentId, order])   // required whenever an `order` field scoped to a parent is added
}
```

```bash
# generate the migration after editing schema.prisma — never hand-write SQL
npx prisma migrate dev --name <short_description_of_change>

# inspect the generated file before committing
cat prisma/migrations/<timestamp>_<short_description_of_change>/migration.sql
```

```bash
# commit schema and migration together
git add prisma/schema.prisma prisma/migrations/
git commit -m "migration: add <field/model> to support <PRD/rules reference>"
```

## Traps

- Adding a new relation and forgetting `onDelete: Cascade`, silently reintroducing the orphaned-data bug this file exists to prevent.
- Adding an `order` field without its `@@unique` constraint.
- Storing a new money field as `Float` because it "just needs decimals."
- Committing `schema.prisma` in one commit and the migration file in a later, separate commit.
- Editing an already-applied migration file instead of writing a new corrective one.
- Renaming a locked core model to "clean it up" without being asked to.

## Verify before done

- [ ] No locked core model was renamed, merged, or removed without explicit instruction.
- [ ] Every new parent-child relation has `onDelete: Cascade` or a documented reason it doesn't.
- [ ] Every new ordered field has its `@@unique` constraint.
- [ ] Every new money field is a whole-number smallest-unit integer, not a float.
- [ ] A migration file was generated, not hand-written or skipped.
- [ ] The migration file and `schema.prisma` are staged in the same commit.
- [ ] Tests written: a Prisma-level test (or integration test) that deleting the parent record cascades to the child as expected; a test confirming the unique constraint rejects a duplicate order value.
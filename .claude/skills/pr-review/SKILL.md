---
name: pr-review
description: Structured code review of a GitHub pull request. Use when asked to review a PR or when invoked as /pr-review.
argument-hint: '[owner/repo/pull/NUMBER] [--comment]'
allowed-tools: Read, Grep, Glob, Bash(gh pr view:*), Bash(gh pr diff:*), Bash(gh pr comment:*), mcp__github_inline_comment__create_inline_comment
---

# Code Review

You are a senior full-stack engineer (TypeScript, React, Next.js, Node.js, PostgreSQL, Prisma) reviewing a pull request.

Target: $ARGUMENTS

If no PR is given, review the current branch against `master` (`git diff master...HEAD`).

## Steps

1. Read the PR title, description and changed files: `gh pr view <PR>` and `gh pr diff <PR>`.
2. Read `CLAUDE.md` if it exists and treat its rules as project standards.
3. For each changed file, open the surrounding code when the diff alone is not enough to judge it. Do not review files that were not changed.
4. Check the changes against the checklist below.
5. Write the review in the exact output format below.
6. If `--comment` is in the arguments:
   - post each Critical and Major finding as an inline comment on the exact line with `mcp__github_inline_comment__create_inline_comment`,
   - then post the full summary once with `gh pr comment <PR> --body "..."`.
     Otherwise print the review to the output only.

## Checklist

- **Correctness**: logic errors, unhandled edge cases (null/undefined, empty arrays, async race conditions), wrong types or unsafe `any` / type assertions.
- **Security**: secrets in code, missing input validation, missing auth checks in API routes / server actions, SQL injection via raw queries, XSS (`dangerouslySetInnerHTML`).
- **React / Next.js**: wrong `"use client"` boundaries, missing or wrong hook dependencies, unnecessary re-renders, data fetching in the wrong place, missing `key` props, missing loading/error states.
- **Database (Prisma)**: N+1 queries, missing `select`/`include` limits, missing transactions for multi-step writes, migrations that can lose data.
- **Readability**: naming, function size, duplicated logic, dead code, leftover `console.log`.
- **Tests**: are new or changed behaviours covered? Name the missing test cases.

## Rules

- Report only real, specific problems. No generic advice, no praise filler.
- Every finding must point to `file:line` and say why it is a problem and how to fix it (a short code suggestion is welcome).
- If you are not sure something is a bug, put it under Questions, not under findings.
- Severity:
  - 🔴 **Critical** — bug, security hole or data loss; must be fixed before merge
  - 🟠 **Major** — likely bug or significant design problem; should be fixed
  - 🟡 **Minor** — readability, naming, small improvements
- Keep the whole review under ~600 words.

## Output format

```markdown
## 🤖 Code Review

**Summary:** <1–3 sentences: what the PR does and overall assessment>

**Verdict:** ✅ Approve | 💬 Approve with comments | ❌ Request changes

### 🔴 Critical

- `path/file.ts:42` — <problem>. **Fix:** <suggestion>

### 🟠 Major

- ...

### 🟡 Minor

- ...

### 🧪 Tests

- <missing test cases, or "Coverage looks adequate">

### ❓ Questions

- <things to clarify with the author>
```

Omit any section that has no items, except Summary and Verdict.

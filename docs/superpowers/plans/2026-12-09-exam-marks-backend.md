# Exam Marks Verification Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a lightweight PostgreSQL-backed marks verification and category ranking API with a reusable PDF import command.

**Architecture:** Express routes call small SQL-backed services. Official candidate marks are immutable through public APIs; registrations are one-to-one and ranks are computed in PostgreSQL. A standalone PDF importer validates extracted rows before one-time insertion.

**Tech Stack:** Node.js, Express, PostgreSQL, `pg`, `pdf-parse`, Node test runner, Supertest.

**Spec:** `docs/design.md`

## Global Constraints

- No login, signup, or JWT authentication.
- Marks come only from imported official PDF data; clients cannot submit marks.
- Seat numbers are strings and ranks use descending total marks with ties sharing rank.
- Category and gender are self-declared when absent from the PDF.
- Use parameterized SQL, pagination, rate limiting, masked public leaderboard seats, and configurable thresholds.

## Review Focus

- Decimal and negative marks survive extraction and storage: importer unit tests.
- Duplicate seat numbers are rejected before insertion: importer test.
- Equal totals share rank: ranking SQL test.
- Missing Part A/B does not get invented and cannot qualify: qualification test.
- Registration is immutable publicly and duplicate registration is rejected: API test.

### Task 1: Project and database foundation

**Files:** `package.json`, `.env.example`, `src/db.js`, `src/schema.sql`, `scripts/migrate.js`, `tests/schema.test.js`

- Write a test proving schema defines the two required tables, unique seat/candidate constraints, indexes, and settings.
- Implement migration runner and pooled database helper.
- Verify with the database-backed test when `DATABASE_URL` is available.

### Task 2: PDF extraction and import validation

**Files:** `src/pdf-import.js`, `scripts/import-pdf.js`, `tests/pdf-import.test.js`

- Write failing tests for a headered table, decimal/negative values, duplicate seats, malformed rows, and a notice with no candidate rows.
- Implement text extraction, header alias detection, strict row parsing, validation report, and transaction import.
- Verify importer against the attached notice and document its one-page/zero-row result.

### Task 3: Candidate and ranking services

**Files:** `src/queries.js`, `src/ranking.js`, `tests/ranking.test.js`

- Write failing tests for registration uniqueness, tie ranks, qualified filtering, category statistics, and missing marks.
- Implement parameterized SQL services and rank/statistics mapping.

### Task 4: REST API

**Files:** `src/app.js`, `src/server.js`, `tests/api.test.js`

- Write failing endpoint tests for health, verify, register, candidate lookup/rank, leaderboard pagination/filtering, stats, validation, rate limiting, and admin correction.
- Implement routes, validation, masking, error responses, and admin-secret-protected correction/settings endpoints.

### Task 5: Documentation and final verification

**Files:** `README.md`, `sample.env`, `tests/fixtures/*`

- Add setup, migration/import commands, source limitation, API examples, ranking semantics, and threshold configuration.
- Run the full test suite, syntax checks, importer inspection, and `git diff --check`.

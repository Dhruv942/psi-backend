# Exam Marks Verification Backend Design

## Intent

Provide a small Express/PostgreSQL REST API that verifies a seat number against official imported marks, stores one self-declared category/gender registration per candidate, and calculates transparent overall and registered-population ranks.

## Source boundary

`Web_PSI_Cadre_P2_Marks_Dt_09122026.pdf` is a one-page Gujarati notice. It contains no candidate rows and links to two external list PDFs. The importer reports this accurately and does not create records from the notice. The linked PDFs can be downloaded separately and passed to the importer.

## Approach

- Express + `pg`, with SQL doing filtering, pagination, ranks, and aggregates.
- A reusable `scripts/import-pdf.js` extracts text with `pdf-parse`, detects a supported tabular header, validates numeric marks, rejects duplicates, and imports in one transaction.
- PostgreSQL stores official marks separately from self-declared registration data. Qualification thresholds live in `app_settings` and are changed through an admin-secret-protected endpoint.
- No auth is used for candidate APIs; an `ADMIN_SECRET` header is required for correction/settings operations.

## Goals / non-goals

Goals: exact string seat numbers, decimal/negative marks, duplicate protection, safe parameterized queries, rate limiting, masked public leaderboard seats, transparent official-vs-estimated rank metadata, and testable import/ranking logic.

Non-goals: identity proof, frontend, JWT/login, or claiming self-declared categories are official.

## Important data rule

The API never accepts marks from clients. If an input PDF lacks Part A or Part B, those fields remain `NULL`; no values are inferred. Part-A/Part-B qualification is only true when both official values exist and satisfy configured thresholds.

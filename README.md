# Exam Marks Verification API

Lightweight Express/PostgreSQL backend for verifying official marks by seat number and calculating transparent ranking scopes.

## Source PDF inspection

The supplied `Web_PSI_Cadre_P2_Marks_Dt_09122026.pdf` is a one-page Gujarati announcement, not a candidate marks table.

- Pages: 1
- Candidate rows in the supplied file: 0
- Duplicate seat numbers: none found (there are no rows)
- Data inconsistencies: no candidate data to validate; the notice says the two linked lists together contain 10,930 candidates.
- Embedded official list links: `Web_Q_Dt_09122026.pdf` (40+ marks) and `Web_NQ_Dt_09122026.pdf` (below 40).

The supplied notice does not contain seat numbers, Part A, Part B, or candidate totals. The importer therefore inserts zero records for it. Download the linked table PDFs separately and run the importer against each. It preserves seat strings, decimals, negative values, and leaves unavailable Part A/B fields `NULL`; it never guesses missing marks.

## Local setup

```sh
cp .env.example .env
# create a PostgreSQL database, then set DATABASE_URL in .env
npm install
npm run migrate
npm run import:pdf -- ./marks-list.pdf
npm start
```

Import is one-time and idempotent for seat numbers (`ON CONFLICT DO NOTHING`). The command prints page count, extracted rows, and warnings. A PDF with no supported table prints a warning and inserts nothing.

## APIs

```sh
curl http://localhost:3000/api/health
curl -X POST http://localhost:3000/api/candidates/verify -H 'content-type: application/json' -d '{"seatNumber":"0012"}'
curl -X POST http://localhost:3000/api/candidates/register -H 'content-type: application/json' -d '{"seatNumber":"0012","category":"ST","gender":"Male"}'
curl http://localhost:3000/api/candidates/0012/rank
curl 'http://localhost:3000/api/leaderboard?category=ST&gender=Male&qualifiedOnly=true&page=1&limit=20'
curl 'http://localhost:3000/api/statistics?category=ST&gender=Male'
```

`verify` and candidate lookup return official marks only. `register` stores one self-declared category/gender per candidate. Public leaderboard seat numbers are masked. Public registration changes are rejected; an administrator can correct them with `x-admin-secret`:

```sh
curl -X PATCH http://localhost:3000/api/admin/candidates/0012/registration \
  -H "x-admin-secret: $ADMIN_SECRET" -H 'content-type: application/json' \
  -d '{"category":"GEN","gender":"Female"}'
curl -X PUT http://localhost:3000/api/admin/settings/thresholds \
  -H "x-admin-secret: $ADMIN_SECRET" -H 'content-type: application/json' \
  -d '{"partAMin":32,"partBMin":48}'
```

## Ranking semantics

Overall rank is calculated against all imported official candidates. Category and category+gender ranks are calculated against registered candidates in that scope. Ties share the same dense rank in leaderboards; candidate rank statistics report higher and equal counts. Category statistics are estimates from registrations and are clearly labelled as such. Qualification requires both non-null Part A and Part B to meet the configured thresholds.

## Notes

The API deliberately does not claim that a self-declared category/gender or calculated rank is officially verified. No database credentials are committed; use environment variables. SQL is parameterized and leaderboard responses are paginated.
# psi-backend
# psi-backend

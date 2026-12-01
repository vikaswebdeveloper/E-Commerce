# Security

## Reporting a vulnerability

Please report security problems **privately** (e.g. via GitHub's "Report a vulnerability" under the Security tab, or by email to the address in `client/public/.well-known/security.txt`). Don't open a public issue. We'll acknowledge within a few days and keep you updated.

## What is in place

| Area | Measures |
|---|---|
| Accounts | bcrypt (12 rounds), strong-password policy, lockout after 5 failures, timing-equalised login, no user enumeration, optional **TOTP two-factor** (secrets encrypted with AES-256-GCM, single-use recovery codes, replay protection), email verification, "sign out everywhere", account deletion + data export |
| Sessions | JWT in an httpOnly, SameSite=Lax, Secure (prod) cookie; token versioning revokes sessions on password change / suspension / 2FA change |
| Access control | Role checks on every admin route, ownership enforced in queries (no IDOR), optional enforced admin 2FA (`REQUIRE_ADMIN_2FA=1`), audit log of admin actions |
| Input / output | Zod validation everywhere, HTML stripped from user text, React escaping, no raw SQL (Prisma), safe image URLs only, CSV exports neutralise spreadsheet formulas |
| Payments | Amounts computed on the server, Razorpay HMAC signature + webhook verification, idempotent payment handling, automatic refund of late payments, atomic stock and coupon handling |
| Transport & headers | HTTPS + HSTS, strict Content-Security-Policy for the site, helmet on the API, strict CORS, Origin check on state-changing requests |
| Abuse protection | Rate limits (shared via Upstash Redis on serverless), honeypot fields, upload magic-byte checks and size caps |
| Supply chain | `npm audit` in CI (fails on high), Dependabot, CodeQL |
| Secrets | Never committed (`.env` is git-ignored); production refuses to start with weak or missing secrets |

See `README.md` for the production checklist.

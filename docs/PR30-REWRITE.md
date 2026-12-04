# PR 30 draft rewrite

This is a draft copy correction, not a paid-plan launch or legal review.
No backend behavior changes are included.

## Support verification (2026-12-04 UTC)

- The PR source `client/src/lib/legal.ts` configures `support@aggeregate.tech` and `https://aggeregate.tech`. Repository searches found no independent mailbox ownership or delivery confirmation.
- Google Public DNS JSON queries (`https://dns.google/resolve?name=aggeregate.tech&type=MX`, also A/AAAA/NS/TXT) returned NOERROR. A records were `216.24.57.16` and `216.24.57.18`; NS records were `leah.ns.cloudflare.com` and `melnicoff.ns.cloudflare.com`. MX, AAAA and TXT queries had no answer records and returned the zone SOA.
- An HTTPS HEAD request to the configured site returned HTTP 200 with `x-render-origin-server: Render`, `rndr-id` and `server: cloudflare` headers. This confirms an HTTP response associated with Render and Cloudflare, not a working mailbox.
- No email was sent and no SMTP recipient probe was attempted. Absence of MX records does not by itself establish that a particular mailbox exists or cannot receive mail.

Before publication, the owner must confirm that `support@aggeregate.tech` is the intended address, that they control and monitor it for support/privacy/refund requests, and that inbound delivery works (or provide the corrected address and confirm those same facts). The configured address remains unchanged pending that confirmation.

## Scope

Pricing states Pro is planned and unavailable to buy, and the paid signup CTA is removed. Policy material about payments and refunds is conditional on a future launch. Copy distinguishes public/profile listing from active share-code access to a collection and all descendants, including descendants marked private. This document does not authorize publication.

## Validation and review

- Installed dependencies with the repository lifecycle-script policy; no lockfile changes.
- `bun run typecheck`: passed for app and client.
- `bun run lint`: passed, 0 errors and 23 React Refresh export warnings.
- `bun run build`: passed, 3358 modules transformed.
- `git diff origin/main --check`: passed.
- Reviewed the original PR description and all eight PR files against main, then reviewed the rewrite diff against the PR head. The remote PR description still describes billing/caps as active and would need rewriting when the owner chooses to update the PR; no GitHub writes were made.
- Terra audited backend behavior and edited the three legal routes; final review corrected numbering, link styling, future billing-retention wording and retained conditional refund details.
- No backend tests or browser interaction checks were run for this copy-only change. No push, merge, deployment or GitHub post was performed.

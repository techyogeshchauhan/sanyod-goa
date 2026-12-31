# Portal Security Findings and Fix Status

Audit date: 2026-11-21  
Scope: Backend authentication, admin authorization, password migration, request logging, and public registration.  
Method: Static source review. No live database, production logs, or deployed environment were accessed.

All four source-level findings have fixes in this checkout. A second audit on 2026-12-31 added SEC-05 to SEC-15 (below), also fixed.

## SEC-01: Legacy migration could store plaintext or weak password credentials

**Severity:** High  
**Status:** Fixed. The live database was checked on 2026-12-31 (counts only): no user record holds a legacy password field, so there is nothing left to clean up

The MySQL importer previously placed unrecognized values directly in `legacyPasswordHash` and retained fast MD5/SHA-1 hashes. These values could be exposed by a database or backup leak.

**Fix:** `migrate-mysql.ts` now bcrypt-hashes plaintext values as they are imported. It does not import MD5 or SHA-1 as credentials, so those users must reset their passwords. Authentication accepts only bcrypt `passwordHash` values and no longer checks legacy fields. The legacy fields remain in the schema only so old records can be scrubbed. `remediate-legacy-passwords.ts` rehashes stored plaintext values, clears weak legacy hashes and all legacy credential fields, invalidates reset tokens issued before the URL change, and reports counts without printing secrets.

**Required deployment action:** Run from `backend` after deploying the code:

```powershell
npm run security:remediate-passwords
```

Accounts that only had an MD5 or SHA-1 credential will need to use password reset. Existing reset links will be invalidated; users can request a fresh link. This command was not run because no live database was accessed. Historical database backups are outside this script and must follow the organization's backup-retention process.

## SEC-02: Admin sessions could retain stale roles or remain active after account changes

**Severity:** High  
**Status:** Fixed in source

An admin session previously supplied its own role and active state. Password changes, demotions, and deactivation did not invalidate stored sessions.

**Fix:** `requireAdmin` now reloads the admin record on each protected admin request, rejects and destroys sessions for missing or inactive admins, and refreshes the session role from the current database record. The admin `/me` endpoint also returns current database state and clears inactive sessions. Password, role, and active-state changes revoke that admin's other sessions. A self-service password change preserves only the current session.

## SEC-03: Reset tokens and email contents could be written to logs

**Severity:** High when application logs are accessible  
**Status:** Fixed in source

Reset links previously put the token in a query string. Request logging could capture URLs, and the no-SMTP fallback logged complete email contents, including active reset links.

**Fix:** New reset links carry the token in the URL fragment, which is not sent in HTTP requests. The reset-token validation API accepts the token in a POST body. The frontend removes the fragment from browser history after reading it. Request URL and token fields are redacted, error logging records only the request path, and mailer logs omit recipients and message contents. In production, missing SMTP configuration now causes a generic failure log and does not retain the message in the development outbox.

## SEC-04: Public registration could reveal whether an email was registered

**Severity:** Low  
**Status:** Fixed in source

Registration previously returned a distinct conflict response for an existing email, allowing unauthenticated account enumeration.

**Fix:** Registration now returns the same generic response for new and existing addresses, hashes the submitted password before attempting creation, and handles only duplicate-email errors as the generic outcome. Registration no longer creates a session; the frontend shows the same sign-in/reset next step for either case.

## Validation and remaining limits

- Backend and frontend TypeScript typechecks passed; tests were not run.
- No live MongoDB remediation, production log review, browser attack flow, or deployment verification was performed.
- Older reset links that put tokens in query strings are no longer accepted by the frontend. Request a fresh reset link if one of those links is still needed.

## Second audit, 2026-12-31

Method: source review, then attacks against a throwaway copy with its own database (every admin route without login and as a customer, other customers' records, private files, prices, uploads, script text in every form, sessions, login limits). All findings below are fixed and have tests, except where noted.

| ID | Severity | Finding | Fix |
| --- | --- | --- | --- |
| SEC-05 | High | A customer's name could run as code in an admin's browser: admin pop-ups wrote their title as HTML, and the "transaction ID already accepted for the booking of ..." message contains the name typed in the booking | `admin/ui.tsx` uses `titleText`. Never pass data to SweetAlert2's `title` or `html` |
| SEC-06 | High | One address could try passwords on any number of accounts, and 40 logins at once delayed every other request by 3.4 s | `loginIpLimiter`: 20 failed logins per 15 minutes per address. Passwords are hashed one at a time (`utils/passwords.ts`): the delay is now about 0.1 s |
| SEC-07 | Medium | In development the API accepted connections from the whole network, while it may use the live database | `LISTEN_HOST`; 127.0.0.1 by default outside production |
| SEC-08 | Medium | An admin session without "Remember me" stayed valid on the server for 30 days | It ends after 12 hours without use |
| SEC-09 | Low | Approving a course payment several times at the same moment gave 2 years of access; a repeated manual grant did too | One approval changes the payment, the others find it approved. A second manual grant gets `ALREADY_GRANTED` |
| SEC-10 | Low | Uploads were checked only by the type the browser reported | `middleware/upload.ts` checks the first bytes and saves the file under its real type |
| SEC-11 | Low | Consultation and programme forms emailed their confirmation to any address typed in | It goes to the email address of the account. Status emails sent by an admin still go to the typed address |
| SEC-12 | Low | The birth-chart form ran code typed into its own fields (only in the same person's browser) | The values are escaped (`kundliInput`) |
| SEC-13 | Low | Source maps published the website's source code | `sourcemap: false` |
| SEC-14 | Medium | Anyone could open an account with someone else's email address | New customers confirm the address with a link and their password ([docs/05 § B.3](../docs/05-authentication.md#register)). Only when a mail server is set up; accounts from before keep working |
| SEC-15 | Medium | The website's own pages had no security headers: other sites could show them in a frame, and injected code would have run | `shared/siteHeaders.ts`, sent by the API, which now serves the built site, and by `vite preview` |

Still to do when the site is hosted: HTTPS with a valid certificate and the production settings in [docs/12 § 11](../docs/12-migration-plan.md#11-deployment). Serving `frontend/dist` from another host would lose the headers.

Known limits: the login limits are kept in memory, so they start again when the API restarts and are not shared between several instances; admin accounts have no second login step.

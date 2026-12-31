# 14 · Open Questions and Decisions

The single place for blockers, questions for the site owner, and decisions that change behaviour or UI. Update the **Status** column as answers arrive; never change behaviour in code without an entry here.

Status values: **Open** · **Proposed** (recommendation waiting for approval) · **Decided** · **Closed** (answered/resolved).

---

## 1. Blockers (needed before the related phase)

| ID | Item | Needed for | Owner | Status |
| --- | --- | --- | --- | --- |
| B1 | Full server files `/home4/hawkswav/sanyod.in/` (incl. `admin/`, `my_courses.php`, `my_orders.php`, `get_videos.php`, `submit_consultation.php`, `view_pdf.php`) | Phases 3–7 (business rules, admin) | Site owner / Hawkswave | Open |
| B2 | phpMyAdmin SQL export (structure + data) | Models confirmation, migration (Phase 7) | Site owner / Hawkswave | Open |
| B3 | Test user account on live (or screenshots of logged-in pages) | UI of book details, programmes, doctor profile, payment, My Books/Courses/Orders | Site owner | Open |
| B4 | Admin panel walkthrough or screenshots | Admin UI (Phase 6) | Site owner | Open |
| B5 | Hosting decision for the Node stack | Deployment | Site owner | Open |

Phases 1–2 (foundation, layout, public pages) are **not blocked**.

---

## 2. Questions for the site owner

| ID | Question | Why it matters | Default if unanswered | Status |
| --- | --- | --- | --- | --- |
| Q1 | Can we get the server files and DB export (B1, B2)? | Resolves most ❓ | — | Open |
| Q2 | Can you provide a test account / screenshots of logged-in pages (B3)? | Exact UI of those pages | Use local copies | Open |
| Q3 | What does the admin panel contain today (B4)? | Admin scope | Inferred list in [04 § 9](04-workflows.md#9-admin-workflows-inferred) | Open |
| Q4 | Keep manual UPI + screenshot approval, or add a payment gateway? | Payment flow and UI | Keep manual UPI (release 1) | Open |
| Q5 | Course access: "Lifetime Access" (course pages) or "1 Year Access" (home page)? | Entitlement expiry | Lifetime | Decided 2026-12-31 (owner): **1 year** from the approval of the payment; then the course can be bought again. Book PDFs have no end date. Not every course gives a certificate: the site shows one only where it is switched on in the admin panel |
| Q6 | Does an approved hard-copy purchase also unlock the PDF? | Entitlements | Yes | Open |
| Q7 | Keep, rewrite or drop `blog`, `service`, `team`, `testimonial` (car-rental template)? Link `Peace_Building` in the menu? | Routes/content | Drop template pages (301 → home); Peace page kept, not linked | Decided (remove the Blog page; see D-21a) |
| Q8 | Real contact-page details (email instead of `Yoursite@ex.com`, map location, branches)? | Content | Use sanyod@sanyod.in, Mapusa Goa map | Open |
| Q9 | Should the navbar highlight the current page (live always highlights Home)? | UI behaviour | Highlight the current page (A5) | Proposed |
| Q10 | Should the Personal Guidance "Book Your Free Consultation" modal open from the plan/CTA buttons (it never opens on live)? | Feature | Yes (A2) | Proposed |
| Q11 | Is SEO important (needs prerendering)? | Architecture | Prerender public pages | Open |
| Q12 | Email provider and sender/admin addresses? | Notifications | SMTP on sanyod.in; admin = sanyod@sanyod.in | Open |
| Q13 | Where are doctor CVs stored, and should they be public? | Storage/access | Logged-in users only | Open |
| Q14 | Certificates: automatic or manual? Which courses? | Feature scope | Out of release 1 | Open |
| Q15 | Are doctor rating (4.7), "Verified", "Available Today", book pages/rating ("4.5 (1,234 reviews)") real data or decoration? | Data model | Admin-editable fields | Open |
| Q16 | Home stats (829K+ students, 56K+ app downloads, 4.9/5): keep the fixed numbers, or make them editable? | Content | Keep as static text | Decided 2026-12-31 (owner): numbers that can't be backed up are removed, here and on the guidance, community and peace pages. Add figures back only with a source |
| Q17 | Real social media links (all `#` today)? | Content | Hide links until provided | Open |
| Q18 | Should event listings stay login-only (live behaviour) or become public? | Access | Keep login-only | Decided 2026-12-31 (owner, with the plan of D-30): public; booking needs a login (D-35) |
| Q19 | Merge duplicate doctor records (9/10, 12/13) into one profile with two categories? | Data | Merge | Proposed |
| Q20 | Book a domain/staging URL for testing (e.g. `new.sanyod.in`)? | Deployment | — | Open |

---

## 3. Decisions log

| ID | Decision | Rationale | Status | Date |
| --- | --- | --- | --- | --- |
| D-01 | Auth uses **server-side sessions** (`express-session` + `connect-mongo`), separate user/admin cookies, CSRF token | Closest to PHP sessions, revocable ([05](05-authentication.md)) | Decided (tech) | 2026-10-12 |
| D-02 | Only `frontend/` and `backend/`; shared types/zod in `backend/src/shared`, imported via `@shared/*` | Requested structure | Decided | 2026-10-12 |
| D-03 | User session: rolling 7 days (live: browser session) | Convenience for readers/learners | Proposed | 2026-10-12 |
| D-04 | Auto-login after registration, then redirect to the requested page | Live behaviour unknown; fewer steps | Proposed | 2026-10-12 |
| D-05 | Password minimum stays **6** (as live UI); strength meter unchanged | Keep the same rules | Proposed | 2026-10-12 |
| D-06 | Approved hard copy also grants PDF access | Matches the current "purchased" check | Proposed (see Q6) | 2026-10-12 |
| D-07 | Prerender public routes for SEO | Live is server-rendered | Proposed (see Q11) | 2026-10-12 |
| D-08 | Keep the live default `<title>` on all pages; add per-page titles only if approved | "Same UI"; SEO improvement optional | Proposed | 2026-10-12 |
| D-09 | Admin panel reproduces the current admin look (red palette, Poppins) with Bootstrap 5 | Familiar to the admin | Proposed | 2026-10-12 |
| D-10 | Release 1 keeps manual UPI + screenshot + admin approval | Same workflow as live | Proposed (see Q4) | 2026-10-12 |
| D-11 | Money stored as integer paise | Avoid floating-point errors | Decided (tech) | 2026-10-12 |
| D-12 | Paid video IDs and PDFs are never sent to non-entitled users | Fixes live leaks | Decided (security) | 2026-10-12 |
| D-13 | Forgot-password emails the link (no on-screen link) | Fixes account takeover risk | Decided (security) | 2026-10-12 |
| D-14 | Every legacy `.php` URL 301-redirects to its new route | Keep links/SEO | Decided | 2026-10-12 |
| D-15 | `replica-website/docs` is the source of truth; `documentation/` is the frozen first draft | Single source | Decided | 2026-10-12 |
| D-16 | Allowed UI adjustments limited to [06 § 0.2](06-ui-design-and-components.md#02-allowed-adjustments-must-keep-the-same-look-and-feel) (A1–A10) | Controlled deviation | Decided | 2026-10-12 |
| D-17 | Page CSS scoped to a **body class** (`body.page-<name>`) by a custom PostCSS plugin, not a wrapper element; footer body rule raised; footer-defined variables dropped from page CSS | Reproduces the PHP cascade exactly (verified by pixel diffs) | Decided (tech) | 2026-10-12 |
| D-18 | Frontend on Vite 8, React Router 7, Vitest 5 (planned Vite 5 / RR 6 had open security advisories); backend on bcryptjs | 0 known vulnerabilities; no native builds | Decided (tech) | 2026-10-12 |
| D-19 | Visual checks use the captured live HTML (`reference/live-html`) rendered with the PHP site's local assets, because this network's filter blocks sanyod.in | Reproducible without live access | Decided (tech) | 2026-10-12 |

When a decision changes, add a new row (e.g. D-03a) instead of editing history, and update the affected documents.
| D-20 | Phases 3–6 built on the documented defaults while B1–B4 stay open: manual UPI + screenshot + admin approval (Q4), lifetime course access (Q5), approved hard copy unlocks the PDF (Q6), logged-in-only CV download (Q13), programmes stay login-only (Q18), duplicate doctors merged (Q19) | Owner answers pending; every default is a setting or data change, not code | Decided (defaults) | 2026-10-19 |
| D-21 | Blog route shows the live template page as it is (Q7 still open) | "Same as live" until the owner decides | Proposed | 2026-10-19 |
| D-22 | Pages whose live version was a demo or broken (`view_book.php`, `read_pdf.php`, `payment.php`, `my_orders.php`, `my_courses.php`) keep their design but show real data | The PHP copies contained placeholder books/courses or failed | Decided | 2026-10-19 |
| D-23 | Ratings/review counts (books, doctors) show only when set in the admin; no invented "4.5 (1,234 reviews)" | Q15: likely decoration | Proposed | 2026-10-19 |
| D-24 | Course video IDs seeded from the captured `course_details.php` pages; paid IDs are only returned to buyers (D-12) | Real data available without the DB export | Decided | 2026-10-19 |
| D-25 | Responsive fixes: home page no longer scrolls sideways (decorative blob clipped), section titles shrink on phones; universal `*` resets keep zero specificity when scoped (health page) | Live layout bugs / scoping fidelity | Decided | 2026-10-19 |
| D-26 | `migrate-mysql` reads the phpMyAdmin `.sql` file directly (no local MySQL needed); unknown tables/columns are reported, not guessed silently | Simpler hand-over; B2 still needed | Decided (tech) | 2026-10-19 |
| D-21a | Blog page removed at the owner's request (Q7). The home Quick Access "Blog" tile is removed too; /blog and /blog.php redirect to the home page | Owner decision (replaces D-21) | Decided | 2026-10-19 |
| D-27 | **New visual design instead of an exact replica of the live UI.** The public site uses its own design system (`frontend/src/styles/theme.css` + `frontend/src/components/ui`): warm ivory surfaces, saffron and indigo accents, Fraunces headings, Inter body text, Noto Devanagari for Hindi, shared components (`PageHero`, `Section`, `FeatureCard`, `CtaBand`, `AuthShell`, `CourseCard`, …). The topbar is removed and the legacy CSS cascade (themed Bootstrap, `style.css`, `header.css`, `footer.css`) is no longer loaded. Page layouts and UI copy (headings, labels, helper text) may be rewritten. **Unchanged:** routes and legacy redirects (D-14), workflows, form fields, validation rules, business rules, prices, access rules and security decisions ([04](04-workflows.md), [05](05-authentication.md)). Hindi/spiritual content keeps its meaning. **Replaces D-16** (adjustments limited to A1–A10). D-17 still applies to any page CSS that is kept. Pixel diffs against the live capture (D-19, [06 § 7](06-ui-design-and-components.md)) are no longer the acceptance gate: visual checks are now against this design system. The admin panel is not part of this change (D-09 stands) | Owner chose a modern redesign over pixel parity | Decided | 2026-11-21 |
| D-28 | **Data held in the PHP site folder imported before the SQL export** (`npm run import:legacy`). The folder has no database data (no `.sql`; `admin/config` is absent), only files. Copied with the same storage keys `migrate:mysql` uses, so the later SQL import links them instead of copying again: all 25 book PDFs → private `Books_pdf/` (they are 10 editions of the 4 live books; the newest edition of each is the one the seed links), 14 customer payment screenshots → private `screenshots/legacy/` (not linked to any payment until the SQL export), 11 event images → public `events/legacy/`; the 12 unused course images → `frontend/public/Courses`. The event posters show 3 real programmes missing from the seed (Koteshwar 7-day camp, Laghu Gurukulam Delhi 10–11 Jan 2026, Yuva Gurukulam 15-day online): added as **unpublished drafts** (slug `poster-…`, price 0) for the admin to review; delete them if the SQL export brings the same events. Two doctor photos belong to doctors with no record (names unknown): kept as files only | Owner asked to move all available PHP data into the replica / MongoDB now | Decided | 2026-11-21 |
| D-29 | **Removing a user's access keeps the payment record consistent.** Revoking an entitlement in the admin panel deletes the ₹0 payment that logged a manual grant; for a paid purchase of the same item it marks the payment `rejected` with the reason "Access revoked by admin" (no email, no refund handling), which removes it from revenue and lets the user buy again. An approved hard-copy order that also unlocked the PDF is left unchanged. Previously the payment stayed `approved`, so the user saw "purchased" without access and was refused a new purchase | Admin panel audit A3 ([backend/ADMIN_PANEL_AUDIT.md](../backend/ADMIN_PANEL_AUDIT.md)) | Decided (default; owner may revise) | 2026-11-22 |
| D-30 | **The site grows into a bilingual platform for philosophy, spirituality and health.** Phases: UPI per item, language layer, Darshan and dimensions, health and course types, visitor counter, full translation, launch. Hindi becomes the main address and English moves to `/en` once every page is translated; until then English stays the default. The admin panel stays in English. The meeting terms are used as follows: Gyanamrit is a teaching series, Manas Guruji is a teacher with a profile page, and "Purushkrit Book Courses" are courses on award-winning (पुरस्कृत) books | Owner's requirements brief | Decided (owner) | 2026-12-31 |
| D-31 | **Every course and programme can have its own UPI ID; books have one for PDF and hard copy.** `services/payTo.ts` is the only place that decides which UPI ID is paid. The page draws the QR code from that ID and the price; an uploaded picture is shown only for the ID it was saved with, so the code and the ID cannot disagree. Changing an ID needs a super admin and a confirmation, and is logged with the old and new value. Payments and bookings store the ID the customer was asked to pay (`paidToUpiId`). The two older book IDs stay in use until a super admin saves the shared one, so installing this version does not redirect money. Payment stays manual (transaction ID, then admin approval) | A fixed QR picture next to a different UPI ID would send money to the wrong account | Decided (owner: rules; tech: design) | 2026-12-31 |
| D-32 | **The old course QR picture (`images/Qr.png`) is no longer shown.** It is not a payment code: it holds the link `qrfy.io/1RcL-CVrmB`, which leads to a "not found" page (checked 2026-12-31). The page draws a working code for the same UPI ID instead. `Books/QR.jpg` is a valid payment code for `6355034424@upi` | Course buyers could not pay by scanning | Decided (tech) | 2026-12-31 |
| D-33 | **How the two languages work.** One language uses the plain addresses (`/courses`), the other has its code in front (`/hi/courses`). `VITE_DEFAULT_LANG` decides which: English now, `hi` once every page is translated; links with either code keep working after the change. The menu switch opens the same page in the other language and the browser remembers the choice; a link with a language code counts as a choice. Site texts are in `frontend/src/i18n/{hi,en}`. Records keep their plain fields (English, else Hindi) and store both languages in an optional `i18n` field, so existing records need no conversion. The API sends both; the web client picks one, and shows the other language where a text is missing | Search, orders, emails and old records keep working | Decided (tech) | 2026-12-31 |
| D-34 | **Darshan and Health are built from topics.** A `Topic` belongs to one part of the site (`darshan` or `health`), is a subject, a series (Gyanamrit) or a teacher (Manas Guruji), and may sit under one other topic (two levels). An `Article` is a text, a free YouTube video or an audio recording, listed under one or more topics. Courses choose their topics in the course form; a topic can also point to single course lessons, of which only the titles are public. New records start as drafts. "Darshan" appears in the menu once its first topic is published. `npm run seed:topics` adds the topics of the brief as drafts, with draft texts in both languages for the owner to approve; it never changes an existing topic. Long texts use a small set of marks (`## Heading`, `- list`, `> quote`, `**bold**`, `[text](address)`) and are never treated as HTML | The owner can add, order and rename everything without a developer | Decided (tech) | 2026-12-31 |
| D-35 | **Programmes are public, each with its own page and address (`/programs/:slug`); booking needs a login.** The page has the full description, its topics and the booking form, which replaces the booking window on the list. **A price of 0 makes a programme free:** no transaction ID, the booking is confirmed at once, one seat per account, and none once `capacity` is reached. A programme with a price is still confirmed by an admin; a customer who has already paid is accepted even when the last seat is gone, and the admin decides. **The private joining link** (Zoom, Meet, WhatsApp) is only sent to people with a confirmed booking: in the confirmation email, on the programme's page and in "Your bookings". Past programmes disappear from the lists but keep their page, so shared links and joining links go on working | Programmes can be shared and found; free classes need no manual work; a public link would let anyone in | Decided (tech; owner approved the plan) | 2026-12-31 |
| D-36 | **Health has six categories** (clinical, physical, mental, emotional, Ayurvedic, overall human health), with Aahar, Vihar and Mansik Vichar under physical health. They are topics (D-34), so the owner can rename, order and extend them. Programmes, courses and doctors choose the topics that show them; the three doctor categories of the live site stay for the consultation list. Every health page carries a note that it is not a substitute for medical advice, with the emergency number 112. The draft texts name two public numbers, 112 and Tele-MANAS 14416, and must be approved by a qualified person before they are published | Owner's requirements brief | Decided (tech); texts await approval | 2026-12-31 |

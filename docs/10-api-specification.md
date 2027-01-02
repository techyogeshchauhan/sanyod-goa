# 10 · REST API Specification (Express + TypeScript)

The API that replaces the PHP form handlers. Base path: `/api`. JSON in and out, except multipart uploads and file streams. Request bodies are validated with the zod schemas in `backend/src/shared/schemas` (also imported by the frontend through the `@shared/*` path alias; see [07-frontend-architecture.md](07-frontend-architecture.md)). Roles and permissions: [03-user-roles-and-permissions.md](03-user-roles-and-permissions.md). Authentication: [05-authentication.md](05-authentication.md).

### Auth levels

- **Public:** anyone.
- **Guest:** only when not logged in.
- **User:** logged-in customer.
- **Owner:** the user who owns the resource.
- **Entitled:** has an approved purchase of the item.
- **Admin:** admin session.

### Conventions

- Success: `200 { data }` or `201 { data }`. Lists: `{ data: T[], page, pageSize, total }`.
- Error: `{ error: { code: string, message: string, fields?: Record<string, string> } }` with 400 (validation), 401 (not logged in), 403 (forbidden / not entitled), 404, 409 (conflict, e.g. email exists / duplicate UPI ID), 413 (file too large), 429 (rate limit), 500.
- Books, courses, videos, programmes and doctors carry an optional `i18n` with both languages next to their plain fields; the client shows the current one. Admin forms send `i18n` as a JSON string; a form without it removes the translations.
- `Accept-Language: hi` or `en` (sent by the website) sets the language of the emails to the customer. Messages in answers are always in English; the website translates them ([07 § 4.1](07-frontend-architecture.md#41-languages)).
- Money is in **paise** (integer); the client formats it as `₹1,234.00`.
- IDs are Mongo ObjectIds; `legacyId` is included where useful for redirects.

---

## 1. Auth (users)

| Method | Path | Auth | Body | Response | Replaces |
| --- | --- | --- | --- | --- | --- |
| GET | `/auth/csrf` | Public | — | `{ csrfToken }` (send as `X-CSRF-Token` on writes) | — |
| POST | `/auth/register` | Guest | `{ name, email, password }` | `200 { message }`, the same for new and known addresses; no session. Sends the confirmation link ([05 § B.3](05-authentication.md#register)) | `register.php` |
| POST | `/auth/login` | Guest | `{ email, password, confirmToken? }` | `{ user }` + session cookie (`sanyod.sid`); `403 EMAIL_NOT_CONFIRMED`, `503 EMAIL_UNAVAILABLE` | `login.php` |
| POST | `/auth/logout` | User | — | `204` | `logout.php` |
| GET | `/auth/me` | Public | — | `{ user \| null }` | header session check |
| POST | `/auth/forgot-password` | Guest | `{ email }` | `200 { message }` (**always the same**) + email with link | `forget.php` |
| GET | `/auth/reset-password/validate?token=` | Guest | — | `{ valid, email? }` | `reset_password.php` (GET) |
| POST | `/auth/reset-password` | Guest | `{ token, password, confirmPassword }` | `200` + logged in ("Set New Password & Login") | `reset_password.php` (POST) |

Validation: `name` 2–100; `email` valid; `password` ≥ 6 (UI rule); `confirmPassword === password`.

## 2. Books

| Method | Path | Auth | Response | Notes |
| --- | --- | --- | --- | --- |
| GET | `/books` | Public | `[{ id, legacyId, slug, title, cover }]` | Published, sorted |
| GET | `/books/filters` | Public | `{ categories, languages }`, each `[{ value, label, count, i18n? }]` | Spiritual Library. `value` goes into `?category=` / `?language=`; the label exists in both languages. `?q=` on `/books` searches the texts of both languages |
| GET | `/books/:slug` | User | `{ id, slug, title, author, description, pages, publishedYear, rating, reviewCount, cover, pricePdf, priceHardcopy, hardcopyAvailable }` | Live requires login |
| GET | `/books/:id/purchase-status` | User | `{ pdf: 'not_purchased'\|'pending'\|'approved'\|'rejected', hardcopy: …, order?: { orderNumber, status } }` | Latest payment per type |

## 3. Payments (books, courses, events)

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| POST | `/payments` | User | **multipart**: `itemType` (`book_pdf`\|`book_hardcopy`\|`course`\|`event`), `itemId`, `upiTransactionId`, `screenshot` (file, ≤ 5 MB, jpg/png/webp/gif), `shippingAddress` (JSON, required for `book_hardcopy`), `eventBooking` (JSON `{name,email,phone}` for `event`) | `201 { id, orderNumber, status: 'pending', amount }` |
| GET | `/payments/:id` | Owner | — | `{ id, orderNumber, itemType, item, amount, status, createdAt }` (payment success page) |
| GET | `/payments` | User | — | own payments (payment status page) |

Server rules:

- `amount` is calculated from the item: PDF = `pricePdf`, hard copy = `priceHardcopy`, course = `price`, event = `price`.
- Reject with 409 if the user already has an approved entitlement or a pending payment for the same item.
- Reject with 409 on a duplicate `upiTransactionId`.
- Generate `orderNumber` (`ORD` + `YYYYMMDDHHMMSS` + 3 digits).
- For hard copies, create the `Order`; for events, create the `EventBooking`.
- Emails: customer confirmation (PDF / hard-copy / course / event template) + admin notification.

## 4. Library (purchased content)

| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| GET | `/library/books` | User | purchased books + stats `{ total, pdfCount }` (My Books) |
| GET | `/library/books/:bookId/pdf` | Entitled | **PDF stream** (`Content-Type: application/pdf`, `Content-Disposition: inline`; `?download=1` → attachment) |
| GET | `/library/courses` | User | purchased courses with progress placeholder (My Courses) |

## 5. Orders (hard copies)

| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| GET | `/orders` | User | `[{ orderNumber, book: {title, cover}, amount, status, shippingAddress, createdAt, statusHistory }]` |
| GET | `/orders/:orderNumber` | Owner | single order |

## 6. Courses and lessons

| Method | Path | Auth | Response | Notes |
| --- | --- | --- | --- | --- |
| GET | `/courses` | Public | `[{ id, legacyId, slug, title, shortDescription, image, price, discountPercent, originalPrice, videoCount, isPurchased?, isNewArrival, isPopular }]` | `?home=1` returns `{ newArrivals, popular }`; `isPurchased` only when logged in. `?recommended=1` returns `[{ course, recommendedFor, lessons: [{ id, kind, title, durationSec, isFree, recommendedFor }] }]`: every published course that is suggested for a result of the Personality Test, or has such lessons. The browser picks those of the visitor, so the result is never sent ([D-49](14-open-questions-and-decisions.md#3-decisions-log)) |
| GET | `/courses/:slug` | Public | `{ course (with type), books (with awards), payTo, purchase }` | `purchase` only for a logged-in user |
| GET | `/courses/:slug/videos` | Public | `[{ id, order, kind, title, isFree, durationSec, canAccess, youtubeId? }]` | All lessons. **`youtubeId` only when `isFree` or the user is entitled** (fixes the leak); texts and PDFs are never in the list |
| GET | `/courses/:slug/lessons/:id` | User | `{ id, title, body }` | A text lesson, for an entitled user or when it is free; else 403 `NOT_PURCHASED` |
| GET | `/courses/:slug/lessons/:id/pdf` | User | the PDF | Same rule. `?download=1` saves it as a file |

## 6a. Darshan and Health topics

| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| GET | `/topics/:section` | Public | published topics of `darshan` or `health` in menu order: `[{ slug, kind, title, summary, icon, image, parentSlug, articleCount }]` |
| GET | `/topics/:section/:slug` | Public | `{ topic (with body), parent, children, articles, lessons, courses, events, doctors }`. `lessons` never contain a `youtubeId`; `events` are those that can still be booked |
| GET | `/topics/:section/:slug/:article` | Public | `{ article (with body, youtubeId, audio), topic, previous, next }` |

## 7. Doctors and consultations

| Method | Path | Auth | Body / Response |
| --- | --- | --- | --- |
| GET | `/doctors` | Public | `[{ id, legacyIds, slug, name, categories, specialisations, qualification, experienceYears, fee, photo }]` |
| GET | `/doctors/:slug` | User | full profile (`bio`, `rating`, `isVerified`, `availabilityText`, `hasCv`) |
| GET | `/doctors/:id/cv` | User | CV file stream (404 if none) |
| POST | `/consultations` | User | `{ doctorId, patientName, patientEmail, patientPhone, patientAge, medicalIssue, appointmentDate, preferredTime, symptoms, additionalNotes?, consentAccepted: true }` → `201 { id, status: 'pending' }` + emails |
| GET | `/consultations` | User | own requests |

Validation: phone `^[0-9]{10}$`; age 1–120; `appointmentDate` ≥ today (Asia/Kolkata); `preferredTime ∈ {morning, afternoon, evening, any}`.

## 8. Events (programmes)

| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| GET | `/events` | Public | programmes that can still be booked, by category and order; no UPI IDs |
| GET | `/events/:slug` | Public | `{ event (with details, topics), payTo, state: 'open' \| 'full' \| 'closed', booking }`. `booking` is the viewer's own: `{ status, createdAt, joinUrl }`, with `joinUrl` only when confirmed. Past programmes keep their page |
| POST | `/event-bookings` | User | `{ eventSlug, name, email, phone, upiTransactionId? }` → `201 { id, status, message }`. With a price: 400 without `upiTransactionId`, saved as `pending`. Free: `confirmed` at once; 409 `ALREADY_BOOKED` or `EVENT_FULL`. 409 `EVENT_PASSED` after the start day |
| GET | `/event-bookings` | User | own bookings, with `joinUrl` when confirmed |

## 9. Forms (new: currently nothing is saved)

| Method | Path | Auth | Body |
| --- | --- | --- | --- |
| POST | `/contact` | Public | `{ name, email, phone?, project?, subject, message }` |
| POST | `/guidance-requests` | Public | `{ name, email, preferredMentor: 'swami'\|'priya'\|'rajan'\|'any', goals?, plan? }` (fields of the "Book Your Free Consultation" modal) |
| POST | `/newsletter` | Public | `{ email }` → 200 even if already subscribed |

All three: rate-limited, spam check (honeypot field / Turnstile), admin email notification.

## 10. Settings (public site configuration)

| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| GET | `/settings/public` | Public | `{ phone, email, address, workingHours, socialLinks, announcement }`. `announcement` is the message shown on top of every page, `{ id, text, linkText, linkUrl }` in the language of the request, or null when none is shown today; `id` changes with every saved change, so a closed message comes back. No UPI IDs: each book, course and programme returns its own `payTo: { upiId, qrImage }` (books: `payTo.pdf` and `payTo.hardcopy`) |
| GET | `/gallery` | Public | `[{ id, image, captionHi, captionEn }]`: the published photos of the home page, in order. The page falls back to the other language when a caption is empty |
| GET | `/videos` | Public | `{ videos, shorts }`: every published video, the newest first; Shorts with the Gita by its verses, then the others. With `?home=1`: `{ ring, shorts }`, the ring of the home page in its order (filled up to 5 with the newest) and 12 Shorts ([D-48](14-open-questions-and-decisions.md#3-decisions-log)) |
| GET | `/videos/:id` | Public | One video by its ID on YouTube, with `description` (a few plain sentences, often empty) and `next`, up to 8 videos of which those on the same subject come first. 404 if it is not published |
| GET | `/visits` | Public | `{ total, since }`: visitors so far; `since` is the first day counted, or null if a starting figure is set ([D-38](14-open-questions-and-decisions.md#3-decisions-log)) |
| POST | `/visits` | Public | Same answer. Counts this browser if its cookie `sanyod.visit` has no date or an earlier day's. Bots get the number without being counted. Limit: 100 new visits per hour and IP address |

---

## 11. Admin API (`/api/admin/*`, Admin only)

| Area | Endpoints |
| --- | --- |
| Auth | `POST /admin/auth/login { username, password, remember }` · `POST /admin/auth/logout` · `GET /admin/auth/me` |
| Dashboard | `GET /admin/dashboard` → counts (users, pending payments by type, orders by status, consultations, bookings, revenue this month) |
| Key figures | `GET /admin/kpis?range=7d\|30d\|90d\|12m` → revenue, sales, average sale, registrations, visits and review time, each with the period before and a series for the chart; revenue by source; best sellers ([D-44](14-open-questions-and-decisions.md#3-decisions-log)). `GET /admin/sections` → a few figures for every section of the panel. Both are kept for 15 seconds; an admin's own change clears them |
| Search | `GET /admin/search?q=` (2 letters or more) → up to a few hits per kind: users, payments, orders, bookings, consultations, books, courses, programmes, doctors, topics, articles |
| Downloads | `GET /admin/export/:kind` (`payments`, `orders`, `bookings`, `consultations`, `users`), with the filters of the list and `from`, `to` (days in India, both included) → CSV. Consultations leave out the symptoms and notes. Every download is written to the audit log |
| Visitors | `GET /admin/visits?days=30` (7 to 366) → `{ total, days: [{ day, visitors, newVisitors }] }`, oldest day first, days without visitors included |
| Payments | `GET /admin/payments?status=&itemType=&q=` · `GET /admin/payments/:id` · `GET /admin/payments/:id/screenshot` (stream) · `POST /admin/payments/:id/approve` (creates entitlement / confirms booking / sets order processing, emails the user) · `POST /admin/payments/:id/reject { reason }` |
| Orders | `GET /admin/orders?status=` · `PATCH /admin/orders/:id { status, trackingNumber?, courier? }` |
| Books | `GET/POST /admin/books` · `GET/PATCH/DELETE /admin/books/:id` · multipart `cover`, `pdf`; `awards` as a JSON list `[{ name, year, i18n }]` |
| Courses | `GET/POST /admin/courses` · `GET/PATCH/DELETE /admin/courses/:id` (multipart `image`). `recommendedFor[]` here and in lessons: without the field the saved choice stays |
| Lessons | `kind`, `title` and `youtube`, `body` or a multipart `pdf`: `GET/POST /admin/courses/:id/videos` · `PATCH/DELETE /admin/videos/:id` · `POST /admin/courses/:id/videos/reorder { ids[] }` |
| Topics | `GET /admin/topics` (all, both sections) · `POST /admin/topics` · `PATCH/DELETE /admin/topics/:id` (multipart `image`) · `GET /admin/lessons` (course lessons that can be linked). A topic with sub-topics or articles can't be deleted (409) |
| Articles | `GET /admin/articles?topicId=&status=&q=` · `POST /admin/articles` · `PATCH/DELETE /admin/articles/:id` (multipart `image`, `audio`) |
| Doctors | `GET/POST /admin/doctors` · `PATCH/DELETE /admin/doctors/:id` (multipart `photo`, `cv`) |
| Consultations | `GET /admin/consultations?status=` · `PATCH /admin/consultations/:id { status, adminNotes }` |
| Events | `GET/POST /admin/events` · `PATCH/DELETE /admin/events/:id` (multipart `image`; `details`, `topicIds`, `joinUrl`) · `GET /admin/event-bookings?eventId=` · `PATCH /admin/event-bookings/:id { status, notify? }` |
| Users | `GET /admin/users?q=` · `GET /admin/users/:id` (purchases, orders) · `PATCH /admin/users/:id { isActive }` |
| Entitlements | `GET /admin/entitlements?status=active\|ending\|ended&itemType=&q=` · `PATCH /admin/entitlements/:id { lastDay }` (a day in India, or null for no end date) · `POST /admin/entitlements { userId, itemType, itemId }` (manual grant) · `DELETE /admin/entitlements/:id` |
| Messages | `GET /admin/contact-messages` · `GET /admin/guidance-requests` · `GET /admin/newsletter-subscribers` (CSV export) · `PATCH …/:id { status }` |
| Announcement | `GET/PUT /admin/announcement { enabled, text, linkText, linkUrl, i18n, startDay, endDay }` (every admin) |
| Personal data (super admin) | `POST /admin/personal-data/find` and `/delete` with `{ email }`: what is stored under an address (`account`, `removes`, `keeps`, `open`), and deleting it; 409 `DATA_IN_USE` while something is open, 404 if nothing is stored. `GET /admin/personal-data/old`, `POST /admin/personal-data/old/delete`: records past their time |
| Home page gallery | `GET/POST /admin/gallery` · `PUT/DELETE /admin/gallery/:id` (multipart `image`; `captionHi`, `captionEn`, at least one; `sortOrder`, lowest first; `isPublished`). A replaced or deleted photo is also removed from the storage |
| Videos | `GET /admin/channel-videos?q=&status=new\|published\|hidden\|unavailable&kind=&subject=` · `PATCH /admin/channel-videos/:id { title, i18n, subject, part, kind, status, ringPosition }` (a place in the ring is taken from the video that had it) · `GET /admin/channel-videos/state` (last check, its error) · `POST /admin/channel-videos/sync` reads the channel now; 502 `YOUTUBE_ERROR` if YouTube refuses |
| Settings | `GET/PUT /admin/settings` (contact info, `upiIdBooks`, `upiIdDefault`, optional QR images, working hours, social links, `visitorsBefore`). `PUT` is super admin only. The course and programme forms accept `upiId`, `qrImage` and `removeQrImage`; a change by an ordinary admin gets 403 |
| Admins | `GET/POST /admin/admins` · `PATCH /admin/admins/:id` (superadmin only) |

Every admin write is recorded in `auditLogs`.

---

## 12. Legacy redirect endpoint

`GET /*.php` (case-insensitive) → **301** to the new route, using `legacyId` look-ups for `books`, `subject_id` and `doctor_id` parameters. See [12 § 4](12-migration-plan.md#4-url-and-route-mapping).

---

## 13. Example shared schema

```ts
// backend/src/shared/schemas/payment.ts
import { z } from 'zod';

export const addressSchema = z.object({
  fullName: z.string().trim().min(2),
  phone: z.string().regex(/^[0-9]{10}$/, '10 digit phone number'),
  address: z.string().trim().min(5),
  city: z.string().trim().min(2),
  state: z.string().trim().min(2),
  pincode: z.string().regex(/^[0-9]{6}$/, '6 digit pincode'),
  landmark: z.string().trim().optional(),
});

export const createPaymentSchema = z.discriminatedUnion('itemType', [
  z.object({ itemType: z.literal('book_pdf'), itemId: z.string(), upiTransactionId: z.string().trim().min(6) }),
  z.object({ itemType: z.literal('book_hardcopy'), itemId: z.string(), upiTransactionId: z.string().trim().min(6), shippingAddress: addressSchema }),
  z.object({ itemType: z.literal('course'), itemId: z.string(), upiTransactionId: z.string().trim().min(6) }),
  z.object({
    itemType: z.literal('event'), itemId: z.string(), upiTransactionId: z.string().trim().min(6),
    eventBooking: z.object({ name: z.string().min(2), email: z.string().email(), phone: z.string().regex(/^[0-9]{10}$/) }),
  }),
]);
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
```

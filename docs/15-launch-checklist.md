# 15 · Launch Checklist

What has to happen before the new website replaces the old one. **Part A is for the site owner**, part B for the person who sets up the server.

---

## Part A: The owner

### A1. Money: check before anything else

| # | To do | Where |
| --- | --- | --- |
| 1 | Decide the one UPI ID for all books. Until it is saved, PDFs and hard copies keep their two old IDs | Admin → Settings → Payments (UPI) |
| 2 | Check the UPI ID for courses and programmes. Give a course or programme its own ID only if it needs one | Settings, and the form of the course or programme |
| 3 | Pay ₹1 to each UPI ID from your own phone, and check that it arrives in the right account | A UPI app |
| 4 | Open one payment page for each UPI ID, scan the QR code with Google Pay, PhonePe and Paytm, and compare the ID, name and amount | The new site |

Only a super admin can change UPI IDs. Every change is listed in the Activity Log with the old and the new ID.

**The QR picture on the old course payment page (`images/Qr.png`) is not a payment code.** It opens a web page that no longer exists, so nobody can pay with it. The new site draws its own codes from the UPI ID and the price.

### A2. Texts to approve

All of these are drafts. Nothing in the first two rows is public until you publish it.

| # | Text | Who should read it | Where |
| --- | --- | --- | --- |
| 1 | 19 Darshan topics (Gyanamrit, Manas Guruji, the perspectives, the eight emotional disturbances, the three bodies) | You or a teacher of the tradition | Darshan & Health topics |
| 2 | 9 Health topics (six categories, Aahar, Vihar, Mansik Vichar) | **A qualified doctor or Vaidya.** They name two helplines, 112 and Tele-MANAS 14416: please check both numbers | Darshan & Health topics |
| 3 | The Hindi of the whole website, and the emails | A careful Hindi reader | The website |
| 4 | The translated descriptions of courses, books, programmes and doctors | A reader of both languages | The forms, tabs "हिन्दी" and "English" |
| 5 | The titles of the videos in Hindi and English. They were written from the titles on YouTube, without watching the videos. The title of Gita verse 20 comes from the verse itself, and verses 1, 3, 5, 6 and 11 were numbered by their order on the channel | You | Admin → Videos |
| 6 | Terms, privacy policy and refund policy ([D-46](14-open-questions-and-decisions.md#3-decisions-log)) | You, then a lawyer | `/terms`, `/privacy`, `/refunds` |
| 7 | Personality Test ([D-49](14-open-questions-and-decisions.md#3-decisions-log)): the English words of the two posters; "स्निग्ध" instead of "स्निन्ध" in the Hindi one; and two new sentences for a Physical Test with two equal doshas or three (the old site showed a text about Sattva, Rajas and Tamas there). The one for three calls the balance ideal and advises to keep the present routine | You; the health part a Vaidya | `/personality-test`, and the same with `/en` in front |
| 8 | The English titles of 45 lessons in "Sampurna Swasthya Vigyan" and "Emotional Command" | A reader of both languages | Admin → Courses & Lessons → Lessons |

### A3. Content only you can supply

- [ ] For the terms and policies: the legal name, the full address, the name of the grievance officer, and the day from which they apply (`frontend/src/config/business.ts`). Until then these pages say that they are drafts.
- [ ] Gyanamrit teachings, and Manas Guruji's life story and photo. Please confirm the spelling "मानस गुरुजी".
- [ ] For each award-winning (पुरस्कृत) book: the name of the award and the year. The site shows an award only where one is entered.
- [ ] **New dates for the programmes.** All dated programmes are in the past and no longer appear in the list. Their pictures are missing too.
- [ ] Contact details, opening hours and the links to your social media pages (Settings).
- [ ] The total number of visitors of the old site, if your hosting has it (Settings → Visitor counter). Otherwise the counter starts at zero.

### A4. Please confirm or correct

| Where | Question |
| --- | --- |
| Personal Guidance and Community pages | Are the mentors, members, testimonials and the satsang times real? If they came with a template, they should go. One testimonial promises relief from chronic back pain, which needs proof |
| Peace Building page | Are the partners and initiatives real? |
| Personality Test, courses after the result ([D-49](14-open-questions-and-decisions.md#3-decisions-log)) | They were chosen from the titles of the lessons; please check the table below. Change them in Admin → Courses & Lessons, *Recommended for* |
| About page | One picture carries the watermark "Vaastu International". Do you have the right to use it? |
| Dr. Manoranjan Shau | The biography says 15 years of experience, the profile says 10 |
| Sankhyakarika course | Lessons 35 and 36 show the same video |
| Videos ([D-48](14-open-questions-and-decisions.md#3-decisions-log)) | 13 videos are hidden: four that may offend (Arab culture, Brahma and Saraswati, varna and caste, "Does God exist?"), four trailers, and five others (a past camp, an appeal for support, a live stream, a clip of 6 seconds, one about Paryavaran Baba). Publish the ones you want. Is Maharaj Ji the one who speaks in all the others? |
| Delivery of printed books | The book page says "3-5 business days delivery", the page after the order "ships 3-5 business days after approval", the email and the terms 4–7 days in all. Which one is right? |
| Deleting data | Are the periods right: consultation requests 3 years, messages 1 year, payments up to 8 years? Somebody has to open Admin → Personal data about once a month and press *Delete old records*: nothing is deleted by itself ([D-47](14-open-questions-and-decisions.md#3-decisions-log)) |

**Courses after the Personality Test.** The numbers are those of the lessons.

| Result | Course | Lessons shown with it |
| --- | --- | --- |
| Vata | Sampurna Swasthya Vigyan | 3 Ayurveda: Vata, 24 Joint pain, 25 Digestive problems |
| Pitta | Sampurna Swasthya Vigyan | 4 Ayurveda: Pitta, 25 Digestive problems, 27 Skin diseases |
| Kapha | Sampurna Swasthya Vigyan | 5 Ayurveda: Kapha, 26 Cough problems |
| Sattva | Emotional Command; Sankhyakarika (without lessons) | 13 Turning the mind inward, 15 Breadth of intellect, 16 Purity of Chitta |
| Rajas | Emotional Command | 2 Desire and anger, 7 Ego, 8 Greed and need, 12 Steadiness of mind |
| Tamas | Emotional Command | 1 Patience, 3 Freedom from attachment, 5 Fear, 6 Freedom from addiction |

Two equal natures show the lessons of both; a balanced result shows the courses without lessons. The audio book "Dhairya" is left out while it has no lessons and can't be bought.

---

## Part B: The technician

### B1. What the hosting must offer

- Node.js 20.19 or newer, running all the time. PHP-only hosting is not enough.
- MongoDB (own server or Atlas) in the same region.
- A folder for uploads that survives a new deployment (`STORAGE_DIR`). It holds book PDFs and payment proofs.
- HTTPS for the domain. Without it nobody can log in.
- A mail account on the domain. **While `SMTP_HOST` is set but does not work, new customers cannot log in** ([D-40](14-open-questions-and-decisions.md#3-decisions-log)).

Settings and the Nginx example are in [12 § 11](12-migration-plan.md#11-deployment).

### B2. Staging first

Do steps 1–9 on a staging address with a **copy** of the database, then again for the real site.

1. **Back up** the database (`mongodump`) and the storage folder. Restore the backup somewhere once, to be sure that it works.
2. Get the code: `npm ci` in `backend/` and `frontend/`. Do not leave out the development packages (`--omit=dev`, or `NODE_ENV=production` in the shell): the build and the scripts below need them.
3. Write `backend/.env` ([12 § 11](12-migration-plan.md#11-deployment)). Use a new `SESSION_SECRET`. Check twice that `MONGODB_URI` names the right database.
4. `npm run build` in `frontend/`, then in `backend/`. To start with English as the main language, set `VITE_DEFAULT_LANG=en` for the frontend build.
5. In `backend/`, in this order. All four can be run again without harm:

   | Command | Does |
   | --- | --- |
   | `npm run db:init` | New collections and indexes. **Needed at every update**: free bookings fail without the new index |
   | `npm run seed:topics` | Adds the Darshan and Health topics as drafts |
   | `npm run seed:translations` | Adds the missing language to the courses, books, programmes and doctors of the old site. Visible at once |
   | `npm run seed:recommendations` | First choice of the courses after the Personality Test, and English lesson titles. Visible at once |

   `npm run seed` is only for an empty database. Moving the data of the old site: [backend/README](../backend/README.md#migrating-the-live-data), before the last three commands.
6. For the videos, put `YOUTUBE_API_KEY` into `backend/.env`: [Google Cloud Console](https://console.cloud.google.com) → enable "YouTube Data API v3" → Credentials → API key, restricted to that API. Without it the page `/videos` stays empty.
7. `npm start` in `backend/`. The log must say "YouTube channel read", and must not say "The website is not built" or "The mail server cannot be used".
8. `npm run create-admin -- --username <name> --password <password> --role superadmin`, if there is no super admin yet.
9. Go through B3.

### B3. Test on staging

- [ ] The main address is in Hindi and `/en` in English. The switch stays on the same page, on a phone too.
- [ ] Register with a new address: the email arrives, its link leads to the login page, and the login works.
- [ ] Buy a PDF and a hard copy: both pages show the same UPI ID. Approve one, reject the other; both emails arrive in the language used.
- [ ] Buy a course: its lessons open only after the approval.
- [ ] Book a free programme: confirmed at once, and the joining link is visible only to the guest.
- [ ] Log in as an ordinary admin: the UPI fields cannot be changed.
- [ ] Play a talk and a Short on the home page, on an Android phone and an iPhone too: start, next, full screen, swipe, Back.
- [ ] Take the Physical and the Emotional Test to the end, in both languages: the result names the nature, and courses with working links stand below it.
- [ ] Open a book PDF, a video, the map on the contact page and the Personality Test. The browser console shows no "Content Security Policy" errors.
- [ ] Open the site in two browsers: the visitor counter goes up by two, and not again on reload.
- [ ] Old addresses such as `/books.php` and `/course_details.php?subject_id=7` lead to the new pages.

### B4. Go live

1. Choose a quiet hour. Set the old site to read-only and copy its newest data.
2. Repeat steps 1–8 for the real database.
3. Point the domain to the new server and switch on HTTPS.
4. Make **one small real payment for every UPI ID**, approve it, and check the money in the bank account.
5. Open `/robots.txt`: the address in it must be the real one (`APP_URL`). Then give Google the address of `/sitemap.xml` in the [Search Console](https://search.google.com/search-console).
6. Watch the API log and the inbox for a day. Set up daily backups of the database **and** the storage folder.
7. Delete server logs after one year and replace old backups, as the privacy policy says. After a backup is restored, delete again what people had asked to be deleted in the meantime. Do not run `npm run migrate:mysql` again after people have had data deleted: it would bring back accounts without purchases.

### B5. Going back

- **Problem in the new version:** deploy the previous version again. New fields are optional, so the older code ignores them; no database change has to be undone.
- **Problem in the data:** restore the backup from step 1. Everything since then is lost with it, payments included. So make a second backup first, and enter the newer payments again from it.
- **Whole move:** point the domain back to the old site, which stays read-only on a private address for 30 days.

---

## Not part of this release

Payment gateway, automatic certificates, a mobile app, and pages built on the server for search engines.

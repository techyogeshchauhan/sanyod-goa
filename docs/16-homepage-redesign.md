# 16 · SANYOD homepage redesign

> Built and merged on 1 January 2027 ([D-45](14-open-questions-and-decisions.md#3-decisions-log)). Sections 1 to 3 describe the page as designed; section 4 is the order of work that was followed.

**Hindi and English homepages** · [Open the original interactive concept](homepage-preview.html)

## Managing the homepage gallery

Open **On the website → Home page gallery** in the admin panel (`/admin/gallery`) and click **Add photo**. Choose a JPG, PNG, WebP or GIF of at most 5 MB, describe the photo in Hindi or English, and set its position. Lower numbers appear first. Enter both captions for a translated slideshow. A single caption is shown in both languages.

Tick **Published** and click **Save photo**. Use **Edit** to change a caption or position, replace an image or hide a slide. Hidden photos remain accessible to anyone with their file link. **Delete** removes the stored file as well as its gallery entry.

Refresh the homepage to see changes below the opening artwork. No section appears until the first photo is published. One photo stays still. Two or more advance every six seconds while in view. Hover to pause temporarily, or use the pause button, arrow keys or swipe. Manual navigation pauses playback until you press play. Reduced motion starts the gallery paused.

The first screen should tell a new visitor what they can learn, let them start in one click and give returning students a short route back to their courses. The preview demonstrates the opening scene and navigation concept. Its course examples are illustrative.

## 1. A morning at SANYOD

Use the gold circle in the existing [sage illustration](../frontend/public/images/SanYod.jpg) as the starting point. A larger sun rises behind the whole poster, with fine lotus petals appearing around its edges. The text and the seated figure stay still. The last frame becomes the page artwork.

Keep the site's ivory, indigo and saffron palette. Use indigo for filled buttons, ink for body text and gold for ornament. Keep the complete 2∶3 poster, including its Hindi lettering, in both languages. Describe the actual illustration in the translated alt text. Confirm the subject before using a personal name.

| First screen | हिन्दी at / | English at /en |
| --- | --- | --- |
| Heading | संस्कृत और भारतीय दर्शन सीखें | Learn Sanskrit and Indian philosophy |
| Supporting line | गीता, योगसूत्र और सांख्य का अध्ययन करें। अपनी गति से, हिन्दी में। | Study the Gita, Yoga Sutras and Sankhya at your own pace, with lessons in Hindi. |
| Primary action | कोर्स देखें | Explore courses |
| Secondary action | परिचय देखें | Watch introduction |
| Signed-in shortcut | मेरे कोर्स | My courses |

## 2. How the homepage reads from top to bottom

| Section | What a visitor sees and can do |
| --- | --- |
| Header | Keep the shared navigation, language switch, sign-in and account menu. The announcement bar sits on top when one is shown. |
| Opening scene | On desktop, copy on the left and poster on the right. On phones, place heading and actions first, followed by a smaller poster. Open the course catalogue or jump to the introduction. Offer signed-in visitors a direct link to /my-courses. |
| Gallery | Show published photos from the admin gallery in display order. Keep portrait and landscape pictures fully visible. |
| Satsang with Maharaj Ji | The evening after the sunrise, and the only dark part of the page. Chosen talks walk around a lotus; one click plays any of them in a window of the site. Under it a row of Shorts and the link to /videos. Hidden without published videos ([D-48](14-open-questions-and-decisions.md#3-decisions-log)). |
| Choose a subject | Give Darshan, courses, books and health one short line each. Show Darshan only with a published topic. Reflow to three choices when absent. Keep programmes, spirituality, personality test and contact accessible in the menu. |
| Start learning | Show up to three distinct courses from the current homepage feed, prioritising new arrivals and filling from popular courses. Use the actual format, price and availability. If no courses are available, keep a catalogue link and hide the empty grid. |
| Meet SANYOD | Pair the existing click-to-play introduction with a short description of the teaching approach. Keep the introduction anchor. Use a dedicated destination for each verified free class. The current three links all lead to the catalogue, so keep a single catalogue link until individual destinations exist. |
| Learning details | Combine the two current benefits sections. Explain course access, language and learning format once. Mention certificates only on eligible courses. Keep the one-year access rule and omit certificate messaging for धैर्य. |
| Closing | Retain the visitor counter and shared footer. Replace the rotating nationalities with a clear invitation to explore books or programmes. Keep the second video available on demand under the introduction if it adds distinct content. |

## 3. Motion storyboard

| Time | Action |
| --- | --- |
| First frame | The heading, poster and buttons are visible and ready to use. No splash screen. |
| 0–1.6 seconds | A translucent gold disc rises a short distance behind the poster. |
| 0.4–2.8 seconds | A fine lotus outline opens around the disc. The illustration stays still. |
| After 2.8 seconds | The scene holds. No looping text, music, cursor tracking or automatic scrolling. |

Use a local SVG and CSS transforms and opacity. Keep the decoration hidden from screen readers. Show the final frame immediately with reduced motion or without scripting. Keep interaction feedback brief and provide the same visible focus state for keyboard users.

## 4. Delivery sequence

1. **Establish a baseline.** Preserve the pending admin and browser-test work. Record existing test failures separately. Keep the homepage work isolated from the shared layout conflict in PublicLayout.tsx.
2. **Build the opening scene.** Use [HomeContent.tsx](../frontend/src/pages/home/HomeContent.tsx), [home.page.css](../frontend/src/styles/pages/home.page.css) and the [Hindi](../frontend/src/i18n/hi/home.json) and [English](../frontend/src/i18n/en/home.json) dictionaries. Scope all styles to the homepage. Keep the site's Devanagari fonts and allow extra line height for vowel marks.
3. **Reorder content.** Reuse the existing course data, topic visibility check, authentication state, video facade and VisitorBand. The gallery uses its own GalleryPhoto collection, the public `GET /api/gallery` endpoint and authenticated management routes under `/api/admin/gallery`.
4. **Verify both languages.** Check 320, 390, 768, 1366 and 1440 pixel widths, keyboard navigation, 200% zoom and reduced motion. Test signed-in and guest views, unpublished Darshan, missing course images, empty courses and a visible announcement. Check the language switch preserves the destination.
5. **Review before release.** Compare first-load performance with the current page on the same mobile profile. Target an LCP of 2.5 seconds or less and CLS of 0.1 or less. Reserve artwork dimensions, defer video playback until requested and add no animation library. Run the production build and relevant browser tests against local test data, then check the integrated site before release.

## 5. Content to confirm

The Hindi and English headline in section 1 was approved on 1 January 2027.

Still to confirm: the illustration credit, the three free-class destinations and whether the second video adds a distinct lesson. Keep unapproved teachings and health drafts private. The [launch checklist](15-launch-checklist.md) tracks the separate owner and deployment tasks.

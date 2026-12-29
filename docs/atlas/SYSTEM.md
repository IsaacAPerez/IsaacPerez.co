# IsaacPerez.co — System Definition

_**This file is the living source of truth for the shape of isaacperez.co.** The interactive atlas is built from the same data._

_Question status: **1 open · 8 resolved**._

## One paragraph

IsaacPerez.co serves eleven hand-written static pages with no application build. The homepage opens automatically and silently at eye level in Isaac’s bedroom. Visitors can drag to look, tap the floor to walk, choose a view from the compass or tap objects for details. Glass controls keep the profile, room options and nearby actions within reach on narrow screens. Visitors can swing the bedroom door, slide the mirrored closet panel, sit at the desk, open the laptops or iPad, inspect shoes and collectibles, meet Mimi and Charlie, adjust the lighting, play music or make a three-photo postcard. The editorial page at /about/ supplies the profile and monitor content and works independently of WebGL. Eight utility pages retain their URLs. /photo redirects to FIRSTUNIT Studios. Public room assets live under /room/. Original photos and the editable scene stay outside deployment. An optional voice-only guide on both personal routes uses a same-origin Vercel function, public profile facts and the built-in marin voice. It requires explicit activation and durable budget admission. Vercel publishes pushes to main.

## Decisions locked

| Axis | Decision | ADR |
|---|---|---|
| Voice-only assistant | Approved November 11: bounded spoken turns on the room and about pages, with no text composer or transcript feed. A same-origin server function keeps credentials private, reads only public about content, and requires atomic budget admission. The November 12 release authorization selects the built-in marin AI voice. Custom voice enrollment stays disabled and separate; production still requires the durable store and explicit public activation configuration. | docs/voice-assistant-runtime.md |
| Brand Studio ownership | The product owns existing design source, brand/studio.adapter.json pointers and a generated read-only catalog. The pinned platform checkout owns extraction, validation and the shared browser/native renderer; CodeByIP reads that same fingerprinted catalog instead of authoring a second design system. The source library is local-only: .vercelignore excludes brand/ and the launcher; the public static site gains no developer route. | brand/README.md |
| Runtime | Vanilla HTML/CSS/JS, one IIFE per script. No framework, package.json, bundler, node_modules or application build. The repository tree is the site. | — |
| Homepage | The September launch made the room the homepage and included toy-height exploration. The current camera stays at eye level. The earlier Me → Experience → My company page remains at /about/ as a readable alternative and the source of profile content, with its original portrait and contact footer. | User direction · 2026-09-22 |
| Room overlays | In September the room title replaced the IP badge and linked to /about/. Compact screens used an Explore menu with separate camera, movement and hop controls. The current interface uses a portrait button for the profile, Room options for activities and a compass for navigation. The loading screen and How to explore link to /about/. | User direction · 2026-09-23 |
| FIRSTUNIT | Company branding remains in /about/'s My company section and the corresponding room story; the company destination is https://firstunit.io. Personal identity, employer experience and contact remain independent of the company brand. | User direction · 2026-09-11 and 2026-09-22 |
| Asset ownership | The root loads curated public room styles and scripts from /room/. css/personal.css and js/personal.js move with the former editorial page to /about/; /room/portfolio.js fetches that page on demand. docs/room-preview/ remains the excluded source and local reference prototype. | User direction · 2026-09-22 |
| Hosting | Vercel git integration publishes main with no build step. vercel.json retains the response headers and permanent /photo redirects; production publication requires the approved preview. | — |
| Theme and motion | Keep the editorial /about/ pre-paint theme script and localStorage theme preference. The room starts silently. Music requires Play. Reduced motion skips animated travel and reduces interface motion. Reduced transparency uses solid controls. | — |
| Asset paths | The root room and nested /about/ use exact absolute paths for their shared /room/ and /css/ resources. Existing nested pages and 404.html keep absolute paths; all references must match filename case exactly. | — |
| Existing URLs | In September /about/ became the eighth sitemap entry. Souvenir and Buckets support bring the total to ten, and the Rookie privacy page makes eleven. Pricing and ShootSort retain their URLs. /photo and /photo/ still return HTTP 308 to FIRSTUNIT Studios. Utility-page section links target /about/# anchors and home links return to the room at /. | User direction · 2026-09-22 |
| Commits | Fleet hooks enforce Conventional Commits. Do not bypass them or push an unapproved landing-page change to main. | — |

## Cost model

## Reading order (the atlas chapters)

1. **An eye-level room and a readable profile** — The room opens at /. The personal page remains at /about/. _(adds L, A, V)_
2. **Public media and styles** — Visitors see curated 3D models and a short film. Reference photos stay private. _(adds C, I, E)_
3. **The room comes to life** — Navigate, inspect, play with cats, relight the scene and take photos. _(adds M, T, S)_
4. **Retained photo URLs** — The old photo route redirects; pricing stays available without homepage promotion. _(adds P, R, O)_
5. **The retained download page** — ShootSort remains reachable at its existing URL. _(adds D)_
6. **The pages that remain permanent** — Six app-facing documents keep their permanent URLs. _(adds Q, H)_
7. **The whole system** — The room, readable alternative, retained utilities and static deployment together.

## Structures

### What a visitor lands on

#### L · Room homepage

**In one line.** A quiet, eye-level visit to Isaac’s room with a direct reading route at /about/.

**What it does.** The bedroom and connecting bathroom use a 70-inch desk and queen mattress as scale references. Drag to look around, tap the floor to walk or use the compass to visit Entrance, Desk, Bedside, Printer, Sneakers, Closet or Bathroom. Tap a shoe, collectible or pegboard tool to pick it up and drag to rotate it. The monitor opens the profile. Tap the bed to sit, or pull out the chair and tap again. Use the desk control to raise or lower the workstation. Choose Closet for two glass controls, or tap the bedroom door or mirrored panel directly. Close the door for a clear view of the project trays. Slide the mirror to the right to see the clothes and drawers on the left. Isaac’s portrait opens Me, Experience and My company. Room options contains Music & lights, Mimi & Charlie, Postcard, Room gallery, the film, the optional AI voice guide, help and Hide controls.

**How it's built.** `index.html` serves the doorway cover and loading progress. `/room/interface.js` reveals the canvas automatically on `room:ready` and shows Reload on failure. Read about Isaac links to `/about/` during loading, on error and in How to explore. `/room/viewer.js` renders the scene and passes input to `/room/walk.js`. The same glass controls serve compact and wide screens. `/room/portfolio.js` reads the editorial page for the profile and desk monitor.

**Steps in execution.**

1. **Load** — Show the doorway, progress and a link to /about/.
2. **Arrive** — Reveal the room at eye level without a start button or sound.
3. **Move** — Drag to look, tap the floor to walk or choose a view from the compass.
4. **Inspect** — Tap an object or use a nearby action. The portrait opens the profile.
5. **Choose** — Open Room options for activities, help or an unobstructed view. Tap to bring hidden controls back.
6. **Read or save** — Open /about/ or save a postcard made from three live views.

**Questions.**

- ~~**Q-L1** Which page is the homepage?~~ ✓ The user chose the room at /, while the earlier editorial page remains at /about/ (2026-09-22).

#### A · About page

**In one line.** The earlier personal homepage survives intact as the readable content source.

**What it does.** Me → Experience → My company, followed by Isaac's personal contact footer. The original portrait, Tinder and Nextdoor experience, Berkeley education and FIRSTUNIT company section remain. Visitors can read it directly without loading or navigating the 3D room.

**How it's built.** `about/index.html` has an exact /about/ canonical, uses `/css/personal.css` and `/js/personal.js`, and keeps the pre-paint theme IIFE. Its `#about`, `#experience`, legacy `#work`, `#firstunit` and `#contact` anchors receive utility-page links. `/room/portfolio.js` fetches this public page on demand and extracts the existing copy, portrait and links for room stories and the monitor.

**Steps in execution.**

1. **Read** — Serve the original editorial content at /about/.
2. **Reuse** — Room stories and monitor draw from its content.
3. **Return** — The personal-name link leads back to the room at /.

#### P · /photo/ redirect

**In one line.** A preserved permanent redirect from the former photo page to FIRSTUNIT Studios.

**What it does.** Requests to /photo or /photo/ reach the existing FIRSTUNIT Studios record. There is no photo/index.html. The retained pricing page has its own separate route; the room's optional postcard activity does not change this redirect.

**How it's built.** Two `vercel.json` redirect rules use `permanent: true` and point to `https://firstunit.io/fu-0001`. Vercel currently returns **HTTP 308** for both. The redirected path is excluded from the sitemap. The external retired domain `capturedbyip.com` returns HTTP 301 directly to the same destination (verified 2026-09-11); its configuration is outside this repository.

**Steps in execution.**

1. **Request** — GET /photo or /photo/ reaches Vercel.
2. **Redirect** — Return HTTP 308 with Location: https://firstunit.io/fu-0001.
3. **Land** — The destination renders FIRSTUNIT Studios.

**Questions.**

- ~~**Q-P1** Does capturedbyip.com still take two hops through /photo/?~~ ✓ No. Live verification found capturedbyip.com returning HTTP 301 directly to https://firstunit.io/fu-0001. This repository separately retains its /photo redirects for older inbound links (2026-09-11).

#### R · Pricing page

**In one line.** A retained pricing utility page, available by its existing URL.

**What it does.** Four existing packages and their add-ons, booking explanation, and quote CTAs remain intact. The new room homepage does not change the offers.

**How it's built.** `photo/pricing/index.html` continues to load `/css/site.css`, `/css/photo.css` and `/js/site.js`. Its four visible prices and `OfferCatalog` JSON-LD must remain in step. Existing FIRSTUNIT practice copy and wordmark remain on this retained utility page. Every quote CTA mails `hello@firstunit.io` with the package in the subject. Me, Experience, company and contact links target the corresponding `/about/#` anchors; Home returns to the room at /.

**Steps in execution.**

1. **Serve** — A direct or indexed visit receives /photo/pricing/index.html.
2. **Read** — The four packages and existing add-ons render with the shared utility styles.
3. **Quote** — Each CTA opens a mail to hello@firstunit.io with its own package in the subject.

**Questions.**

- ~~**Q-R1** Should removing homepage pricing promotion delete or rebrand the pricing page?~~ ✓ No. The user approved retaining every sitemap route and keeping this utility page functional but unpromoted. A later relocation or offer change is separate work (2026-09-11).

#### D · ShootSort page

**In one line.** A retained public ShootSort download page at its existing URL.

**What it does.** Existing visitors can still read the card-ingest promise, folder structure and system requirements, then download the macOS app.

**How it's built.** `shootsort/index.html` retains `/css/site.css`, its page-scoped style block and `/js/site.js`. Download buttons target the public `github.com/IsaacAPerez/ShootSort-releases/releases/latest/download/ShootSort.zip` endpoint. The source repository remains outside this site. The dedicated product contact CTA mails `shootsort@firstunit.io`. Shared personal section links still navigate to `/about/#` anchors; Home returns to the room at /.

**Steps in execution.**

1. **Serve** — A direct visit receives /shootsort/index.html.
2. **Read** — Existing instructions and requirements render with the utility styles.
3. **Download** — The latest-release URL follows to the public macOS download.
4. **Return** — Homepage and contact links retain useful destinations.

**Questions.**

- **Q-D1** The page claims Apple silicon + macOS 14 and a notarized build, taken from `dist/appcast.xml` and the README. Nothing re-checks that when ShootSort ships a release — should the requirements line be generated, or is a page that only changes when the app's floor changes fine as prose?

#### Q · App-facing legal pages

**In one line.** The privacy, terms and support pages for Quarters, Souvenir and Buckets.

**What it does.** Seven plain documents: six app-facing, plus `/rookie/privacy/`, which says what Isaac's private home voice assistant does with the Gmail and Calendar data its Google sign-in can read. Support email is `quarters@firstunit.io`, `souvenir@firstunit.io` or `buckets@firstunit.io` according to the product. Souvenir and Buckets have dedicated support pages. For Quarters: a privacy page (last updated May 4 2026) naming exactly what the app collects (Sign in with Apple identifier, chore-proof photos, chat messages, push tokens) and where it lives (Supabase Postgres and storage in AWS us-west-1), a terms page covering households, owners, bills and termination, and a support page. For Souvenir: a privacy page that accounts, field by field, for the one photograph per place that leaves the device when a book is pressed.

**How it's built.** `roommate/{privacy,terms,support}/index.html`, `souvenir/{privacy,support}/index.html` and `buckets/support/index.html` and `rookie/privacy/index.html`. They are the only pages on `/css/legal.css` — the tokens, reset and base type of the fleet design system, without the 76% of it (buttons, cards, navs, heroes, device frames, utilities) these pages never render — a different token set (`--color-accent: #0071e3`, `--space-*`) from the rest of the site — plus the `.legal-*` layout itself, which moved into that file once it turned out all four pages carried the same 106 lines inline. Only Souvenir keeps a page-local `<style>` block, for the table, `<pre>`, `hr`, `code` and `h3` rules it alone needs. Absolute asset paths, canonical links to their exact URLs, no JS beyond the theme pre-paint IIFE. **The path is permanent**: the app renamed RoommateApp → Crib → Quarters and `/roommate/` stayed. Two of the six are renderings, not originals: `/souvenir/privacy/` comes from `~/Coding/Souvenir/docs/privacy.md`, and `/roommate/support/` deliberately summarises and links to `thequarters.app/support` (the URL App Store Connect actually declares) rather than forking that FAQ.

**Steps in execution.**

1. **Serve** — Vercel returns the directory index for /roommate/privacy/, /roommate/terms/, /roommate/support/ /souvenir/privacy/, /souvenir/support/, /buckets/support/ or /rookie/privacy/.
2. **Style** — legal.css provides the tokens and the shared .legal-* layout; only Souvenir adds a page-local block.
3. **Read** — Static prose — collection, use, storage, choices, children, changes, contact.
4. **Exit** — One footer link back to isaacperez.co.

**Questions.**

- ~~**Q-Q1** Should these move to `/quarters/` now that the app has its final name?~~ ✓ No. App Store metadata and external systems point at the existing URLs; AGENTS.md marks the path permanent and allows only copy renames — and a rename must match `\bCrib\b` case-sensitively, a precaution the rename commit 85c58c1 records because a case-insensitive replace would mangle the word "describes" in the privacy policy (2026-08-24).

### What runs in the browser

#### VA · Voice-only assistant

**In one line.** A bounded voice conversation grounded in the public about page.

**What it does.** Visitors choose Speak, finish their recording, and hear an AI-generated reply. Mute, stop and recovery controls are explicit. The personal identity remains separate from FIRSTUNIT. No text composer, private document access, or action tools.

**How it's built.** The vanilla browser records mono PCM16 audio, at most twenty seconds. /api/voice validates it and admits spend atomically before calling the audio model. Context is authenticated and site-scoped. Unknown cost stays held; recovery never repeats inference. Public operation fails closed until durable budget storage and explicit activation are configured.

**Steps in execution.**

1. **Speak** — Capture a bounded utterance after microphone permission.
2. **Admit** — Validate input and reserve allowance before inference.
3. **Answer** — Use only public /about/ facts and return spoken audio.
4. **Recover** — Retrieve a saved result without another paid request.

**Questions.**

- ~~**Q-VA1** What voice is this release configured to use?~~ ✓ Isaac approved the built-in marin voice, labeled OpenAI voice, for the initial public release. Custom voice enrollment remains disabled; hosted availability still depends on configured public activation and durable budget admission (2026-11-12).

#### M · Room runtime

**In one line.** Small, same-origin browser scripts make the static room explorable.

**What it does.** The WebGL viewer loads the room, furnishings, bedding, bathroom fixtures and cats behind the doorway cover. A single eye-level camera supports free walking and seven named views. Separate scripts handle cat movement, the adjustable desk, the hinged door, the sliding mirror, portfolio content, object details, local music and postcards. Menus and detail dialogs suspend navigation. Postcard framing keeps movement available.

**How it's built.** The root loads `/room/viewer.js` with `renderer-math.js`, `room-config.js` and feature IIFEs under `/room/`. The desk kit in `workbench.glb` moves with the monitor. `scene-motion.js` shares the WebGL buffers when splitting parts of the original Blender models. `furniture.js` animates the swivel chair, laptop rack, keyboard and five project drawers. `inspection.js` opens the cases and lifts a selected shoe, figure or tool. `lens.js` softens the background during inspection using the existing depth buffer. `bath-motion.js` moves the faucet, water, cabinet and gathered shower curtain. The contents behind the doors and curtain are interpretations. Blender and the viewer share `plan.js` for the entrance and closet. Two bags lie side by side on the right shelf below the header. The left cabinet, hangers and clothes fit between the sliding panel and the back wall. The room uses four original light atlases, two Cycles atlases for the studio and doorway, HDR vertex light and a panoramic reflection from Blender. `interior.js` adds material relief and `lens.js` applies depth-based contact shadows and highlight diffusion after mirror capture. `cloth.glb` replaces the duvet, pillows and throw. The bedroom planks continue across the passage and bathroom at the same elevation. `bath.js` extends the lighting past the bedroom atlas, shades woven fabrics and reflects the vanity lights on porcelain and chrome. `bath.glb` carries the replacement fixtures, towels, curtain and shelf details. `tools/build-bath.py` bakes local occlusion in Blender. Floor taps can follow a short bend around the desk on the way to the bathroom. Baked diffuse lighting remains stable during movement. PBR materials, cat contact, mirrors and the monitor stay live. RGBM decoding preserves straight RGB because alpha stores light magnitude. The viewer culls out-of-view meshes, limits its frame work to 60 Hz on desktop or 30 Hz on compact and touch screens, and redraws mirrors only when needed. `walk.js` routes the camera at 1.55 m while walking and uses clear approach points for sitting on the bed or chair. The portrait Closet preset in `room-config.js` steps back to frame both the door and the mirror. `doors.js` loads before the viewer and tests taps against the moving door and glass. It animates the 68° swing and the mirror slide independently. `walk.canSwing` checks the whole arc, including the coats, before the door moves. With the door shut, Entrance uses a nearby aisle to keep the camera clear. Reduced motion finishes travel and door movement immediately. `viewer.js` dispatches a cancelable `room:tap` with the camera ray. Object hits take priority over walking. `interface.js` manages Room options and the compass. Object cues stay hidden behind panels. The inspector caches its scene targets and the cats use bounded route data. `portfolio.js` fetches `/about/` on first story use. `/about/` loads `/js/personal.js` for its native reveals. Pricing and ShootSort retain `/js/site.js`. No framework or third-party script is required.

**Steps in execution.**

1. **Load geometry** — Load four room GLBs, six diffuse atlases, a material map, a reflection map and the cat GLBs.
2. **Navigate** — Drag to look, tap the floor or choose a view. WASD and arrows move or turn. Page Up and Page Down tilt the view.
3. **Move the doors** — Choose Closet and use the controls, or tap the door or mirror directly. Tap again to reverse the motion.
4. **Inspect** — Tap an object or press E to inspect a nearby item.
5. **Open a panel** — Pause movement for menus and dialogs. Allow framing while taking photos.
6. **Read content** — Fetch /about/ for the monitor and profile.
7. **Capture** — Use the live scene for postcard photos.

#### T · Mood controls

**In one line.** Visitor-controlled lighting and local music make the room feel lived in.

**What it does.** Music & lights opens in Auto and also offers Day, Warm and Night. The calendar and Auto lighting follow the visitor’s clock. Adjust lights reveals sliders for daylight, bedroom lamps, bathroom lighting and lamp warmth. The room starts silently. Play starts local lo-fi or house music. Visitors can adjust volume, switch styles or pause. The editorial /about/ page retains its saved light or dark theme.

**How it's built.** `/room/interface.js` opens Music & lights from Room options and calls the music player on Play. `/room/room-audio.js` synthesizes both styles locally with Web Audio and suspends playback while the tab is hidden. `/room/toy-feedback.js` unlocks local footstep, floor-tap and keychain sounds on the first room click or keypress. The Footsteps & objects toggle mutes them separately from music. `/room/viewer.js` emits `room:footstep` only when walking changes position and `room:land` after accepted floor taps; reduced motion suppresses the CSS bounce. The viewer also updates scene lights and mirror captures. `atmosphere.js` controls daylight through the slats, individual lamps, fan oscillation and local wind sound after a visitor opens the sliding window. It does not request location. The pre-paint theme script and `localStorage["theme"]` continue on /about/ and utility pages.

**Steps in execution.**

1. **Arrive** — Keep music off during loading and entry.
2. **Play** — Choose Music & lights in Room options and press Play.
3. **Adjust** — Switch between Lofi and House, change volume or pause.
4. **Relight** — Apply a preset or expand Adjust lights.

#### S · Browser storage

**In one line.** Postcard photos stay in page memory. The editorial theme preference persists locally.

**What it does.** The Postcard feature keeps captures in the current page, then builds a downloadable postcard image in the browser. It does not upload a visitor's photos. The editorial and utility pages continue to remember the light/dark theme locally.

**How it's built.** `/room/photo-safari.js` captures the WebGL canvas, keeps three photos in memory and creates a JPEG blob for download. No account or upload is required. `localStorage["theme"]` remains active for /about/ and utility pages.

**Steps in execution.**

1. **Frame** — Check each subject's position and visibility in the current room.
2. **Capture** — Keep three live-rendered shots in page memory.
3. **Compose** — Generate a downloadable postcard locally.
4. **Theme** — Leave the existing saved editorial preference intact.

### What ships with the page

#### C · Stylesheets

**In one line.** The room and editorial page each own their interface styling.

**What it does.** The full-screen canvas sits behind a portrait button, Room options and a bottom compass. Nearby actions appear above the compass. The view picker and scrollable sheets open on demand. Hide controls clears the view until the next tap. The editorial, utility and legal pages retain their own styles.

**How it's built.** `/room/styles.css` and feature styles use CSS backdrop filters, translucent fills and highlights for the glass effect. Safe-area insets keep controls inside compact screens. More opaque surfaces cover browsers without blur support. Increased contrast and reduced transparency use solid surfaces. Reduced motion minimizes transitions. `/css/personal.css` preserves the editorial portrait and reduced-motion handling. Utility pages use `/css/site.css`, pricing adds `/css/photo.css` and legal pages use `/css/legal.css`. ShootSort and 404 retain scoped blocks.

**Steps in execution.**

1. **Room** — Load /room/ styles for the canvas, glass controls and scrollable sheets.
2. **About** — Use /css/personal.css for the readable editorial page.
3. **Utilities** — Keep existing site, photo and legal styles separate.

#### I · Room media and images

**In one line.** Curated public 3D assets and a short film ship separately from private references.

**What it does.** The base room, walnut furnishings, woven bedding and separate cat models supply live geometry. Six diffuse atlases, HDR vertex lighting and a room reflection capture carry Blender lighting into the browser. The film shows the original room. Room gallery shows five concept renders. The original portrait appears in the room profile button and on /about/. Original multi-angle room and close-up reference photos are not published as a gallery.

**How it's built.** Public assets are committed under `/room/` and fetched same-origin. Private photos, editable Blender scenes and intermediate files stay outside the deployed tree. Exact filename case still matters on Vercel; the unlinked old `Resume.pdf` remains withheld.

**Steps in execution.**

1. **Load** — Fetch the doorway cover, base room, furnishings and two cats from /room/.
2. **Watch** — Play the optional self-hosted film on request.
3. **Protect** — Keep source photos and provenance out of the public bundle.
4. **Verify case** — Check changed asset references against exact filenames.

#### E · External services and links

**In one line.** The room loads its media from this origin. Personal and company links use ordinary navigation.

**What it does.** The WebGL assets, captured walkthrough and original music use no third-party runtime service. /room/portfolio.js fetches /about/ from the same origin. Inter is self-hosted for utility pages. Company and personal contact links remain ordinary navigation.

**How it's built.** The CSP grants `font-src 'self'` and `connect-src 'self'`, allowing the room's same-origin fetches while refusing third-party scripts. Its inline-script hashes continue to cover the /about/ pre-paint and Person graph plus existing utility-page blocks; `tools/check-site.sh` detects drift. Visiting FIRSTUNIT navigates to another site; it is not an embedded dependency. There is no streamed music or external video player.

**Steps in execution.**

1. **Load** — Serve GLBs, film, scripts and styles from this origin.
2. **Reuse content** — Fetch /about/ for the room's portfolio panels.
3. **Navigate out** — Follow company or contact links only when the visitor chooses.
4. **Keep scope** — Do not add analytics, tag managers or external players.

### How it gets live

#### H · Fleet commit hooks

**In one line.** Local hooks check commit subjects. GitHub Actions checks the site and runs the Node tests.

**What it does.** This repo borrows the fleet's shared git hooks. A commit whose subject is not a Conventional Commit is rejected outright; a commit that passes gets logged into the CodeByIP dashboard feed.

**How it's built.** `core.hooksPath` points at `/Users/isaacperez/Coding/platform/scripts/hooks`. `commit-msg` enforces Conventional Commits. `post-commit` logs into the CodeByIP activity feed on a best-effort basis. `.github/workflows/web.yml` runs `bash tools/check-site.sh` and `node --test tools/*.test.cjs` on pull requests, pushes to main and manual dispatch. Preview and explicit production approval remain separate from these hooks.

**Steps in execution.**

1. **Write the message** — Use type(scope): subject, such as feat(site): launch the room homepage.
2. **Run hooks** — Commit normally; do not use --no-verify without explicit permission.
3. **Review preview** — Verify the room, /about/ and retained utility routes before production publication.
4. **Publish when approved** — A push to main triggers Vercel.

**Questions.**

- ~~**Q-H1** Does this repository need a new CI or build pipeline for the personal homepage?~~ ✓ The September 11 decision kept the site static with Vercel git deployment. The current Web workflow verifies the site and tests without an application build.

#### V · Vercel

**In one line.** The host watches main and serves the files not withheld by .vercelignore.

**What it does.** There is no build. Vercel clones the repo, serves the files as they are, gives each directory an extensionless URL, and terminates TLS on the apex domain. Pushing to main is publishing.

**How it's built.** Vercel project `isaacperez`, root `.`, serves GitHub `IsaacAPerez/IsaacPerez.co`; project and team ids stay in the dashboard. `vercel.json` has response headers and two permanent photo redirects, with no build command or rewrites. `.vercelignore` withholds repo-only files including `docs/`, `Resume.pdf` and `tools/`; `docs/room-preview/` and the original references are git-ignored (`.gitignore`) and never tracked; curated `/room/` runtime files are public. The custom `404.html` handles unknown URLs. Git push to main publishes production after preview approval.

**Steps in execution.**

1. **Preview** — Review the room at /, editorial fallback at /about/ and utilities locally.
2. **Push approved main** — Vercel receives the git update.
3. **Serve files** — The repository tree supplies the static output.
4. **Route** — Root serves the room, /about/ serves editorial, and /photo returns HTTP 308.
5. **Verify** — Check changed content, utility pages and redirects after publication.

**Questions.**

- ~~**Q-V1** Does /photo/ still correspond to an HTML file?~~ ✓ No. The file is removed and vercel.json returns HTTP 308 to https://firstunit.io/fu-0001. The existing rule is preserved by the personal-site redesign (2026-09-11).

#### O · Discovery surface

**In one line.** The room and preserved editorial page have distinct canonical public URLs.

**What it does.** The sitemap, robots file, per-page canonicals, share metadata and pricing OfferCatalog remain. All existing routes remain, with Souvenir and Buckets support and the Rookie privacy page bringing the sitemap to eleven pages.

**How it's built.** `sitemap.xml` lists the room at `/`, editorial page at `/about/`, pricing, ShootSort, Souvenir privacy and support, Buckets support and the three Quarters pages. `/photo/` is excluded because it redirects. `404.html` is excluded and marked noindex. The room and editorial page each use their exact canonical; existing utility URLs remain unchanged.

**Steps in execution.**

1. **Add** — List all eleven public URLs, including Souvenir and Buckets support and the Rookie privacy page.
2. **Canonicalize** — Point / and /about/ to their own exact production URLs.
3. **Share** — Keep page-specific Open Graph and Twitter metadata.
4. **Audit** — Compare sitemap paths, real pages and intentional redirects.

**Questions.**

- ~~**Q-O1** Does moving the editorial page to /about/ remove pricing, ShootSort or legal URLs from the sitemap?~~ ✓ No. On September 22, /about/ joined the seven existing URLs. Souvenir and Buckets support later brought the total to ten, and the Rookie privacy page made eleven.

## Flows (representative packets)

Payload shapes are what the design implies, not measured traffic.

### A bounded spoken question

| # | From → To | Packet | Representative payload |
|---|---|---|---|
| 1 | A → VA | spoken question | `{"input":"PCM16 WAV","maxSeconds":20}` |
| 2 | VA → A | approved public knowledge | `{"privateSources":false}` |
| 3 | VA → V | same-origin API | `{"route":"/api/voice","budget":"durable admission required"}` |

### A first room visit

| # | From → To | Packet | Representative payload |
|---|---|---|---|
| 1 | L → V | GET / | `{"path":"/","accept":"text/html"}` |
| 2 | V → L | 200 room homepage | `{"entry":"automatic","camera":"eye-level","build":"none"}` |
| 3 | L → C | room styles | `{"sheet":"/room/styles.css"}` |
| 4 | L → I | room and cat GLBs | `{"base":"/room/"}` |
| 5 | L → M | room scripts | `{"src":["/room/interface.js","/room/walk.js","/room/doors.js","/room/bath.js","/room/viewer.js"],"defer":true}` |
| 6 | M → T | music and lighting | `{"autoplay":false,"music":["lofi","house"],"lights":["day","warm","night"]}` |
| 7 | M → A | portfolio content | `{"fetch":"/about/"}` |

### A retained utility-page visit

| # | From → To | Packet | Representative payload |
|---|---|---|---|
| 1 | R → V | GET /photo/pricing/ | `{"path":"/photo/pricing/"}` |
| 2 | V → R | 200 pricing page | `{"preserved":true}` |
| 3 | R → C | utility styles | `{"links":["/css/site.css","/css/photo.css"]}` |
| 4 | R → M | utility script | `{"src":"/js/site.js"}` |
| 5 | R → A | editorial sections | `{"nav":["/about/#about","/about/#experience","/about/#firstunit"],"contact":"/about/#contact"}` |
| 6 | R → L | room home | `{"href":"/"}` |

### Publishing an approved change

| # | From → To | Packet | Representative payload |
|---|---|---|---|
| 1 | H → V | git push origin main | `{"subject":"feat(site): launch the room homepage","previewApproved":true}` |
| 2 | V → L | serve room | `{"path":"/"}` |
| 3 | V → A | serve editorial | `{"path":"/about/"}` |
| 4 | V → P | preserve photo redirect | `{"status":308,"destination":"https://firstunit.io/fu-0001"}` |
| 5 | V → R | preserve pricing | `{"path":"/photo/pricing/"}` |
| 6 | V → D | preserve download page | `{"path":"/shootsort/"}` |
| 7 | V → Q | preserve legal pages | `{"count":6}` |
| 8 | V → O | update discovery | `{"sitemapPages":10}` |

## Questions — index

Reference by ID. ✓ resolved (with date) · otherwise open.

- ~~**Q-L1**~~ (L) ✓ The user chose the room at /, while the earlier editorial page remains at /about/ (2026-09-22).
- ~~**Q-P1**~~ (P) ✓ No. Live verification found capturedbyip.com returning HTTP 301 directly to https://firstunit.io/fu-0001. This repository separately retains its /photo redirects for older inbound links (2026-09-11).
- ~~**Q-R1**~~ (R) ✓ No. The user approved retaining every sitemap route and keeping this utility page functional but unpromoted. A later relocation or offer change is separate work (2026-09-11).
- **Q-D1** (D) The page claims Apple silicon + macOS 14 and a notarized build, taken from `dist/appcast.xml` and the README. Nothing re-checks that when ShootSort ships a release — should the requirements line be generated, or is a page that only changes when the app's floor changes fine as prose?
- ~~**Q-Q1**~~ (Q) ✓ No. App Store metadata and external systems point at the existing URLs; AGENTS.md marks the path permanent and allows only copy renames — and a rename must match `\bCrib\b` case-sensitively, a precaution the rename commit 85c58c1 records because a case-insensitive replace would mangle the word "describes" in the privacy policy (2026-08-24).
- ~~**Q-VA1**~~ (VA) ✓ Isaac approved the built-in marin voice, labeled OpenAI voice, for the initial public release. Custom voice enrollment remains disabled; hosted availability still depends on configured public activation and durable budget admission (2026-11-12).
- ~~**Q-H1**~~ (H) ✓ The September 11 decision kept the site static with Vercel git deployment. The current Web workflow verifies the site and tests without an application build.
- ~~**Q-V1**~~ (V) ✓ No. The file is removed and vercel.json returns HTTP 308 to https://firstunit.io/fu-0001. The existing rule is preserved by the personal-site redesign (2026-09-11).
- ~~**Q-O1**~~ (O) ✓ No. On September 22, /about/ joined the seven existing URLs. Souvenir and Buckets support later brought the total to ten, and the Rookie privacy page made eleven.

## What the platform gives vs what we own

**Platform gives:** Vercel provides git integration on <code>main</code>, TLS, CDN delivery, directory-style URLs and a custom 404. <code>vercel.json</code> carries response headers and permanent redirects for <code>/photo</code> and <code>/photo/</code>. <code>.vercelignore</code> keeps <code>docs/</code> out of deployment. GitHub Actions runs the site guard and Node tests on pull requests and pushes to main. Fleet hooks enforce Conventional Commits and log activity. Machine-level monitoring is managed outside this repository.

**We own:** The interactive room homepage, preserved /about/ editorial page, retained pricing and download pages, seven legal-style pages, custom 404, self-hosted room assets and scripts, page-specific styles, redirect configuration and discovery metadata.

## Planned filesystem

```
IsaacPerez.co/
  index.html            eye-level room homepage with links to /about/
  room/                 public room scripts, styles, GLBs and short film
    room-config.js      room bounds, obstacles and camera presets
    walk.js             eye-level travel and door swing clearance
    doors.js            bedroom door and sliding mirror motion and hit tests
    bath.js             continuous wood floor and bathroom finishes
    viewer.js           WebGL rendering, input and object taps
    interface.js        loading, glass controls and panels
  about/index.html      prior Me → Experience → My company page
  css/
    personal.css        /about/ editorial layout and reveals
    site.css            shared utility-page styling and base tokens
    photo.css           /photo/pricing/ only
    legal.css           seven legal-style pages
  js/
    personal.js         /about/ theme and one-time scroll reveals
    site.js             retained utility-page motion and theme behavior
  photo/
    (no index.html; /photo and /photo/ return 308 via vercel.json)
    pricing/index.html  retained pricing and OfferCatalog
  shootsort/index.html  retained macOS download page
  roommate/             Quarters privacy, terms and support pages
  souvenir/privacy/     rendered from Souvenir/docs/privacy.md
  souvenir/support/     Souvenir email support
  buckets/support/      Buckets email support
  rookie/privacy/       Rookie (private home assistant) Google data policy
  404.html              custom not-found page
  isaac.JPG  isaac.avif  portrait for the room profile button and /about/
  fonts/                self-hosted Inter; JetBrains Mono is repo-only
  Resume.pdf            old résumé, retained, unlinked and not deployed
  sitemap.xml  robots.txt  vercel.json
  tools/check-site.sh   repo-only static-site guard
  .vercelignore         repo-only files withheld from deployment
  docs/room-preview/    source/prototype and provenance; excluded from Vercel
  docs/atlas/           data.mjs → atlas.html + SYSTEM.md; repo-only
```

## How this file is maintained

Generated from `docs/atlas/data.mjs` by `node docs/atlas/build.mjs`, which also builds the interactive atlas (`atlas.html`). Edit the data file, rebuild, republish — never edit this file by hand.

# Moto Configurator

An online motorcycle configurator for **Client**, built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Zustand and Zod. The main view shows a rendered image of the chosen specification from every side (pre-rendered from the motorcycle's 3D model); a live 3D view of the same model can be turned by hand.

> **Sample model.** The motorcycle currently shown is a stand-in, "Sports Bike" by Futurealiti (Sketchfab, CC BY 4.0, credit shown in the 3D view). It will be replaced by Client's own motorcycle; see [Replacing the sample motorcycle](#replacing-the-sample-motorcycle).

> **Before going live.** Saving and loading work in the visitor's browser only, and inquiries are validated and packaged but **not delivered** until an e-mail address is set up to receive them (see [Receiving inquiries by e-mail](#receiving-inquiries-by-e-mail)); until then the form says "not sent". See [Going live checklist](#going-live-checklist).

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [Adding the configurator to your website](#adding-the-configurator-to-your-website)
- [Receiving inquiries by e-mail](#receiving-inquiries-by-e-mail)
- [Going live checklist](#going-live-checklist)
- [Project structure](#project-structure)
- [The vehicle definition](#the-vehicle-definition)
- [Images, 3D model and rendering](#images-3d-model-and-rendering)
- [Replacing the sample motorcycle](#replacing-the-sample-motorcycle)
- [Testing](#testing)
- [Known limitations and next steps](#known-limitations-and-next-steps)

## Features

- "Night showroom" design: the motorcycle full-screen on a lit turntable, a transparent header, the options in a floating glass panel (tabs Paint / Exhaust / Seat) and a "Your build" card. Fonts Sora and JetBrains Mono, one electric-blue accent (`--brand` in `src/app/globals.css`).
- Four views of the motorcycle (left, front, right, rear) chosen with a rotation slider under the turntable, by swiping on phones or with the arrow keys, and a fullscreen mode.
- Choosing an option turns the stage to the side where it is seen best (exhaust → right, seat → left).
- **Photos / 3D** switch: the live 3D view (three.js, loaded on demand) shows the same model with the chosen options; drag to turn, camera presets, "Center camera".
- Configuration generated entirely from the vehicle data (one tab per category): paint (five colours: solid, metallic and matt), exhaust colour and material, seat material and colour. Compatibility rules (`requires` / `excludes`) are supported and resolved automatically.
- Prices are not shown (`showPrices: false`): summary and inquiry read "price on request". The pricing engine is complete and can be switched on per vehicle.
- Summary dialog with an image of the final specification and "Edit" links per category.
- Save / load (browser `localStorage`), reset, share links (`?c=` parameter, validated with Zod) with a link-preview image of the configured motorcycle (`/configurator/<id>/share-image?c=…`), and an inquiry form that is e-mailed to Client.
- Optional site-wide password (`SITE_PASSWORD`).
- SEO: metadata, canonical URLs, Open Graph / Twitter images, JSON-LD, `sitemap.xml`, `robots.txt`, favicons. Set `NEXT_PUBLIC_SITE_URL` in production.
- Responsive: on desktop and landscape tablets one screen with the floating options panel; on phones and portrait tablets the motorcycle on top (shown larger on phones) and the options as a sheet underneath, with Summary / Request a quote at its end.

## Getting started

Requirements: Node.js 20+ and npm. Python 3.10+ only for the end-to-end tests and the render script in `scripts/`.

```bash
npm install
npm run dev
# open http://localhost:3000/configurator/sports-bike
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` / `npm run lint` / `npm run test` | TypeScript, ESLint, Vitest |
| `npm run check` | All three above |
| `npm run test:e2e` | Playwright + pytest end-to-end tests (server must be running) |
| `npm run model:compress -- sports-bike` | Rebuild the compressed 3D model from `vehicle-source.glb` |

Environment variables (all optional, see `.env.example`):

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Public address, e.g. `https://configurator.client.com`; used for canonical links, share links and preview images |
| `INQUIRY_EMAIL_TO` | E-mail address(es) that receive the inquiries, comma-separated. Needs the `SMTP_*` settings below; see [Receiving inquiries by e-mail](#receiving-inquiries-by-e-mail) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | The outgoing mail server the inquiry e-mails are sent through (port defaults to 465) |
| `INQUIRY_EMAIL_FROM`, `SMTP_SECURE` | Optional: sender address (defaults to `SMTP_USER`); `true` / `false` to force TLS (default: on for port 465, STARTTLS otherwise) |
| `INQUIRY_WEBHOOK_URL` | Optional: URL that also receives every inquiry as JSON (POST), e.g. a CRM. With neither e-mail nor webhook set, the inquiry route answers 501 and the form shows "not sent" |
| `SITE_PASSWORD`, `SITE_USERNAME` | Protect the whole site with a username/password prompt (username defaults to `apex`); remove for a public launch |
| `NEXT_PUBLIC_LOCAL_MODELS` | Local only: `1` enables 3D models marked `model3d.private` (confidential client models that are not deployed) |

## Adding the configurator to your website

There are two ways. **A** keeps the configurator as its own app on a subdomain of Client's website; it needs no changes to the existing site and is the recommended route. **B** builds the configurator into the existing website's code, if that site is itself a React / Next.js application.

### A. Its own app on a subdomain (recommended)

Visitors open `https://configurator.client.com` (or any name you choose), which looks and works as part of the website: Client's domain, logo, links from the menu and buttons straight into the configurator.

1. **Put the repository on GitHub** (or GitLab / Bitbucket).
2. **Deploy it.** The project is a standard Next.js app:
   - **Vercel (easiest):** vercel.com → *Add New… → Project* → choose the repository → *Deploy*. Nothing needs to be configured; every push to `main` deploys automatically, other branches get preview URLs.
   - **Any other host** with Node.js 20+ (a VPS, Render, Railway, AWS, Azure…): `npm ci && npm run build && npm run start` (serves on port 3000; set `PORT` to change it), behind your usual web server / HTTPS.
3. **Connect the subdomain.** On Vercel: Project → Settings → Domains → add `configurator.client.com`, then at the DNS provider add the record Vercel shows (normally a CNAME `configurator` → `cname.vercel-dns.com`). HTTPS is issued automatically. On another host, point the subdomain at that server.
4. **Set the environment variables** (Project → Settings → Environment Variables on Vercel, then redeploy): `NEXT_PUBLIC_SITE_URL=https://configurator.client.com`, and the inquiry e-mail settings (see below).
5. **Link to it from the website**, e.g. a menu item or a "Configure your motorcycle" button:

   ```html
   <a href="https://configurator.client.com/configurator/sports-bike">Configure your motorcycle</a>
   ```

   A link can also open a ready-made specification: configure the motorcycle, press **Share** and use the copied link (it carries the configuration in `?c=…`). This is useful for "Configure this bike" buttons next to a showcase motorcycle on the website.

The address of the configurator page is `/configurator/<vehicle id>`; `/` is a short landing page that leads to it. The logo in the configurator header links to `/` (`src/components/configurator/ConfiguratorHeader.tsx`); point it to the main website if you prefer. The logo itself is `public/brand/logo.svg` (`src/components/brand/BrandLogo.tsx`).

> Serving the configurator under a folder of the main domain (`client.com/configurator`) instead of a subdomain is possible but needs code changes: Next.js `basePath` in `next.config.ts` and the same prefix on every image and model path in `src/data/vehicles`, `src/components/configurator/studio-lighting.ts` and `src/components/brand/BrandLogo.tsx`. The subdomain works without any change.

### B. Inside an existing React / Next.js website

Use this only if the website is a Next.js application (App Router, React 19, Tailwind CSS 4) and the configurator must live inside it. Every later update of the configurator then has to be copied into the site again.

1. **Copy the code** into the project (same paths; the code imports them through the `@/` alias, which must point at the `src/` folder):
   - `src/components/configurator`, `src/components/ui`, `src/components/brand`
   - `src/lib` (without `basic-auth.ts`, which only belongs to the standalone site), `src/store`, `src/types`, `src/data`
   - `src/app/api/inquiries/route.ts` (the inquiry endpoint the form posts to)
   - optional: `src/app/configurator/[vehicleId]/share-image` and `preview` (link-preview images for shared links)
2. **Copy the files** in `public/`: `renders/<vehicle id>`, `models/<vehicle id>/vehicle.glb`, `hdr`, `brand`.
3. **Install the dependencies:**

   ```bash
   npm install zustand zod three @react-three/fiber @react-three/drei @base-ui/react class-variance-authority lucide-react sonner cn tw-animate-css shadcn nodemailer sharp
   npm install -D @types/three @types/nodemailer
   ```

4. **Styles and fonts:** copy the `@import` lines, the `@custom-variant`, the `@theme inline { … }` block and the `:root` colour tokens from `src/app/globals.css` into the global CSS. The design uses the CSS variables `--font-sans` and `--font-heading`; see `src/app/layout.tsx` for how they are loaded with `next/font`.
5. **Providers:** wrap the layout's content in `<TooltipProvider>` (`@/components/ui/tooltip`) and add `<Toaster position="bottom-center" richColors />` (`@/components/ui/sonner`), as in `src/app/layout.tsx`.
6. **Add a page** that gives the configurator the full screen height:

   ```tsx
   // src/app/configurator/page.tsx
   import { CarConfigurator } from "@/components/configurator";

   export default function ConfiguratorPage() {
     return (
       <main className="flex min-h-dvh flex-col">
         <CarConfigurator
           vehicleId="sports-bike"
           onConfigurationChange={(configuration) => {/* analytics, etc. */}}
           onInquiry={(result) => {/* e.g. thank-you tracking */}}
         />
       </main>
     );
   }
   ```

   `src/app/configurator/[vehicleId]/page.tsx` is the complete version of this page with SEO metadata. (The component is still called `CarConfigurator`, from the project this one was built on; it works for any vehicle.)

7. **Connect your own systems (optional):** `setInquiryService()` replaces how inquiries are sent (a CRM / API instead of `/api/inquiries`), `setConfigurationRepository()` replaces where saved configurations are stored (user accounts instead of the browser). Both are exported from `@/components/configurator` and are called once at start-up.

## Receiving inquiries by e-mail

Every time a visitor sends the **Request a quote** form, the configurator e-mails Client the request: the customer's name, e-mail, phone, country and message, a picture of the motorcycle they configured, every option they chose, and an **Open configuration** button that opens the configurator with exactly that motorcycle. Pressing **Reply** in the mail program answers the customer directly.

The e-mail is sent through an ordinary mailbox (for example `configurator@client.com` at the e-mail provider). You need its outgoing-mail (SMTP) details, which the provider lists under "SMTP", "outgoing server" or "mail client settings".

**1. Prepare a mailbox that sends the e-mails.** A dedicated one such as `configurator@client.com` is best, but any mailbox works. Note:

| What | Where to find it | Examples |
| --- | --- | --- |
| SMTP server | The provider's help page "SMTP settings" | Google Workspace / Gmail: `smtp.gmail.com` · Microsoft 365: `smtp.office365.com` · most hosting: `mail.yourdomain.com` |
| Port | Same page | `465` (SSL) or `587` (STARTTLS) |
| User name | Usually the full e-mail address | `configurator@client.com` |
| Password | The mailbox password, or an **app password** if the account uses two-step verification | Gmail / Google Workspace: Google Account → Security → App passwords · Microsoft 365: SMTP AUTH must be enabled for the mailbox by the admin |

**2. Add the settings to the deployment.** On Vercel: Project → Settings → Environment Variables (environment *Production*), add each line, then **Redeploy** (Deployments → ⋯ → Redeploy) so they take effect. On another host, put them in the server's `.env.local` and restart the app.

```bash
# Where inquiries arrive. Several addresses: separate with commas.
INQUIRY_EMAIL_TO=info@client.com
# INQUIRY_EMAIL_TO=info@client.com, sales@client.com

# The mailbox that sends them (from step 1)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=configurator@client.com
SMTP_PASSWORD=the-mailbox-or-app-password
```

`INQUIRY_EMAIL_FROM` is only needed when the sender should differ from `SMTP_USER` (the provider must allow it). To **change or add a recipient** later, edit `INQUIRY_EMAIL_TO` and redeploy; nothing in the code changes.

**3. Send a test.** Open the configurator, choose a motorcycle, press **Request a quote**, fill in the form with your own details and send. The form should say **Inquiry sent** with a reference number, and the e-mail arrives within a minute. Check the spam folder the first time and mark it "not spam".

If the form says *"The inquiry could not be sent"*, the mail server refused the login: check the server, port, user name and password (Vercel → the deployment → Logs shows the exact error). If it says *"not sent"* / demo mode, `INQUIRY_EMAIL_TO` or `SMTP_HOST` is missing or the project was not redeployed.

Good to know:

- The motorcycle picture in the e-mail is loaded from the website, so it only shows once the site is public (no `SITE_PASSWORD`) and `NEXT_PUBLIC_SITE_URL` is set to the real address. Everything else works before that.
- The e-mail template is `src/lib/inquiries/inquiryEmail.ts` (texts, colours, layout); the sending is in `src/lib/inquiries/mailer.ts` (the sender name is `SITE_NAME` from `src/lib/site.ts`).
- `INQUIRY_WEBHOOK_URL` can be set as well to forward the same inquiry as JSON to a CRM, Zapier / Make etc. When both are set, both are used.

## Going live checklist

1. **Motorcycle:** replace the sample model with Client's motorcycle and render its image set (see [Replacing the sample motorcycle](#replacing-the-sample-motorcycle)), or keep the sample with its CC BY credit.
2. **Inquiries:** set up [Receiving inquiries by e-mail](#receiving-inquiries-by-e-mail) and send a test inquiry. Without it no inquiry reaches Client. Optionally also forward them to a CRM with `INQUIRY_WEBHOOK_URL`.
3. **Password:** remove `SITE_PASSWORD` (and `SITE_USERNAME`) when the configurator should be public. While it is set, every page, image and the 3D model ask for credentials and search engines are told not to index the site.
4. **Address:** set `NEXT_PUBLIC_SITE_URL` to the final domain and redeploy.
5. **Branding and texts:** logo in `public/brand/logo.svg`; site name, tagline and description in `src/lib/site.ts`; landing page in `src/app/page.tsx`; vehicle texts and option names in `src/data/vehicles/sports-bike.ts`.
6. **Test:** open the configurator, switch views and 3D, pick options, share a link (link previews in WhatsApp etc. only appear once the password is removed), send a test inquiry. Also try it on a phone over mobile data (3D loading time).

## Project structure

```text
src/
  app/                              Routes: landing, /configurator/[vehicleId] (+ share-image, preview), /api/inquiries, /tools/render
  components/
    configurator/                   The configurator module (CarConfigurator, VehicleViewer, VehicleModelViewer, …)
    ui/                             shadcn/ui primitives
    brand/                          Logo
    seo/                            JSON-LD helper
  data/vehicles/sports-bike.ts      Vehicle definition: cameras, categories, options, rules, 3D model settings
  lib/
    configurator/                   Pure engine: defaults, compatibility, pricing, images, backdrops, summary, serialization, validation
    catalog/                        Vehicle catalog
    persistence/                    ConfigurationRepository interface + localStorage implementation
    inquiries/                      InquiryService interface + HTTP implementation, inquiry e-mail template and SMTP sending
    basic-auth.ts, site.ts, share-preview.ts
  proxy.ts                          Optional site-wide password (SITE_PASSWORD)
  store/configuratorStore.ts        Zustand store factory (one instance per mounted configurator)
  types/                            Vehicle, configuration and inquiry types
public/
  renders/sports-bike/              Every image of the stage (one per option combination and camera) + thumbnails
  models/sports-bike/vehicle.glb    Compressed 3D model for the live view (+ ATTRIBUTION.md)
  hdr/                              Studio lighting for the 3D view and renders (CC0)
  brand/                            Logo
scripts/                            Asset pipeline (model compression, rendering, thumbnails), see below
tests/unit, tests/e2e               Vitest and Playwright + pytest
```

Design points:

- **Data-driven UI.** Every control is generated from the `Vehicle` definition; the engine (`src/lib/configurator`) is framework-free and unit-tested, the store only orchestrates.
- **One store per configurator**, so several can be mounted on one page.
- **Persistence and inquiries behind interfaces** (`ConfigurationRepository`, `InquiryService`) so a host application can plug in its own back end.
- **More vehicles:** add a definition in `src/data/vehicles` and register it in `src/lib/catalog/index.ts`; each gets its own page `/configurator/<id>`.

## The vehicle definition

`src/data/vehicles/sports-bike.ts` holds everything the visitor sees:

- **Options:** paint (Racing Red, Pearl White, Titanium Grey, Ocean Blue, Stealth Black, each with its own paint finish for the 3D view), exhaust colour (natural metal / black ceramic), exhaust material (titanium / stainless steel), seat material (leather / Alcantara) and seat colour (black / tan). `focusCamera` on a group turns the stage to the side where that option is seen.
- **Cameras:** each camera has an `imageTemplate`, e.g. `/renders/sports-bike/{paint}/{exhaust-color}/{exhaust-material}/{seat-material}/{seat-color}/left.webp`; the placeholders are filled with the selected option IDs.
- **3D:** `model3d` names the model's materials that are recoloured live (`paintMaterials` for the paint, `colorGroups` for the other options), the camera presets per view, the notice and the attribution of the model.

Changing an option's name or description is a text edit. Adding a new option that changes the image (a new paint, a new seat colour) also needs its images in `public/renders/` for every camera; `npm run test` (`tests/unit/catalog.test.ts`) lists any image that is missing.

## Images, 3D model and rendering

**Stage images.** Every image is a 1920×1080 WebP rendered from the 3D model for every combination of options × camera (`public/renders/sports-bike/<paint>/<exhaust-color>/<exhaust-material>/<seat-material>/<seat-color>/<camera>.webp`, plus a 320 px `.thumb.webp`). On a change the old image fades out, a light sweep runs while the new one loads, and the new image fades in.

**Rendering the images.** `scripts/render-model-set.py <manifest>` drives the app's own WebGL renderer (`/tools/render`) with a headless browser and writes every combination × camera of a render manifest. The number of images is the product of all option counts × cameras, so every new option multiplies it; keep option lists short or let a group affect only the cameras where it is visible (a separate `sets` entry per camera group in the manifest).

```bash
npm run dev -- --port 3021                                        # the manifest expects port 3021 (or pass --base-url)
py scripts/render-model-set.py scripts/render-sets/sports-bike.json
```

Requires Python with Playwright (`py -m pip install playwright && py -m playwright install chromium`); a frame takes about 3–4 seconds. `--camera <id>` re-renders only some views, `--skip-existing` continues an interrupted run. PNGs are converted to WebP and thumbnails are made at the end (`scripts/to-webp.mjs`, `scripts/make-thumbs.mjs`).

**3D model.** `public/models/sports-bike/vehicle.glb` is the only model the website loads. It is built from `vehicle-source.glb` (the model as delivered, git-ignored) with `npm run model:compress -- sports-bike`, which compresses geometry (Draco) and textures (WebP) and keeps the material names, so recolouring keeps working.

Licences of the third-party assets: `public/models/sports-bike/ATTRIBUTION.md` (CC BY 4.0, credit required), `public/hdr/ATTRIBUTION.md` (CC0).

## Replacing the sample motorcycle

1. Export Client's motorcycle as a single GLB (glTF binary) and save it as `public/models/<id>/vehicle-source.glb`. Every part that should change colour needs its own material with a stable name (e.g. `paint_body`, `frame`, `wheels`, `exhaust`, `seat`).
2. `npm run model:compress -- <id>`.
3. Copy `src/data/vehicles/sports-bike.ts` to `src/data/vehicles/<id>.ts`, set the texts, options, material names (`paintMaterials`, `colorGroups`) and camera presets, and register it in `src/lib/catalog/index.ts`. A confidential model that must not be deployed gets `model3d.private: true` (then only the rendered images are published).
4. Copy the render manifest, adjust its groups and output path, and render the image set as above.
5. `npm run check`: the catalog test reports any missing image.

## Testing

```bash
npm run check                                             # typecheck + lint + unit tests

py -m pip install -r tests/e2e/requirements.txt
py -m playwright install chromium
npm run build && npm run start                            # terminal 1
E2E_BASE_URL=http://localhost:3000 py -m pytest tests/e2e # terminal 2
```

On Windows PowerShell set the variable first: `$env:E2E_BASE_URL = "http://localhost:3000"`. Against a password-protected deployment add `E2E_BASIC_AUTH=username:password`.

## Known limitations and next steps

- **Link previews behind the password:** while `SITE_PASSWORD` is set, WhatsApp, Viber, Facebook etc. cannot fetch the page, so shared links show no preview picture (the link itself works for anyone who has the password). The same applies to the motorcycle picture in the inquiry e-mail.
- **Planned options:** frame colour, wheel colour, mirror colour, rear shock spring colour and windscreen tint. In the sample model the frame and wheels share one material and the mirrors are part of the black plastic, so the model has to be split first.
- **3D on phones:** the model is about 22 MB (mostly geometry) and has to be reduced for fast loading on mobile.
- Saved configurations live in the visitor's browser; share links carry the configuration in the URL. There is no server storage or user account yet (implement `ConfigurationRepository` against your API).
- Inquiries are e-mailed (and/or forwarded to one webhook) but not stored in a database; there is no confirmation e-mail to the customer yet.
- Possible additions: a downloadable PDF spec sheet, analytics events (option selected, shared, inquiry), more languages, more motorcycles in `src/lib/catalog`.

# PortalReady

Resize photos, signatures and PDFs to the exact limits that government, exam and visa websites ask for. Everything runs in your browser: **no file is ever uploaded.**

**Use it here: https://portalready.netlify.app** (add `?lang=hi` for Hindi)

## What it does

- **Photo & Signature:** crop to the exact pixels, DPI and KB for UPSC, SSC, IBPS/SBI, NEET, JEE, PAN, Passport Seva, US visa, Schengen, UK passport and OCI. It can show a face guide, clean up signatures, and add a name and date strip.
- **Batch Resize:** apply one size to many images and download them as a ZIP.
- **PDF Compressor:** three ways to get under a KB limit, with a warning when a PDF is digitally signed.
- **Images to PDF:** combine photos or scans into one PDF under a KB limit.

It works in English and Hindi, can be installed like an app, and works offline after the first visit. Two extras download the first time you use them and then work offline too: Deep Compress (about 12 MB) and iPhone HEIC photos.

## Check the rules yourself

The presets were compared with official pages on 24 December 2026, and each photo or signature preset links to its source in the app. Some portals leave out a detail, such as a pixel size, and the preset says where the choice is ours. Rules change, so always check the latest notice before you submit.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app for development |
| `npm test` | Runs the tests |
| `npm run build` | Checks the code and builds the site into `dist/` |
| `npm run preview` | Serves the built site |

## Put it online

> **Anything pushed to `main` goes live automatically.** Netlify is linked to this repository. It builds every push to `main` and publishes it to https://portalready.netlify.app, including edits saved to `main` on the GitHub website.

Netlify checks that the app builds, but it does not run the tests. Before you push to `main`:

1. Make the change on another branch.
2. Run `npm test` and `npm run build`.
3. Try the result with `npm run preview`.

If a build fails, the current site stays up. To undo an update, open the project's Deploys page on Netlify, choose an earlier version and click **Publish deploy**. Then fix or revert the change on `main`, or the next push will bring it back.

`netlify.toml` holds the build command, security headers and redirects. To use another host, copy the headers and redirects across. Missing files under `/assets/` must return a real 404, or offline mode can save a web page in place of an engine.

If you change the app and put it online, the AGPL requires you to offer visitors your version's source code. Set `sourceCodeUrl` in `src/config/brand.ts` to your own repository.

## Where things are

| Path | Contents |
| --- | --- |
| `src/data/presets.ts` | Portal sizes and limits, their official sources, and the date they were checked |
| `src/i18n/hi.ts` | Hindi text |
| `src/components/` | The four tools and shared parts of the page |
| `src/lib/` | Image and PDF processing |
| `src/config/brand.ts` | App name, tagline and links |

**To change a portal rule,** edit its entry in `presets.ts`, including the badge text and source, and update `PRESETS_CHECKED_ON` once you have checked them all.

**To change any wording,** update the matching line in `hi.ts` as well. A test fails if any text on the page has no Hindi.

## Licence

[AGPL-3.0-or-later](LICENSE). Deep Compress uses [Ghostscript](https://ghostscript.com), copyright Artifex Software, Inc., also under the AGPL. The build writes every third-party licence to `third-party-licenses.txt`.

PortalReady is not connected to any of the portals named here.

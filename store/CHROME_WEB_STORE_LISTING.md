# Chrome Web Store Submission Guide — VisaDesk v1.0.0

Ready-to-paste copy, privacy disclosures, and checklist for submitting **VisaDesk** to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).

---

## Important Pre-Public Security Note (Read Before Going Public)

Your current build keeps `VITE_GEMINI_API_KEY` inside `.env` for **Private / Unlisted** testing (per your current workflow).
Because Vite bundles `VITE_*` variables directly into client JavaScript inside `dist/`:

- **For Private / Unlisted testing:** Safe to test with trusted testers via **Visibility = Private** (Google Group / tester emails) or **Unlisted** while verifying portal workflows.
- **Before switching Visibility to Public:** Either move Gemini requests behind a backend serverless proxy (Cloudflare Worker / Vercel / Firebase Function) and clear `.env`, or add a user API key setting (BYOK) so your personal API key is not shipped inside public extension files.

---

## 1. Package Upload

- **Zip file:** `d:\tools\ts-autofill-clone\visadesk-1.0.0.zip` (built strictly from `dist/*`, with `manifest.json` at the root of the archive).
- **Manifest Version:** `3` (`VisaDesk — Smart Visa & IVAC Autofill`, version `1.0.0`).

---

## 2. Store Listing Tab

- **Title:** `VisaDesk — Smart Visa & IVAC Autofill`
- **Short Summary (129 / 132 chars max):**
  ```text
  Extract passport and BGD Webfile PDF data locally to autofill Indian Visa and IVAC application forms in one click.
  ```
- **Detailed Description:**
  ```text
  VisaDesk streamlines multi-step Indian Visa (Regular Application) and IVAC payment form entry for applicants and travel desks.

  KEY FEATURES
  • Separate BGD Webfile PDF & Passport Upload: Drop a Bangladesh Visa Webfile PDF (parsed locally when digital) or a passport bio page / scan to create a complete applicant profile automatically.
  • 2×2 Portrait Photo Ready: Automatically extracts and square-crops applicant portrait photos from Webfile PDFs or passport pages, ready for 1-click download or automatic attachment on the portal's photo upload page.
  • Multi-Applicant Switcher: Save, switch, update, or remove applicants from a compact dropdown in the Popup, Side Panel, or floating on-page widget.
  • Full Multi-Step Autofill: Fills Registration (Step 1), Applicant & Passport (Step 2), Address/Family/Profession (Step 3), Visa/Previous Visits/Place of Stay & SAARC (Step 4), Additional Security Questions (Step 5), Photo Upload, and IVAC Payment forms.
  • Visa Type Quick Presets: One-click T1, M1, M2, B1, S1, and X-Misc selection right from the floating widget.
  • Full-Page Field Editor (Sections A–I & IVAC): Search, edit, and back up all 138 application fields, plus import/export compatible JSON profile bundles.
  • Live Selector Mapper: Record custom CSS selectors if portal field IDs change.

  IMPORTANT DISCLAIMER
  VisaDesk is an independent browser productivity utility and is NOT affiliated with, endorsed by, or officially connected to the Government of India, High Commission of India, IVAC Bangladesh, or any government website. Always verify filled details before submitting your official visa application.
  ```
- **Category:** `Productivity`
- **Language:** `English`

---

## 3. Store Graphic Assets (`store/assets/`)

All screenshots and promo tile are rendered as **24-bit RGB PNG (zero alpha channel)** at exact Chrome Web Store pixel dimensions:

| File | Dimensions | Usage in Dashboard |
| --- | --- | --- |
| `store/assets/icon-store-128x128.png` | `128×128` (transparent PNG) | **Store Icon** |
| `store/assets/promo-440x280.png` | `440×280` (24-bit RGB PNG) | **Small Promo Tile** |
| `store/assets/screenshot-1-sidepanel-autofill-1280x800.png` | `1280×800` (24-bit RGB PNG) | **Screenshot 1** — Side Panel & Step 1 Autofill |
| `store/assets/screenshot-2-floating-widget-1280x800.png` | `1280×800` (24-bit RGB PNG) | **Screenshot 2** — Floating Widget & 2×2 Photo |
| `store/assets/screenshot-3-field-editor-1280x800.png` | `1280×800` (24-bit RGB PNG) | **Screenshot 3** — Full-Page Field Editor |
| `store/assets/screenshot-4-upload-and-mapper-1280x800.png` | `1280×800` (24-bit RGB PNG) | **Screenshot 4** — AI Extractor & Selector Mapper |

---

## 4. Privacy Practices Tab (Copy-Paste Justifications)

### Single Purpose Description
```text
Helps applicants parse visa application Webfile PDFs or passport pages locally and autofill multi-step Indian Visa and IVAC web forms.
```

### Permission Justifications

- **`storage`**
  ```text
  Stores user-created applicant profiles, normalized 2x2 portrait photos, Webfile IDs, and custom form selector overrides locally on the device via chrome.storage.local.
  ```
- **`unlimitedStorage`**
  ```text
  Allows users managing multiple applicant profiles to store normalized JPEG portrait photos and full 138-field profile records without hitting the default 10 MB chrome.storage.local cap.
  ```
- **`sidePanel`**
  ```text
  Displays the VisaDesk Side Panel persistently next to Indian Visa and IVAC tabs so users can upload documents, switch applicants, and inspect form selectors without closing the popup.
  ```
- **`activeTab`**
  ```text
  Identifies the currently active supported visa or IVAC browser tab when the user clicks Autofill, Record Selectors, or Open Side Panel.
  ```
- **`scripting`**
  ```text
  Injects the extension content script dynamically into an already-open visa portal tab when the user triggers Autofill or Selector Mapper before refreshing that tab.
  ```
- **Host Permissions Justification**
  (`*://*.indianvisa-bangladesh.nic.in/*`, `*://*.indianvisaonline.gov.in/*`, `*://*.ivacbd.com/*`, `https://generativelanguage.googleapis.com/*`)
  ```text
  The three visa/payment host patterns restrict content-script DOM autofill strictly to official Indian Visa Application and IVAC payment portals. The generativelanguage.googleapis.com host permission is used only when the user uploads a passport photo or scanned PDF that requires structured field extraction via the Gemini API (digital Webfile PDFs are parsed locally on-device).
  ```

### Remote Code Question
- **Are you using remote code?** Select **`No, I am not using Remote code`** (all JS, CSS, UI views, and the PDF.js worker are bundled inside `dist/`).

### Data Usage Disclosures
- Check **`Personally identifiable information`** (name, DOB, address, phone number, email, passport/national ID numbers entered or uploaded by the user).
- Check **`User activity`** only if applicable to page form DOM reading? No — only check **`Website content`** (the extension reads and fills form inputs/selects strictly on the active visa/IVAC portal page to populate user data).
- Certify all **Limited Use** statements:
  1. Data is not sold or transferred to third parties outside the core document extraction / autofill purpose.
  2. Data is not used for creditworthiness/lending.
  3. Data is not used for personalized advertising.

### Privacy Policy URL (Required)
1. Replace `[REPLACE_WITH_YOUR_SUPPORT_EMAIL]` inside `store/privacy-policy.html`.
2. Host `store/privacy-policy.html` at a public HTTPS URL (for example: GitHub Pages, Cloudflare Pages, Vercel, or Netlify).
3. Paste that HTTPS URL in the **Privacy Policy URL** field on the Privacy Practices tab.

---

## 5. Distribution & Future Updates

- **Visibility:** Start with **Private** (tester emails / Google Group) or **Unlisted** while finishing internal testing. Switch to **Public** only after replacing `.env` with a server proxy or BYOK key entry.
- **Countries / Regions:** Select **All regions** or target **Bangladesh** + key applicant regions.
- **Updating later:** Increment `"version"` in `manifest.json` (e.g., `"1.0.1"`), rebuild `npm run build`, re-zip `dist\*`, and upload under **Package → Upload new package**.


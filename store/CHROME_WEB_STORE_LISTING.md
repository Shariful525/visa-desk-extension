# Publishing VisaDesk on the Chrome Web Store

Build the upload file with `npm run package:store`. It creates `visadesk-<version>.zip` and stops if a private key is inside.
**Never upload `dist/`: it contains your private Gemini key.**

## Before you upload

1. Privacy policy page: https://shariful525.github.io/visadesk-privacy/ (kept in its own repository, `visadesk-privacy`).
2. Open that address and check that it loads.
3. Test `dist-store` on the real visa website: `chrome://extensions` > Developer mode > Load unpacked.
4. Register at https://chrome.google.com/webstore/devconsole and pay the one-time fee.

## Store listing

**Category:** Productivity. **Language:** English.

**Description:**

```text
VisaDesk fills Indian Visa and IVAC web forms with the details from your BGD Webfile PDF.

WHAT IT DOES
- Reads a digital BGD Webfile PDF on your own computer and creates an applicant profile, including the photo when the PDF has one.
- Fills the visa form step by step: registration, passport, address, family, profession, visa, reference and place of stay.
- Lets you choose any visa type and purpose from one list.
- Keeps several applicants, so families and travel desks can switch between them.
- Lets you edit every field, and import or export profiles.

PLEASE CHECK EVERY ANSWER
On the additional questions page, VisaDesk selects "No" for every question and ticks the declaration box automatically. It never submits the page and does not solve the captcha. You are responsible for checking every answer and correcting any that is not true before you continue.

PRIVACY
Your details stay in Chrome on your computer. VisaDesk has no server and uses no AI, analytics or advertising service. Details go to the visa website when you submit its form.

LIMITS
Scanned or photographed Webfiles cannot be read. If the visa website changes, some fields may need to be filled by hand.

VisaDesk is an independent tool. It is NOT affiliated with, endorsed by, or connected to the Government of India, the High Commission of India, IVAC Bangladesh, or any government website.
```

**Images** (`store/assets/`): `icon-store-128x128.png`, `screenshot-1` to `screenshot-3`, and `promo-440x280.png`.

## Privacy tab

**Single purpose:** Fill Indian Visa and IVAC web forms with applicant details from the user's BGD Webfile PDF.

| Permission | Reason to paste |
| --- | --- |
| storage | Saves the applicant profiles, photos and form settings the user creates, on the user's own computer. |
| unlimitedStorage | Profiles include photos and optional passport PDFs, which can pass the normal storage limit when several applicants are saved. |
| activeTab | Fills the visa or IVAC page the user has open when the user presses Autofill. |
| scripting | Loads the form filler into a visa page that was already open when the extension was installed or updated. |
| sidePanel | Shows the applicant list beside the visa form. |
| Website access | Finds and fills form fields on indianvisa-bangladesh.nic.in, indianvisaonline.gov.in and ivacbd.com only. |

**Remote code:** No.

**Data types to tick:** personally identifiable information, health information (medical visa details), and website content. Then tick the three limited-use statements.

**Privacy policy URL:** https://shariful525.github.io/visadesk-privacy/

## Notes for the reviewer (Test instructions tab)

```text
No login is needed. Open https://indianvisa-bangladesh.nic.in/visa/Registration. The VisaDesk panel appears at the bottom right. In the extension popup choose New Profile, enter sample details and save, then press "Autofill form" on the page. The extension never submits a form or solves the captcha.
```

## Updating later

Raise `version` in `manifest.json`, run `npm run package:store`, and upload the new zip.

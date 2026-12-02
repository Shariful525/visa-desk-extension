# Privacy Policy for VisaDesk

**Effective Date:** November 11, 2026

**VisaDesk — Smart Visa & IVAC Autofill** ("VisaDesk", "the Extension") is a browser productivity tool designed to help users extract applicant details from their own documents and autofill Indian Visa and IVAC web application forms.

> **Independent Tool Disclaimer:** VisaDesk is an independent productivity utility and is not affiliated with, endorsed by, or connected to the Government of India, High Commission of India, IVAC Bangladesh, or any government portal.

## 1. Data We Process

To provide autofill functionality, VisaDesk processes applicant information that you choose to enter, import, or upload from your own documents (Bangladesh Visa Webfile PDFs, passport pages, or compatible JSON backups), including:

- Personal and family details (name, date of birth, place of birth, nationality, parents' and spouse names, marital status, education, occupation)
- Passport and contact information (passport number, issue/expiry dates, address, email, phone number, reference details)
- Applicant portrait photo (cropped to 2×2 JPEG format for upload)
- Custom form field selectors mapped using Selector Mapper mode

## 2. Local-First Storage

- All applicant profiles, normalized photos, Webfile IDs, and custom selector mappings are stored **locally on your device** in `chrome.storage.local`.
- VisaDesk does **not** sell, rent, trade, or share user data with advertisers or data brokers.

## 3. Document Parsing & External API Usage

- **Digital Webfile PDFs:** Text-selectable Bangladesh Visa Webfile PDFs are parsed **100% locally in your browser** without leaving your device.
- **Passport Images & Scanned PDFs:** When you explicitly upload a passport photo/scan or image-only PDF for extraction, that file is transmitted over HTTPS solely to extract structured form fields via the Gemini API (`generativelanguage.googleapis.com`) and return them to your browser.

## 4. Website Access & Limited Use Compliance

VisaDesk only interacts with form elements on declared visa/payment portals (`indianvisa-bangladesh.nic.in`, `indianvisaonline.gov.in`, and `ivacbd.com`). It runs no advertising scripts, analytics trackers, or background browsing telemetry. Data handling complies with the Chrome Web Store User Data Policy, including Limited Use requirements.

## 5. Data Control & Deletion

- Delete individual applicants anytime via **Remove** in the Profiles tab, Side Panel, or Field Editor.
- Uninstalling VisaDesk removes all extension data from `chrome.storage.local`.

## 6. Contact

For questions regarding this Privacy Policy, contact: **[REPLACE_WITH_YOUR_SUPPORT_EMAIL]**


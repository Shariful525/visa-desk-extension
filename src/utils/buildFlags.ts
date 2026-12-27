/**
 * False only in the public Chrome Web Store build (`npm run package:store`), which reads
 * digital BGD Webfile PDFs on the device and never sends a document to an AI service.
 */
export const PASSPORT_AI_ENABLED =
  typeof __PASSPORT_AI__ === 'undefined' || __PASSPORT_AI__;

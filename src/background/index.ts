import { AutofillResult, ExtensionMessage } from '../types/profile';
import {
  getActiveProfile,
  seedDefaultGeminiConfigIfNeeded,
} from '../utils/storage';

chrome.runtime.onInstalled.addListener(() => {
  void seedDefaultGeminiConfigIfNeeded();
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: false })
      .catch((err) => {
        console.warn('[VisaDesk] Could not set sidePanel behavior:', err);
      });
  }
});

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendToTabWithInject<Res = unknown>(
  tabId: number,
  message: ExtensionMessage
): Promise<Res> {
  try {
    return await chrome.tabs.sendMessage<ExtensionMessage, Res>(tabId, message);
  } catch {
    const contentFiles =
      chrome.runtime.getManifest().content_scripts?.[0]?.js ?? [];
    if (contentFiles.length > 0 && chrome.scripting?.executeScript) {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: contentFiles,
      });
      return await chrome.tabs.sendMessage<ExtensionMessage, Res>(tabId, message);
    }
    throw new Error('Unable to reach content script on the active tab.');
  }
}

async function openFullEditPage(profileId?: string): Promise<void> {
  const query = profileId ? `?id=${encodeURIComponent(profileId)}` : '';
  const targetUrl = chrome.runtime.getURL(`edit.html${query}`);
  const baseEditUrl = chrome.runtime.getURL('edit.html');

  const existingTabs = await chrome.tabs.query({});
  const existing = existingTabs.find((t) => t.url?.startsWith(baseEditUrl));
  if (existing?.id) {
    await chrome.tabs.update(existing.id, { url: targetUrl, active: true });
    if (existing.windowId) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    return;
  }

  await chrome.tabs.create({ url: targetUrl, active: true });
}

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse) => {
    if (message.type === 'OPEN_SIDE_PANEL') {
      (async () => {
        try {
          const tab = await getActiveTab();
          if (tab?.id && chrome.sidePanel?.open) {
            await chrome.sidePanel.open({ tabId: tab.id });
            sendResponse({ ok: true });
          } else {
            sendResponse({ ok: false, error: 'Side panel API unavailable.' });
          }
        } catch (err) {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      })();
      return true;
    }

    if (message.type === 'OPEN_EDIT_PAGE') {
      (async () => {
        try {
          await openFullEditPage(message.profileId);
          sendResponse({ ok: true });
        } catch (err) {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      })();
      return true;
    }

    if (
      message.type === 'SET_INSPECTOR_MODE' ||
      message.type === 'GET_INSPECTOR_STATE' ||
      message.type === 'HIGHLIGHT_SELECTOR' ||
      message.type === 'DETECT_PAGE_STEP'
    ) {
      (async () => {
        try {
          const tab = await getActiveTab();
          if (!tab?.id) {
            sendResponse({ ok: false, error: 'No active browser tab found.' });
            return;
          }
          const res = await sendToTabWithInject(tab.id, message);
          sendResponse(res);
        } catch (err) {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      })();
      return true;
    }

    if (message.type === 'AUTOFILL_ACTIVE_TAB') {
      (async () => {
        try {
          const tab = await getActiveTab();
          if (!tab?.id) {
            sendResponse({
              success: false,
              detectedStep: 'unknown',
              filledCount: 0,
              skippedCount: 0,
              errors: ['No active browser tab found.'],
              details: [],
            } satisfies AutofillResult);
            return;
          }

          const profile = message.profile ?? (await getActiveProfile());
          if (!profile) {
            sendResponse({
              success: false,
              detectedStep: 'unknown',
              filledCount: 0,
              skippedCount: 0,
              errors: ['No active applicant profile selected.'],
              details: [],
            } satisfies AutofillResult);
            return;
          }

          const result = await sendToTabWithInject<AutofillResult>(tab.id, {
            type: 'AUTOFILL_PAGE',
            profile,
            stepOverride: message.stepOverride,
          });
          sendResponse(result);
        } catch (err) {
          sendResponse({
            success: false,
            detectedStep: 'unknown',
            filledCount: 0,
            skippedCount: 0,
            errors: [
              err instanceof Error
                ? `${err.message} (Open indianvisa-bangladesh.nic.in, indianvisaonline.gov.in, or payment.ivacbd.com and reload the tab.)`
                : String(err),
            ],
            details: [],
          } satisfies AutofillResult);
        }
      })();
      return true;
    }

    return false;
  }
);

import { AutofillResult, ExtensionMessage } from '../types/profile';
import { getActiveProfile } from '../utils/storage';
import {
  autofillCurrentPage,
  capturePortalIdsIfPresent,
  detectCurrentStep,
  highlightSelectorOnPage,
} from './domFiller';
import { getInspectorState, setInspectorMode } from './inspector';
import { mountFloatingWidget } from './widget';

declare global {
  interface Window {
    __visadeskContentListenerRegistered?: boolean;
    __visadeskPassiveIdCaptureStarted?: boolean;
  }
}

if (!window.__visadeskContentListenerRegistered) {
  window.__visadeskContentListenerRegistered = true;

  chrome.runtime.onMessage.addListener(
    (message: ExtensionMessage, _sender, sendResponse) => {
      if (message.type === 'DETECT_PAGE_STEP') {
        sendResponse({ detectedStep: detectCurrentStep() });
        return false;
      }

      if (message.type === 'GET_INSPECTOR_STATE') {
        sendResponse(getInspectorState());
        return false;
      }

      if (message.type === 'SET_INSPECTOR_MODE') {
        (async () => {
          const nextState = await setInspectorMode(
            Boolean(message.enabled),
            message.targetFieldKey
          );
          sendResponse(nextState);
        })();
        return true;
      }

      if (message.type === 'HIGHLIGHT_SELECTOR') {
        const found = message.selector
          ? highlightSelectorOnPage(message.selector)
          : false;
        sendResponse({ found });
        return false;
      }

      if (message.type === 'AUTOFILL_PAGE') {
        (async () => {
          const profile = message.profile ?? (await getActiveProfile());
          if (!profile) {
            sendResponse({
              success: false,
              detectedStep: detectCurrentStep(),
              filledCount: 0,
              skippedCount: 0,
              errors: [
                'No active applicant profile found. Create or select one first.',
              ],
              details: [],
            } satisfies AutofillResult);
            return;
          }
          const result = await autofillCurrentPage(profile, message.stepOverride);
          sendResponse(result);
        })();
        return true;
      }

      return false;
    }
  );
}

function startPassivePortalIdCapture(): void {
  if (window.__visadeskPassiveIdCaptureStarted) return;
  window.__visadeskPassiveIdCaptureStarted = true;

  const capture = async () => {
    try {
      const profile = await getActiveProfile();
      if (profile) await capturePortalIdsIfPresent(profile.id);
    } catch {
      // Non-fatal
    }
  };

  void capture();
  window.setInterval(() => void capture(), 2500);
}

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      mountFloatingWidget();
      startPassivePortalIdCapture();
    },
    { once: true }
  );
} else {
  mountFloatingWidget();
  startPassivePortalIdCapture();
}

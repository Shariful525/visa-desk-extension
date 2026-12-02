import {
  CustomSelectorMapping,
  ExtensionMessage,
  InspectorPickedElement,
  PROFILE_FIELD_CATALOG,
} from '../types/profile';
import {
  getInspectorTargetField,
  saveCustomSelector,
} from '../utils/storage';

const INSPECTOR_HOST_ID = 'ts-autofill-inspector-overlay-root';
const WIDGET_HOST_ID = 'ts-autofill-floating-widget';

interface InspectorState {
  enabled: boolean;
  targetFieldKey: string;
}

const state: InspectorState = {
  enabled: false,
  targetFieldKey: '',
};

type StateListener = (state: InspectorState) => void;
const listeners = new Set<StateListener>();

let shadowHost: HTMLDivElement | null = null;
let highlightBox: HTMLDivElement | null = null;
let tooltipEl: HTMLDivElement | null = null;
let bannerEl: HTMLDivElement | null = null;
let toastEl: HTMLDivElement | null = null;
let toastTimer: number | null = null;
let lastHoveredTarget: HTMLElement | null = null;

function notifyStateListeners(): void {
  for (const listener of listeners) {
    listener({ ...state });
  }
}

export function subscribeInspectorState(listener: StateListener): () => void {
  listeners.add(listener);
  listener({ ...state });
  return () => listeners.delete(listener);
}

export function getInspectorState(): InspectorState {
  return { ...state };
}

function isExtensionOwnNode(node: EventTarget | null): boolean {
  if (!(node instanceof Node)) return false;
  const host1 = document.getElementById(WIDGET_HOST_ID);
  const host2 = document.getElementById(INSPECTOR_HOST_ID);
  if (host1 && (node === host1 || host1.contains(node))) return true;
  if (host2 && (node === host2 || host2.contains(node))) return true;
  return false;
}

function resolveFormElement(rawTarget: EventTarget | null): HTMLElement | null {
  if (!(rawTarget instanceof HTMLElement)) return null;
  if (isExtensionOwnNode(rawTarget)) return null;

  const direct = rawTarget.closest('input, select, textarea');
  if (direct instanceof HTMLElement && !isExtensionOwnNode(direct)) {
    if (
      direct instanceof HTMLInputElement &&
      ['hidden', 'submit', 'button', 'reset', 'image'].includes(
        direct.type.toLowerCase()
      )
    ) {
      return null;
    }
    return direct;
  }

  const label = rawTarget.closest('label');
  if (label instanceof HTMLLabelElement) {
    if (label.htmlFor) {
      const target = document.getElementById(label.htmlFor);
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return target;
      }
    }
    const nested = label.querySelector('input, select, textarea');
    if (nested instanceof HTMLElement) return nested;
  }

  return null;
}

function escapeAttrValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Generates the cleanest exact `#id` or `[name="..."]` selector for an input.
 * Radio buttons prefer `input[name="..."]` so the entire Yes/No group is targeted.
 */
export function buildExactSelector(el: HTMLElement): string {
  const name = el.getAttribute('name')?.trim();
  if (
    name &&
    el instanceof HTMLInputElement &&
    el.type.toLowerCase() === 'radio'
  ) {
    return `input[name="${escapeAttrValue(name)}"]`;
  }

  const id = el.id?.trim();
  if (id) {
    if (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(id)) {
      return `#${id}`;
    }
    return `#${CSS.escape(id)}`;
  }

  if (name) {
    const attrSelector = `[name="${escapeAttrValue(name)}"]`;
    const tag = el.tagName.toLowerCase();
    const allWithName = document.querySelectorAll(attrSelector);
    if (allWithName.length <= 1) {
      return attrSelector;
    }
    return `${tag}${attrSelector}`;
  }

  // Fallback CSS path
  const parts: string[] = [];
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && parts.length < 4) {
    const tag = cur.tagName.toLowerCase();
    if (cur.id) {
      parts.unshift(`#${CSS.escape(cur.id)}`);
      break;
    }
    const parentEl: HTMLElement | null = cur.parentElement;
    if (!parentEl) {
      parts.unshift(tag);
      break;
    }
    const siblings = Array.from(parentEl.children).filter(
      (c) => c.tagName === cur!.tagName
    );
    const idx = siblings.indexOf(cur) + 1;
    parts.unshift(siblings.length > 1 ? `${tag}:nth-of-type(${idx})` : tag);
    cur = parentEl;
  }
  return parts.join(' > ');
}

function guessFieldLabel(el: HTMLElement): string {
  if (el.id) {
    const lbl = document.querySelector(`label[for="${escapeAttrValue(el.id)}"]`);
    if (lbl?.textContent?.trim()) {
      return lbl.textContent.trim().replace(/\s+/g, ' ').slice(0, 60);
    }
  }
  const wrappingLabel = el.closest('label');
  if (wrappingLabel?.textContent?.trim()) {
    return wrappingLabel.textContent.trim().replace(/\s+/g, ' ').slice(0, 60);
  }
  const td = el.closest('td');
  if (td?.previousElementSibling?.textContent?.trim()) {
    return td.previousElementSibling.textContent
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 60);
  }
  const aria = el.getAttribute('aria-label') || el.getAttribute('placeholder');
  if (aria?.trim()) return aria.trim().slice(0, 60);
  return el.getAttribute('name') || el.id || el.tagName.toLowerCase();
}

async function copyTextToClipboard(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Fallback below
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    // Ignore clipboard failure
  } finally {
    ta.remove();
  }
}

function ensureOverlay(): void {
  if (shadowHost && document.contains(shadowHost)) return;

  shadowHost = document.createElement('div');
  shadowHost.id = INSPECTOR_HOST_ID;
  shadowHost.style.position = 'fixed';
  shadowHost.style.inset = '0';
  shadowHost.style.pointerEvents = 'none';
  shadowHost.style.zIndex = '2147483647';

  const shadow = shadowHost.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .banner {
      position: fixed;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      border-radius: 4px;
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #93c5fd;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.14);
      font-size: 12px;
      pointer-events: auto;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 2px;
      background: #2563eb;
    }
    .field-pill {
      padding: 2px 8px;
      border-radius: 4px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1d4ed8;
      font-weight: 600;
      font-size: 11px;
    }
    .exit-btn {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      border-radius: 4px;
      padding: 3px 10px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .exit-btn:hover { background: #f1f5f9; border-color: #94a3b8; }
    .highlight {
      position: fixed;
      border: 2px solid #2563eb;
      background: rgba(37, 99, 235, 0.1);
      border-radius: 4px;
      pointer-events: none;
      display: none;
      transition: all 0.06s ease-out;
    }
    .tooltip {
      position: fixed;
      max-width: 340px;
      padding: 7px 10px;
      border-radius: 4px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      color: #0f172a;
      font-size: 11px;
      box-shadow: 0 8px 20px rgba(15, 23, 42, 0.14);
      pointer-events: none;
      display: none;
    }
    .tooltip code {
      display: block;
      color: #2563eb;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      font-weight: 600;
      word-break: break-all;
    }
    .tooltip .meta { color: #64748b; margin-top: 2px; font-size: 10px; }
    .toast {
      position: fixed;
      bottom: 84px;
      right: 20px;
      padding: 9px 14px;
      border-radius: 4px;
      background: #ecfdf5;
      border: 1px solid #6ee7b7;
      color: #065f46;
      font-size: 12px;
      font-weight: 600;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.12);
      display: none;
      pointer-events: none;
    }
  `;

  bannerEl = document.createElement('div');
  bannerEl.className = 'banner';

  highlightBox = document.createElement('div');
  highlightBox.className = 'highlight';

  tooltipEl = document.createElement('div');
  tooltipEl.className = 'tooltip';

  toastEl = document.createElement('div');
  toastEl.className = 'toast';

  shadow.append(style, bannerEl, highlightBox, tooltipEl, toastEl);
  document.documentElement.appendChild(shadowHost);
  renderBanner();
}

function getTargetFieldLabel(fieldKey: string): string {
  const found = PROFILE_FIELD_CATALOG.find((f) => f.key === fieldKey);
  return found ? found.label : fieldKey;
}

function renderBanner(): void {
  if (!bannerEl) return;
  bannerEl.innerHTML = '';

  const dot = document.createElement('span');
  dot.className = 'dot';

  const title = document.createElement('strong');
  title.textContent = 'Record Selectors Mode';

  const hint = document.createElement('span');
  hint.style.color = '#64748b';
  hint.textContent = state.targetFieldKey ? 'Click input to map →' : 'Click any input to copy selector';

  bannerEl.append(dot, title, hint);

  if (state.targetFieldKey) {
    const pill = document.createElement('span');
    pill.className = 'field-pill';
    pill.textContent = getTargetFieldLabel(state.targetFieldKey);
    bannerEl.appendChild(pill);
  }

  const exitBtn = document.createElement('button');
  exitBtn.type = 'button';
  exitBtn.className = 'exit-btn';
  exitBtn.textContent = 'Exit (ESC)';
  exitBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void setInspectorMode(false);
    try {
      chrome.runtime.sendMessage<ExtensionMessage>({
        type: 'INSPECTOR_MODE_CHANGED',
        enabled: false,
      });
    } catch {
      // ignore if sidepanel closed
    }
  });
  bannerEl.appendChild(exitBtn);
}

function removeOverlay(): void {
  if (shadowHost) {
    shadowHost.remove();
    shadowHost = null;
    highlightBox = null;
    tooltipEl = null;
    bannerEl = null;
    toastEl = null;
  }
  lastHoveredTarget = null;
}

function showInspectorToast(message: string): void {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.style.display = 'block';
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    if (toastEl) toastEl.style.display = 'none';
  }, 2600);
}

function handleMouseMove(e: MouseEvent): void {
  if (!state.enabled || !highlightBox || !tooltipEl) return;
  const target = resolveFormElement(e.target);
  if (!target) {
    highlightBox.style.display = 'none';
    tooltipEl.style.display = 'none';
    lastHoveredTarget = null;
    return;
  }

  lastHoveredTarget = target;
  const rect = target.getBoundingClientRect();
  highlightBox.style.display = 'block';
  highlightBox.style.top = `${Math.max(0, rect.top - 2)}px`;
  highlightBox.style.left = `${Math.max(0, rect.left - 2)}px`;
  highlightBox.style.width = `${rect.width + 4}px`;
  highlightBox.style.height = `${rect.height + 4}px`;

  const selector = buildExactSelector(target);
  const tagDesc =
    target instanceof HTMLInputElement
      ? `<input type="${target.type || 'text'}">`
      : `<${target.tagName.toLowerCase()}>`;
  const labelGuess = guessFieldLabel(target);

  tooltipEl.innerHTML = '';
  const code = document.createElement('code');
  code.textContent = selector;
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = `${tagDesc} • ${labelGuess}`;
  tooltipEl.append(code, meta);

  tooltipEl.style.display = 'block';
  const tipLeft = Math.min(window.innerWidth - 350, Math.max(8, e.clientX + 14));
  const tipTop =
    e.clientY + 75 > window.innerHeight
      ? Math.max(8, e.clientY - 58)
      : e.clientY + 16;
  tooltipEl.style.left = `${tipLeft}px`;
  tooltipEl.style.top = `${tipTop}px`;
}

function handlePointerIntercept(e: MouseEvent): void {
  if (!state.enabled) return;
  if (isExtensionOwnNode(e.target)) return;

  const target = resolveFormElement(e.target) ?? lastHoveredTarget;
  if (!target) return;

  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();

  if (e.type !== 'click') return;

  void (async () => {
    const selector = buildExactSelector(target);
    await copyTextToClipboard(selector);

    const activeTargetKey =
      state.targetFieldKey || (await getInspectorTargetField());

    let savedMapping: CustomSelectorMapping | undefined;
    if (activeTargetKey) {
      const label = getTargetFieldLabel(activeTargetKey);
      const updated = await saveCustomSelector({
        fieldKey: activeTargetKey,
        selector,
        label,
        updatedAt: new Date().toISOString(),
      });
      savedMapping = updated[activeTargetKey];
    }

    const prevShadow = target.style.boxShadow;
    target.style.boxShadow = '0 0 0 3px rgba(16, 185, 129, 0.9)';
    window.setTimeout(() => {
      target.style.boxShadow = prevShadow;
    }, 900);

    showInspectorToast(
      savedMapping
        ? `Copied ${selector} → Mapped to ${savedMapping.label}`
        : `Copied selector: ${selector}`
    );

    const picked: InspectorPickedElement = {
      selector,
      tagName: target.tagName.toLowerCase(),
      inputType:
        target instanceof HTMLInputElement
          ? target.type.toLowerCase()
          : target.tagName.toLowerCase(),
      id: target.id || '',
      name: target.getAttribute('name') || '',
      placeholder: target.getAttribute('placeholder') || '',
      labelGuess: guessFieldLabel(target),
      targetFieldKey: activeTargetKey || undefined,
      savedMapping,
    };

    try {
      chrome.runtime.sendMessage<ExtensionMessage>({
        type: 'INSPECTOR_ELEMENT_PICKED',
        picked,
      });
    } catch {
      // SidePanel might not be open
    }
  })();
}

function handleKeyDown(e: KeyboardEvent): void {
  if (!state.enabled) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    void setInspectorMode(false);
    try {
      chrome.runtime.sendMessage<ExtensionMessage>({
        type: 'INSPECTOR_MODE_CHANGED',
        enabled: false,
      });
    } catch {
      // ignore
    }
  }
}

export async function setInspectorMode(
  enabled: boolean,
  targetFieldKey?: string
): Promise<InspectorState> {
  if (typeof targetFieldKey === 'string') {
    state.targetFieldKey = targetFieldKey;
  } else if (enabled && !state.targetFieldKey) {
    state.targetFieldKey = await getInspectorTargetField();
  }

  if (state.enabled === enabled) {
    if (enabled) renderBanner();
    notifyStateListeners();
    return getInspectorState();
  }

  state.enabled = enabled;

  if (enabled) {
    ensureOverlay();
    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('mousedown', handlePointerIntercept, true);
    document.addEventListener('click', handlePointerIntercept, true);
    document.addEventListener('keydown', handleKeyDown, true);
  } else {
    document.removeEventListener('mousemove', handleMouseMove, true);
    document.removeEventListener('mousedown', handlePointerIntercept, true);
    document.removeEventListener('click', handlePointerIntercept, true);
    document.removeEventListener('keydown', handleKeyDown, true);
    removeOverlay();
  }

  notifyStateListeners();
  return getInspectorState();
}


import {
  AutofillResult,
  CustomSelectorsMap,
  FieldMap,
  MISSION_LABELS,
  TSProfile,
  VISA_PRESETS,
  VisaFormStep,
  VisaPresetCode,
  VisaPresetConfig,
} from '../types/profile';
import {
  decodeBase64DataUrl,
  ensureSquarePortalPhotoDataUrl,
} from '../utils/photoDownload';
import {
  canonicalizeIndianDistrict,
  canonicalizeIndianState,
  clampPortalText,
  derivePlaceOfStayFromFieldMap,
  formatPortalPhone,
  inferIndianStateAndDistrictFromTexts,
  stripTrailingIndianLocation,
} from '../utils/placeOfStay';
import {
  getBgdIds,
  getCustomSelectors,
  getTempAppIds,
  saveBgdId,
  saveTempAppId,
} from '../utils/storage';
import {
  findVisitingPurpose,
  hasPurposeCode,
  resolveProfilePurpose,
  VisitingPurposeOption,
} from '../utils/visitingPurposes';
import {
  FieldSelectorConfig,
  FORM_SELECTORS,
  PORTAL_HELPER_SELECTORS,
  resolveSelectorsWithCustom,
} from './selectors';

export interface FillFieldOutcome {
  label: string;
  status: 'filled' | 'skipped' | 'not_found' | 'error';
  reason?: string;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeLoose(value: string): string {
  return value
    .trim()
    .replace(/[-–—_/.,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function isPlaceholderLabel(text: string): boolean {
  const norm = normalizeLoose(text);
  return (
    !norm ||
    norm === 'select' ||
    norm.startsWith('select ') ||
    norm.includes('please select') ||
    norm.includes('choose ')
  );
}

const VALUE_ALIASES: Record<string, string[]> = {
  bgd: ['bangladesh', 'bangladeshi', 'bgd'],
  bangladesh: ['bgd', 'bangladesh', 'bangladeshi'],
  bangladeshi: ['bgd', 'bangladesh', 'bangladeshi'],
  ind: ['india', 'ind'],
  india: ['ind', 'india'],
  usa: ['united states', 'united states of america', 'usa'],
  gbr: ['united kingdom', 'uk', 'gbr'],
  m: ['male', 'm'],
  male: ['m', 'male'],
  f: ['female', 'f'],
  female: ['f', 'female'],
  x: ['transgender', 'other', 'x'],
  'by birth': ['birth', 'by birth'],
  birth: ['by birth', 'birth'],
  naturalization: ['naturalization', 'by naturalization'],
  // Indian Missions in Bangladesh
  bgdd: ['bgdd', 'bangladesh - dhaka', 'bangladesh-dhaka', 'dhaka', 'bdhd'],
  'bangladesh dhaka': ['bgdd', 'bangladesh - dhaka', 'bangladesh-dhaka', 'dhaka', 'bdhd'],
  bgdc: ['bgdc', 'bangladesh - chittagong', 'bangladesh-chittagong', 'chittagong', 'bangladesh-chattogram', 'chattogram', 'bdhc'],
  'bangladesh chittagong': ['bgdc', 'bangladesh - chittagong', 'bangladesh-chittagong', 'chittagong', 'bangladesh-chattogram', 'chattogram', 'bdhc'],
  'bangladesh chattogram': ['bgdc', 'bangladesh - chittagong', 'bangladesh-chittagong', 'chittagong', 'bangladesh-chattogram', 'chattogram', 'bdhc'],
  bgdr: ['bgdr', 'bangladesh - rajshahi', 'bangladesh-rajshahi', 'rajshahi', 'bdhr'],
  'bangladesh rajshahi': ['bgdr', 'bangladesh - rajshahi', 'bangladesh-rajshahi', 'rajshahi', 'bdhr'],
  bgds: ['bgds', 'bangladesh - sylhet', 'bangladesh-sylhet', 'sylhet', 'bdhs'],
  'bangladesh sylhet': ['bgds', 'bangladesh - sylhet', 'bangladesh-sylhet', 'sylhet', 'bdhs'],
  bgdk: ['bgdk', 'bangladesh - khulna', 'bangladesh-khulna', 'khulna', 'bdhk'],
  'bangladesh khulna': ['bgdk', 'bangladesh - khulna', 'bangladesh-khulna', 'khulna', 'bdhk'],
  // Visa service IDs <-> labels
  '1': ['1', 'tourist visa', 'tourist'],
  'tourist visa': ['1', 'tourist visa', 'tourist'],
  '16': ['16', 'medical visa', 'medical'],
  'medical visa': ['16', 'medical visa', 'medical'],
  '3': ['3', 'business visa', 'business'],
  'business visa': ['3', 'business visa', 'business'],
  '18': ['18', 'medical attendant visa', 'medical attendant'],
  'medical attendant visa': ['18', 'medical attendant visa', 'medical attendant'],
  '4': ['4', 'employment visa', 'employment'],
  'employment visa': ['4', 'employment visa', 'employment'],
  '6': ['6', 'student visa', 'student'],
  'student visa': ['6', 'student visa', 'student'],
  '12': ['12', 'conference visa', 'conference'],
  'conference visa': ['12', 'conference visa', 'conference'],
  '19': ['19', 'double entry visa', 'double entry'],
  '2': ['2', 'x-misc', 'x misc', 'entry visa (x-misc)', 'entry (x) visa', 'entry visa'],
  'x-misc': ['2', 'x-misc', 'x misc', 'entry visa (x-misc)', 'entry (x) visa', 'entry visa'],
  // Marital status codes <-> labels
  '0': ['0', 'married'],
  married: ['0', 'married'],
  '1 single': ['1', 'single', 'unmarried'],
  single: ['1', 'single', 'unmarried'],
  unmarried: ['1', 'single', 'unmarried'],
  divorced: ['2', 'divorced'],
  widow: ['3', 'widow', 'widower'],
  widower: ['3', 'widow', 'widower'],
  separated: ['4', 'separated'],
  // Entries
  multiple: ['multiple', 'm'],
  triple: ['triple', '3'],
  double: ['double', '2'],
  // Indian States & Districts (portal spellings from indianvisa-bangladesh.nic.in)
  orissa: ['orissa', 'odisha'],
  odisha: ['orissa', 'odisha'],
  pondicherry: ['pondicherry', 'puducherry'],
  puducherry: ['pondicherry', 'puducherry'],
  'new delhi': ['new delhi', 'delhi'],
  'nct of delhi': ['delhi'],
  hawrah: ['hawrah', 'howrah', 'haora'],
  howrah: ['hawrah', 'howrah', 'haora'],
  haora: ['hawrah', 'howrah', 'haora'],
  darjiling: ['darjiling', 'darjeeling', 'siliguri'],
  darjeeling: ['darjiling', 'darjeeling'],
  siliguri: ['darjiling', 'siliguri', 'darjeeling'],
  'koch bihar': ['koch bihar', 'cooch behar', 'coochbehar'],
  'cooch behar': ['koch bihar', 'cooch behar'],
  bangalore: ['bangalore', 'bengaluru'],
  bengaluru: ['bangalore', 'bengaluru'],
  mysore: ['mysore', 'mysuru'],
  mysuru: ['mysore', 'mysuru'],
  gurgaon: ['gurgaon', 'gurugram'],
  gurugram: ['gurgaon', 'gurugram'],
  kolkata: ['kolkata', 'calcutta'],
  calcutta: ['kolkata', 'calcutta'],
  'kamrup metropolitan': ['kamrup metropolitan', 'guwahati'],
  guwahati: ['kamrup metropolitan', 'guwahati'],
  'west tripura': ['west tripura', 'agartala'],
  agartala: ['west tripura', 'agartala'],
  'east khasi hills': ['east khasi hills', 'shillong'],
  shillong: ['east khasi hills', 'shillong'],
  khordha: ['khordha', 'bhubaneswar'],
  bhubaneswar: ['khordha', 'bhubaneswar'],
  ernakulam: ['ernakulam', 'kochi', 'cochin'],
  kochi: ['ernakulam', 'kochi'],
  'gautam buddha nagar': ['gautam buddha nagar', 'noida', 'greater noida'],
  noida: ['gautam buddha nagar', 'noida'],
  'dakshina kannada': ['dakshina kannada', 'mangalore', 'mangaluru'],
  mangalore: ['dakshina kannada', 'mangalore'],
  vellore: ['vellore', 'christian medical college'],
  chennai: ['chennai', 'madras'],
};

function expandTargetAliases(targetRaw: string): string[] {
  const norm = normalizeText(targetRaw);
  const loose = normalizeLoose(targetRaw);
  const set = new Set<string>([norm, loose]);

  // Special disambiguation when numbers represent marital status or visa service IDs
  if (norm === '0') {
    set.add('0');
    set.add('married');
  } else if (norm === '1') {
    set.add('1');
    set.add('single');
    set.add('unmarried');
    set.add('tourist visa');
    set.add('tourist');
  } else if (norm === '2') {
    set.add('2');
    set.add('divorced');
    set.add('entry visa');
  } else if (norm === '3') {
    set.add('3');
    set.add('widow');
    set.add('widower');
    set.add('business visa');
    set.add('business');
  } else if (norm === '4') {
    set.add('4');
    set.add('separated');
    set.add('employment visa');
    set.add('employment');
  } else {
    for (const key of [norm, loose]) {
      const aliases = VALUE_ALIASES[key];
      if (aliases) {
        for (const a of aliases) {
          set.add(normalizeText(a));
          set.add(normalizeLoose(a));
        }
      }
    }
  }

  if (loose.startsWith('bangladesh ')) {
    set.add(loose.replace(/^bangladesh\s+/, '').trim());
  }

  return Array.from(set).filter(Boolean);
}

function isElementActuallyVisible(el: HTMLElement): boolean {
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.documentElement) {
    const st = window.getComputedStyle(cur);
    if (st.display === 'none' || st.visibility === 'hidden') return false;
    cur = cur.parentElement;
  }
  return true;
}

function findChosenSibling(selectEl: HTMLSelectElement): HTMLElement | null {
  if (selectEl.id) {
    try {
      const byId = document.querySelector<HTMLElement>(
        `#${CSS.escape(selectEl.id)}_chosen`
      );
      if (byId) return byId;
    } catch {
      // ignore invalid CSS escape
    }
  }
  if (selectEl.nextElementSibling?.classList.contains('chosen-container')) {
    return selectEl.nextElementSibling as HTMLElement;
  }
  return null;
}

function isSelectOrChosenVisible(selectEl: HTMLSelectElement): boolean {
  if (!selectEl.disabled && isElementActuallyVisible(selectEl)) return true;
  const chosen = findChosenSibling(selectEl);
  return Boolean(chosen && isElementActuallyVisible(chosen));
}

function isElementInteractable(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if ('disabled' in el && (el as HTMLInputElement).disabled) return false;
  return isElementActuallyVisible(el);
}

export function findElement(selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    try {
      const nodes = Array.from(document.querySelectorAll(selector));
      const visible = nodes.find((n) => isElementInteractable(n));
      if (visible) return visible;
      const first = nodes[0];
      if (first instanceof HTMLElement) return first;
    } catch {
      // Ignore malformed selector
    }
  }
  return null;
}

export function findAllElements(selectors: string[]): HTMLElement[] {
  for (const selector of selectors) {
    try {
      const nodes = Array.from(document.querySelectorAll(selector)).filter(
        (n): n is HTMLElement => n instanceof HTMLElement
      );
      if (nodes.length > 0) return nodes;
    } catch {
      // Ignore malformed selector
    }
  }
  return [];
}

/**
 * Robust contextual locator for Business Visa Indian Company fields if portal IDs vary.
 */
export function findContextualBusinessField(fieldKey: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  // Locate the Business Visa section container or table if present
  const headers = Array.from(
    document.querySelectorAll('th, td, legend, h3, h4, h5, b, strong, span, p')
  );
  const businessHeader = headers.find((el) =>
    /required detail of\s*business|details of\s*business|company in india|visited\s*\/?\s*firm/i.test(
      el.textContent || ''
    )
  );

  const searchRoot: Element =
    businessHeader?.closest('table, fieldset, form, div.row, div.section') ??
    document.body;

  const candidateLabels = Array.from(
    searchRoot.querySelectorAll('label, td, th, span')
  );

  for (const labelEl of candidateLabels) {
    const text = (labelEl.textContent || '').trim().toLowerCase();
    if (!text || text.length > 80) continue;

    let isMatch = false;
    if (fieldKey === 'business_company_ind') {
      isMatch =
        /name of (?:the )?company|company in india|name of firm|organization in india/i.test(
          text
        );
    } else if (businessHeader || searchRoot !== document.body) {
      if (fieldKey === 'business_address_ind' && /address|street/i.test(text)) {
        isMatch = true;
      }
      if (fieldKey === 'business_phone_ind' && /phone|mobile|tel/i.test(text)) {
        isMatch = true;
      }
      if (fieldKey === 'business_email_ind' && /e-?mail/i.test(text)) {
        isMatch = true;
      }
    }

    if (!isMatch) continue;

    // Check for "for" attribute on <label>
    if (labelEl instanceof HTMLLabelElement && labelEl.htmlFor) {
      const target = document.getElementById(labelEl.htmlFor);
      if (target && isElementInteractable(target)) return target;
    }

    // Check for nested input/textarea
    const nested = labelEl.querySelector('input:not([type="hidden"]), textarea');
    if (nested instanceof HTMLElement && isElementInteractable(nested)) {
      return nested;
    }

    // Check next sibling element or parent's next sibling td
    let next = labelEl.nextElementSibling;
    if (next) {
      const input = next.matches('input:not([type="hidden"]), textarea')
        ? next
        : next.querySelector('input:not([type="hidden"]), textarea');
      if (input instanceof HTMLElement && isElementInteractable(input)) {
        return input;
      }
    }

    // If inside a table row (tr), look for input/textarea in the row
    const tr = labelEl.closest('tr');
    if (tr) {
      const inputsInRow = Array.from(
        tr.querySelectorAll('input:not([type="hidden"]), textarea')
      ).filter((n): n is HTMLElement => isElementInteractable(n));
      if (inputsInRow.length > 0) {
        return inputsInRow[0];
      }
    }
  }

  return null;
}

/**
 * Universal contextual field locator using text labels or table headers.
 */
export function findContextualField(regex: RegExp): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  const candidateLabels = Array.from(
    document.querySelectorAll(
      'label, td, th, span, p, div.form-label, div[class*="col-"]'
    )
  );

  for (const labelEl of candidateLabels) {
    const text = (labelEl.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 95) continue;

    if (!regex.test(text)) continue;

    // Skip outer container if a tighter child label matches the same regex
    const childMatches = Array.from(
      labelEl.querySelectorAll('label, span, p, div')
    ).some((child) => {
      const childText = (child.textContent || '').replace(/\s+/g, ' ').trim();
      return childText.length > 0 && childText.length <= 95 && regex.test(childText);
    });
    if (childMatches) continue;

    // Check for "for" attribute on <label>
    if (labelEl instanceof HTMLLabelElement && labelEl.htmlFor) {
      const target = document.getElementById(labelEl.htmlFor);
      if (target && isElementInteractable(target)) return target;
    }

    // Check for nested input/textarea/select
    const nested = labelEl.querySelector('input:not([type="hidden"]), textarea, select');
    if (nested instanceof HTMLElement && isElementInteractable(nested)) {
      return nested;
    }

    // Check next sibling element
    let next = labelEl.nextElementSibling;
    if (next) {
      const input = next.matches('input:not([type="hidden"]), textarea, select')
        ? next
        : next.querySelector('input:not([type="hidden"]), textarea, select');
      if (input instanceof HTMLElement && isElementInteractable(input)) {
        return input;
      }
    }

    // Check parent row container (.row / .form-group / tr)
    const row = labelEl.closest('tr, .form-group, .row');
    if (row) {
      const inputsInRow = Array.from(
        row.querySelectorAll('input:not([type="hidden"]), textarea, select')
      ).filter((n): n is HTMLElement => isElementInteractable(n));
      if (inputsInRow.length > 0) {
        return inputsInRow[0];
      }
    }
  }

  return null;
}

/**
 * Label patterns for the visa-type specific "#visa_serreq_id_*" inputs on Step 4.
 * The printed label decides which box is which; numeric IDs are only a fallback.
 */
const SERVICE_FIELD_LABELS: Record<string, RegExp> = {
  medical_cert_no: /^medical certificate/,
  hsptNameMsn: /^residence hospital name/,
  hsptAddMsn: /^residence (?:hospital )?address/,
  docNameMsn: /^residence doctor/,
  phMsn: /^residence (?:hospital )?phone/,
  emailMsn: /^residence (?:hospital )?e-?mail/,
  hsptNameInd: /^hospital name/,
  hsptAddInd: /^(?:hospital )?address/,
  docNameInd: /^doctor/,
  phInd: /^(?:hospital )?phone/,
  emailInd: /^(?:hospital )?e-?mail/,
  illness: /^nature of illness/,
};

function readServiceFieldLabel(el: HTMLElement): string {
  const clean = (text: string | null | undefined): string =>
    (text ?? '').replace(/[*:]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

  const own = el.id
    ? clean(document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent)
    : '';
  if (own) return own;

  // Nearest text before the input: previous siblings, then the parent's, etc.
  let node: HTMLElement | null = el;
  for (let depth = 0; node && depth < 4; depth += 1) {
    for (let prev = node.previousElementSibling; prev; prev = prev.previousElementSibling) {
      if (prev.querySelector('input:not([type="hidden"]), select, textarea')) break;
      const text = clean(prev.textContent);
      if (text) return text.slice(0, 120);
    }
    if (node.matches('tr, .row, .form-group')) break;
    node = node.parentElement;
  }
  return '';
}

/**
 * Finds a visa-type specific input. `undefined` = the page has no such inputs (use
 * normal selectors); `null` = it has them, but none is this field, so skip it.
 */
function findServiceField(config: FieldSelectorConfig): HTMLElement | null | undefined {
  const wanted = SERVICE_FIELD_LABELS[config.fieldKey];
  if (!wanted) return undefined;
  const inputs = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[id^="visa_serreq_id_"], [name^="visa_serreq_id_"]'
    )
  ).filter((el) => el.matches('input:not([type="hidden"]), textarea, select'));
  if (inputs.length === 0) return undefined;

  const labelled = inputs.find((el) => wanted.test(readServiceFieldLabel(el)));
  if (labelled) return labelled;

  // Trust the numeric ID only when nothing on the page says it is another field
  const byId = inputs.find((el) => config.selectors.some((s) => el.matches(s)));
  return byId && !readServiceFieldLabel(byId) ? byId : null;
}

const DEPENDENT_BLOCK: Array<[string, RegExp]> = [
  ['dependent_applicationid', /^application id/],
  ['dependent_pptno', /^passport no/],
  ['dependent_nationality', /^nationality/],
  ['dependent_dob', /^date of birth/],
  ['dependent_name', /^name$/],
];

/**
 * Medical attendant (M2) patient box: Name, Date of Birth, Nationality, Passport No,
 * Application Id. Those labels repeat elsewhere on the page ("Name" is also a reference
 * field), so they only count as one consecutive block ending in "Application Id".
 */
function findDependentField(fieldKey: string): HTMLElement | null {
  if (!DEPENDENT_BLOCK.some(([key]) => key === fieldKey)) return null;
  const controls = Array.from(
    document.querySelectorAll<HTMLElement>('input, select, textarea')
  ).filter(
    (el) =>
      !el.matches('[type="hidden"], [type="radio"], [type="checkbox"], [type="button"], [type="submit"], [type="image"]') &&
      (el instanceof HTMLSelectElement ? isSelectOrChosenVisible(el) : isElementInteractable(el))
  );
  const labels = controls.map(readServiceFieldLabel);

  for (let end = DEPENDENT_BLOCK.length - 1; end < controls.length; end += 1) {
    if (!DEPENDENT_BLOCK.every(([, label], i) => label.test(labels[end - i]))) continue;
    return controls[end - DEPENDENT_BLOCK.findIndex(([key]) => key === fieldKey)];
  }
  return null;
}

/**
 * Finds the radio group that comes right after a printed question, in reading order,
 * so it works whatever the inputs are called and however the page is laid out.
 */
function findRadioGroupByQuestion(question: RegExp): HTMLInputElement[] {
  const matches = (el: Element): boolean =>
    question.test((el.textContent ?? '').replace(/\s+/g, ' '));
  const questionEl = Array.from(document.body.querySelectorAll('*')).find(
    (el) =>
      !el.matches('script, style, option') &&
      matches(el) &&
      !Array.from(el.children).some(matches)
  );
  if (!questionEl) return [];

  const radios = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[type="radio"]')
  );
  const start = radios.findIndex(
    (r) =>
      questionEl.contains(r) ||
      Boolean(questionEl.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING)
  );
  if (start < 0) return [];
  const first = radios[start];
  return first.name ? radios.filter((r) => r.name === first.name) : radios.slice(start, start + 2);
}

/** Short description of the page's radio buttons, shown when a question can't be answered. */
function describeRadios(): string {
  const found = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    (r) => `${r.name || '?'}#${r.id || '?'}=${r.value}`
  );
  return found.length > 0 ? found.slice(0, 12).join(', ') : 'none';
}

/**
 * "Specify below occupation details of": the dropdown offering Father / Mother / Spouse
 * that the portal reveals for HOUSE WIFE and similar occupations.
 */
function findOccupationOfSelect(requireLabel: boolean): HTMLSelectElement | null {
  const candidates = Array.from(document.querySelectorAll('select')).filter((select) => {
    const labels = Array.from(select.options, (o) => normalizeText(o.text));
    const relations = ['father', 'mother', 'spouse'].filter((rel) =>
      labels.some((label) => new RegExp(`\\b${rel}\\b`).test(label))
    );
    return isSelectOrChosenVisible(select) && relations.length >= 2;
  });
  const labelled = findContextualField(/occupation details of/i);
  return (
    candidates.find((select) => select === labelled) ??
    (requireLabel ? null : (candidates[0] ?? null))
  );
}

/** Option text next to a radio ("Yes" / "No"), from its label or the following text. */
function readRadioOptionText(radio: HTMLInputElement): string {
  const label =
    (radio.id && document.querySelector(`label[for="${CSS.escape(radio.id)}"]`)) ||
    radio.closest('label');
  return normalizeText(label?.textContent || radio.nextSibling?.textContent || '');
}

function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string
): void {
  if (el instanceof HTMLSelectElement) {
    const descriptor = Object.getOwnPropertyDescriptor(
      window.HTMLSelectElement.prototype,
      'value'
    );
    if (descriptor?.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    return;
  }

  if (el instanceof HTMLTextAreaElement) {
    const descriptor = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      'value'
    );
    if (descriptor?.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    return;
  }

  const descriptor = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  );
  if (descriptor?.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
}

function dispatchFormEvents(
  el: HTMLElement,
  events: Array<'focus' | 'click' | 'input' | 'change' | 'blur'>
): void {
  for (const eventName of events) {
    if (eventName === 'focus') {
      el.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
    } else if (eventName === 'blur') {
      el.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    } else if (eventName === 'click') {
      el.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      );
    } else {
      el.dispatchEvent(
        new Event(eventName, { bubbles: true, cancelable: true })
      );
    }
  }
}

function flashIndicator(el: HTMLElement, color = 'rgba(59, 130, 246, 0.85)'): void {
  const prevTransition = el.style.transition;
  const prevBoxShadow = el.style.boxShadow;
  el.style.transition = 'box-shadow 0.25s ease';
  el.style.boxShadow = `0 0 0 2px ${color}`;
  window.setTimeout(() => {
    el.style.boxShadow = prevBoxShadow;
    el.style.transition = prevTransition;
  }, 1200);
}

function getFileInputDescriptorText(el: HTMLInputElement): string {
  const labelFor = el.id
    ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent ?? ''
    : '';
  const closestLabel = el.closest('label')?.textContent ?? '';
  const rowText = el.closest('tr, .row, .form-group')?.textContent ?? '';
  return [
    el.id,
    el.name,
    el.className,
    el.getAttribute('accept') ?? '',
    el.getAttribute('aria-label') ?? '',
    labelFor,
    closestLabel,
    rowText.slice(0, 120),
  ]
    .join(' ')
    .toLowerCase();
}

function isPdfOnlyFileInput(el: HTMLInputElement): boolean {
  const accept = (el.getAttribute('accept') ?? '').toLowerCase();
  const attrs = `${el.id} ${el.name}`.toLowerCase();
  if (accept.includes('pdf') && !accept.includes('image')) return true;
  if (
    /(^|[_\-.])(pdf|passport_pdf|document_pdf|medical_doc|visa_doc|letter)([_\-.]|$)/.test(
      attrs
    )
  ) {
    return true;
  }
  const labelFor = el.id
    ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent ?? ''
    : '';
  const hint = `${labelFor} ${el.closest('label')?.textContent ?? ''}`.toLowerCase();
  if (
    (hint.includes('pdf') ||
      hint.includes('medical letter') ||
      hint.includes('supporting document')) &&
    !hint.includes('photo') &&
    !hint.includes('picture')
  ) {
    return true;
  }
  return false;
}

function isLikelyPhotoFileInput(el: HTMLInputElement): boolean {
  if (el.type.toLowerCase() !== 'file' || el.disabled) return false;
  if (isPdfOnlyFileInput(el)) return false;
  const desc = getFileInputDescriptorText(el);
  return (
    desc.includes('photo') ||
    desc.includes('image/') ||
    desc.includes('.jpg') ||
    desc.includes('.jpeg') ||
    desc.includes('picture') ||
    desc.includes('photograph') ||
    desc.includes('passport size') ||
    /\bimg\b|\bimage\b/.test(desc)
  );
}

export function findPhotoUploadInput(
  customSelectors?: CustomSelectorsMap,
  allowSingleFallback = false
): HTMLInputElement | null {
  if (typeof document === 'undefined') return null;

  const customSel = customSelectors?.photo?.selector?.trim();
  if (customSel) {
    try {
      const customEl = document.querySelector(customSel);
      if (
        customEl instanceof HTMLInputElement &&
        customEl.type.toLowerCase() === 'file' &&
        !customEl.disabled
      ) {
        return customEl;
      }
    } catch {
      // ignore invalid custom selector
    }
  }

  for (const selector of FORM_SELECTORS.photoUpload.fields.photo.selectors) {
    try {
      const candidates = Array.from(document.querySelectorAll(selector)).filter(
        (n): n is HTMLInputElement =>
          n instanceof HTMLInputElement &&
          n.type.toLowerCase() === 'file' &&
          !n.disabled &&
          !isPdfOnlyFileInput(n)
      );
      const visible = candidates.find((n) => isElementInteractable(n));
      if (visible) return visible;
      if (candidates[0]) return candidates[0];
    } catch {
      // ignore unsupported selector syntax
    }
  }

  const allFileInputs = Array.from(
    document.querySelectorAll('input[type="file"]')
  ).filter(
    (n): n is HTMLInputElement =>
      n instanceof HTMLInputElement && !n.disabled && !isPdfOnlyFileInput(n)
  );

  const likelyVisible = allFileInputs.find(
    (el) => isElementInteractable(el) && isLikelyPhotoFileInput(el)
  );
  if (likelyVisible) return likelyVisible;

  const likelyAny = allFileInputs.find((el) => isLikelyPhotoFileInput(el));
  if (likelyAny) return likelyAny;

  if (allowSingleFallback) {
    const visibleNonPdf = allFileInputs.filter((el) => isElementInteractable(el));
    if (visibleNonPdf.length === 1) return visibleNonPdf[0];
    if (allFileInputs.length === 1) return allFileInputs[0];
  }

  return null;
}

async function normalizePhotoDataUrlForPortal(
  photoDataUrl: string
): Promise<string> {
  return ensureSquarePortalPhotoDataUrl(photoDataUrl);
}

export async function dataUrlToPortalPhotoFile(
  photoDataUrl: string,
  applicantName?: string
): Promise<File> {
  const normalizedDataUrl = await normalizePhotoDataUrlForPortal(photoDataUrl);
  const decoded = decodeBase64DataUrl(normalizedDataUrl);
  if (!decoded) {
    throw new Error('Invalid applicant photo data format.');
  }

  const slug = (applicantName ?? 'applicant')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const fileName = `${slug || 'applicant'}_photo.jpg`;

  const buf = new ArrayBuffer(decoded.bytes.byteLength);
  new Uint8Array(buf).set(decoded.bytes);

  return new File([buf], fileName, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
}

export function highlightSelectorOnPage(selector: string): boolean {
  try {
    const el = document.querySelector(selector);
    if (!(el instanceof HTMLElement)) return false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    flashIndicator(el, 'rgba(59, 130, 246, 0.95)');
    return true;
  } catch {
    return false;
  }
}

const DATE_MONTHS: Record<string, string> = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

function formatDateForElement(el: HTMLInputElement, rawDate: string): string {
  let trimmed = rawDate.trim();
  const textMonth = trimmed.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{4})$/);
  if (textMonth) {
    const [, d, mon, y] = textMonth;
    const mNum = DATE_MONTHS[mon.toUpperCase()];
    if (mNum) {
      trimmed = `${d.padStart(2, '0')}/${mNum}/${y}`;
    }
  }
  if (el.type === 'date') {
    const dmy = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    }
  }
  return trimmed;
}

function resolveSelectOptionValue(
  selectEl: HTMLSelectElement,
  targetRaw: string
): string | null {
  const normTarget = normalizeText(targetRaw);
  const looseTarget = normalizeLoose(targetRaw);
  const candidates = expandTargetAliases(targetRaw);
  if (candidates.length === 0) return null;

  const options = Array.from(selectEl.options);

  // 1. Exact value match (ignoring placeholder labels like "--Select--")
  const exactVal = options.find(
    (opt) => opt.value === targetRaw && !isPlaceholderLabel(opt.text)
  );
  if (exactVal) return exactVal.value;

  // 2. Exact normalized value or label match BEFORE alias expansion
  // (e.g., ensures "NEW DELHI" matches District "NEW DELHI" instead of State alias "DELHI")
  const directMatch = options.find(
    (opt) =>
      !isPlaceholderLabel(opt.text) &&
      (normalizeText(opt.value) === normTarget ||
        normalizeLoose(opt.value) === looseTarget ||
        normalizeText(opt.text) === normTarget ||
        normalizeLoose(opt.text) === looseTarget)
  );
  if (directMatch) return directMatch.value;

  // Same words, different spacing ("HOUSE WIFE" on the Webfile vs "HOUSEWIFE" on the page)
  const compactTarget = looseTarget.replace(/ /g, '');
  const spacingMatch =
    compactTarget.length >= 4
      ? options.find(
          (opt) =>
            !isPlaceholderLabel(opt.text) &&
            normalizeLoose(opt.text).replace(/ /g, '') === compactTarget
        )
      : undefined;
  if (spacingMatch) return spacingMatch.value;

  // 3. Alias value match
  for (const cand of candidates) {
    const ciVal = options.find(
      (opt) =>
        !isPlaceholderLabel(opt.text) &&
        (normalizeText(opt.value) === cand || normalizeLoose(opt.value) === cand)
    );
    if (ciVal) return ciVal.value;
  }

  // 4. Exact normalized alias visible label match
  for (const cand of candidates) {
    const exactLabel = options.find(
      (opt) =>
        !isPlaceholderLabel(opt.text) &&
        (normalizeText(opt.text) === cand || normalizeLoose(opt.text) === cand)
    );
    if (exactLabel) return exactLabel.value;
  }

  // 5. Partial normalized visible label match
  for (const cand of candidates) {
    if (cand.length < 2) continue;
    const partial = options.filter((opt) => {
      const val = normalizeLoose(opt.value);
      const label = normalizeLoose(opt.text);
      if (!val || val === '-1' || isPlaceholderLabel(opt.text)) {
        return false;
      }
      return label.includes(cand) || cand.includes(label);
    });
    if (partial.length > 0) {
      return partial[0].value;
    }
  }

  return null;
}

export interface DependentSelectSnapshot {
  hadParentChange: boolean;
  prevCount: number;
  prevSecondOption: HTMLOptionElement | null;
}

export async function waitForSelectOptions(
  selectors: string[],
  maxWaitMs = 5000,
  snapshot?: DependentSelectSnapshot
): Promise<HTMLSelectElement | null> {
  const initial = findElement(selectors);

  // If a parent <select> (e.g. #visa_country_code, #mission_code, #nationality_code, #pos_state_id1)
  // just changed on a portal that reveals or populates child dropdowns via AJAX,
  // wait until the child <select> exists, is visible (or Chosen-visible), and its options are ready.
  if (snapshot?.hadParentChange) {
    const started = Date.now();
    const pollInterval = 60;
    const prepopulatedMaxWait = Math.min(maxWaitMs, 900);

    while (Date.now() - started < maxWaitMs) {
      const cur = findElement(selectors);
      if (cur instanceof HTMLSelectElement && isSelectOrChosenVisible(cur)) {
        const curSecond = cur.options[1] ?? null;
        const mutated =
          cur.options.length !== snapshot.prevCount ||
          (snapshot.prevSecondOption !== null &&
            curSecond !== snapshot.prevSecondOption);

        if (snapshot.prevCount <= 1) {
          if (cur.options.length > 1) {
            await sleep(40);
            return cur;
          }
        } else {
          if (mutated && cur.options.length > 1) {
            await sleep(40);
            return cur;
          }
          if (!mutated && Date.now() - started >= prepopulatedMaxWait) {
            return cur;
          }
        }
      }

      await sleep(pollInterval);
    }

    const afterPoll = findElement(selectors);
    return afterPoll instanceof HTMLSelectElement ? afterPoll : null;
  }

  if (
    initial instanceof HTMLSelectElement &&
    isSelectOrChosenVisible(initial) &&
    initial.options.length > 1
  ) {
    return initial;
  }
  const effectiveMaxWait = initial ? maxWaitMs : Math.min(600, maxWaitMs);

  const started = Date.now();
  while (Date.now() - started < effectiveMaxWait) {
    const el = findElement(selectors);
    if (
      el instanceof HTMLSelectElement &&
      isSelectOrChosenVisible(el) &&
      el.options.length > 1
    ) {
      return el;
    }
    await sleep(100);
  }
  const finalEl = findElement(selectors);
  return finalEl instanceof HTMLSelectElement ? finalEl : null;
}

function normalizeYesNoState(raw: string | boolean | undefined): 'YES' | 'NO' | '' {
  if (typeof raw === 'boolean') return raw ? 'YES' : 'NO';
  if (typeof raw !== 'string') return '';
  const v = normalizeText(raw);
  if (v === 'yes' || v === 'y' || v === 'true' || v === '1' || v === 'on') {
    return 'YES';
  }
  if (v === 'no' || v === 'n' || v === 'false' || v === '0' || v === 'off') {
    return 'NO';
  }
  return '';
}

/**
 * BGD Webfile phone numbers are commonly printed as `017XXXXXXXX`.
 * The Indian Visa portal Mobile No. field expects the same number without
 * the leading trunk `0` (e.g. `17XXXXXXXX`), so strip only that prefix and
 * never touch international `+880...` numbers.
 */
function stripMobileTrunkZero(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const compact = trimmed.replace(/[^\d+]/g, '');
  if (/^0\d+$/.test(compact)) {
    return compact.replace(/^0+/, '');
  }
  return trimmed;
}

/**
 * Fills the Visiting India for / Purpose dropdown supporting both native <select>
 * and Harvest Chosen jQuery plugin container (<ul class="chosen-results">).
 */
export async function fillVisitingPurpose(
  purposeQuery: string | number,
  fallbackText?: string
): Promise<{ success: boolean; label: string; reason?: string }> {
  const purposeOpt = findVisitingPurpose(purposeQuery);
  const targetIndex = purposeOpt
    ? purposeOpt.index
    : typeof purposeQuery === 'number'
    ? purposeQuery
    : -1;
  const targetText = purposeOpt
    ? purposeOpt.fullText
    : fallbackText || String(purposeQuery);
  const targetCode = purposeOpt ? purposeOpt.code : '';

  const customSelectors = await getCustomSelectors();
  const purposeCandidateSelectors = resolveSelectorsWithCustom(
    FORM_SELECTORS.step1.fields.purpose,
    customSelectors
  );

  const resolvePurposeElements = (): {
    selectEl: HTMLSelectElement | null;
    chosenContainer: HTMLElement | null;
  } => {
    let selectEl: HTMLSelectElement | null = null;
    const foundEl = findElement(purposeCandidateSelectors);
    if (foundEl instanceof HTMLSelectElement) {
      selectEl = foundEl;
    } else {
      const allSelects = Array.from(document.querySelectorAll('select'));
      selectEl =
        allSelects.find(
          (s) =>
            s.id.toLowerCase().includes('purpose') ||
            s.name.toLowerCase().includes('purpose') ||
            s.className.toLowerCase().includes('chosen') ||
            s.id.toLowerCase().includes('sub_type')
        ) ?? null;
    }

    let chosenContainer: HTMLElement | null = selectEl
      ? findChosenSibling(selectEl)
      : null;
    if (!chosenContainer) {
      chosenContainer = document.querySelector<HTMLElement>('.chosen-container');
    }
    return { selectEl, chosenContainer };
  };

  // Wait up to 3500ms if "Visiting India for" is initially hidden until Nationality is selected
  let { selectEl, chosenContainer } = resolvePurposeElements();
  const waitStarted = Date.now();
  while (Date.now() - waitStarted < 3500) {
    const visibleSelect = selectEl && isSelectOrChosenVisible(selectEl);
    const visibleChosen = chosenContainer && isElementActuallyVisible(chosenContainer);
    const hasSelectOpts = Boolean(selectEl && selectEl.options.length > 1);
    const hasChosenItems = Boolean(
      chosenContainer &&
        chosenContainer.querySelectorAll('.chosen-results li').length > 1
    );
    if ((visibleSelect || visibleChosen) && (hasSelectOpts || hasChosenItems)) {
      break;
    }
    await sleep(80);
    ({ selectEl, chosenContainer } = resolvePurposeElements());
  }

  let filledChosen = false;
  let filledSelect = false;

  // 3. Update Chosen UI if container exists
  if (chosenContainer && isElementActuallyVisible(chosenContainer)) {
    let listItems = Array.from(
      chosenContainer.querySelectorAll<HTMLElement>('.chosen-results li')
    );

    // Harvest Chosen lazy-builds .chosen-results on first open; trigger open if empty
    if (listItems.length <= 1) {
      const toggle =
        chosenContainer.querySelector<HTMLElement>('.chosen-single') ??
        chosenContainer;
      toggle.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      );
      toggle.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, cancelable: true })
      );
      toggle.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      );
      await sleep(80);
      listItems = Array.from(
        chosenContainer.querySelectorAll<HTMLElement>('.chosen-results li')
      );
    }

    let matchedLi: HTMLElement | null = null;

    // Match by exact code first (e.g. "(T1)"), then text; position only when no code is known
    if (targetCode) {
      matchedLi =
        listItems.find((li) => hasPurposeCode(li.textContent ?? '', targetCode)) ?? null;
    }

    if (!matchedLi && targetText) {
      const normTarget = normalizeLoose(targetText);
      matchedLi =
        listItems.find((li) => {
          const normLi = normalizeLoose(li.textContent ?? '');
          return (
            normLi.length > 0 &&
            (normLi.includes(normTarget) || normTarget.includes(normLi))
          );
        }) ?? null;
    }

    if (!matchedLi && !targetCode && targetIndex > 0) {
      matchedLi =
        listItems.find(
          (li) =>
            li.getAttribute('data-option-array-index') === String(targetIndex)
        ) ?? null;
    }

    if (matchedLi) {
      const span = chosenContainer.querySelector<HTMLElement>(
        '.chosen-single span'
      );
      if (span) {
        span.textContent = matchedLi.textContent?.trim() ?? targetText;
      }

      listItems.forEach((li) => li.classList.remove('result-selected'));
      matchedLi.classList.add('result-selected');

      // Dispatch Chosen's selection mouse events
      matchedLi.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      );
      matchedLi.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, cancelable: true })
      );
      matchedLi.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      );

      chosenContainer.classList.remove('chosen-with-drop', 'chosen-container-active');
      flashIndicator(chosenContainer, 'rgba(16, 185, 129, 0.85)');
      filledChosen = true;
    }
  }

  // 4. Update underlying <select> element
  if (selectEl) {
    let matchedOption: HTMLOptionElement | null = null;
    const options = Array.from(selectEl.options);

    if (targetCode) {
      matchedOption =
        options.find((o) => hasPurposeCode(o.text, targetCode)) ?? null;
    }

    if (!matchedOption && targetText) {
      matchedOption =
        options.find(
          (o) => normalizeLoose(o.text) === normalizeLoose(targetText)
        ) ||
        options.find((o) => {
          const optLoose = normalizeLoose(o.text);
          const targetLoose = normalizeLoose(targetText);
          return (
            optLoose.length > 0 &&
            (optLoose.includes(targetLoose) || targetLoose.includes(optLoose))
          );
        }) ||
        null;
    }

    if (!matchedOption && !targetCode && targetIndex > 0 && selectEl.options[targetIndex]) {
      matchedOption = selectEl.options[targetIndex];
    }

    if (matchedOption) {
      matchedOption.selected = true;
      selectEl.selectedIndex = matchedOption.index;
      setNativeValue(selectEl, matchedOption.value);
      dispatchFormEvents(selectEl, ['focus', 'input', 'change', 'blur']);
      selectEl.dispatchEvent(new Event('chosen:updated', { bubbles: true }));
      flashIndicator(selectEl, 'rgba(16, 185, 129, 0.85)');
      filledSelect = true;
    }
  }

  if (filledChosen || filledSelect) {
    return { success: true, label: targetText };
  }

  return {
    success: false,
    label: targetText,
    reason: 'Neither purpose <select> nor Chosen dropdown found on page.',
  };
}

export async function fillSingleField(
  config: FieldSelectorConfig,
  rawValue: string | boolean | undefined,
  customSelectors?: CustomSelectorsMap,
  fileNameHint?: string
): Promise<FillFieldOutcome> {
  if (rawValue === undefined || rawValue === null) {
    return { label: config.label, status: 'skipped', reason: 'Empty value' };
  }

  if (typeof rawValue === 'string' && rawValue.trim() === '') {
    return { label: config.label, status: 'skipped', reason: 'Blank string' };
  }

  const candidateSelectors = resolveSelectorsWithCustom(config, customSelectors);

  try {
    // Handle <input type="file"> photo auto-upload
    if (config.type === 'file') {
      const fileInput = findPhotoUploadInput(
        customSelectors,
        detectCurrentStep() === 'photo_upload'
      );
      if (!fileInput) {
        return { label: config.label, status: 'not_found' };
      }
      if (typeof rawValue !== 'string' || !rawValue.startsWith('data:image/')) {
        return {
          label: config.label,
          status: 'error',
          reason: 'Saved applicant photo must be a valid image.',
        };
      }

      const portalFile = await dataUrlToPortalPhotoFile(rawValue, fileNameHint);
      if (typeof DataTransfer === 'undefined') {
        return {
          label: config.label,
          status: 'error',
          reason: 'Browser DataTransfer API is unavailable for file upload.',
        };
      }

      const dt = new DataTransfer();
      dt.items.add(portalFile);
      dispatchFormEvents(fileInput, ['focus']);
      fileInput.files = dt.files;
      dispatchFormEvents(fileInput, ['input', 'change', 'blur']);
      flashIndicator(fileInput, 'rgba(16, 185, 129, 0.85)');

      if (config.waitAfterMs && config.waitAfterMs > 0) {
        await sleep(config.waitAfterMs);
      }
      return { label: config.label, status: 'filled' };
    }

    // Handle radio groups
    if (config.type === 'radio') {
      const elements = findAllElements(candidateSelectors);
      let radios = elements.filter(
        (el): el is HTMLInputElement =>
          el instanceof HTMLInputElement && el.type.toLowerCase() === 'radio'
      );
      if (radios.length === 0 && config.fieldKey === 'other_passport') {
        radios = findRadioGroupByQuestion(/any other (?:valid )?passport/i);
      }

      if (radios.length > 0) {
        const desiredString =
          typeof rawValue === 'boolean' && config.booleanValues
            ? rawValue
              ? config.booleanValues.trueValue
              : config.booleanValues.falseValue
            : String(rawValue);

        const desiredNorm = normalizeText(desiredString);
        const byValue = radios.find((r) => normalizeText(r.value) === desiredNorm);
        let matched = byValue ?? radios.find((radio) => {
          const valNorm = normalizeText(radio.value);
          if (valNorm === desiredNorm) return true;
          const parentText =
            readRadioOptionText(radio) ||
            normalizeText(radio.parentElement?.textContent ?? '');
          if (parentText === desiredNorm) return true;
          if (desiredNorm === 'y' || desiredNorm === 'yes' || desiredNorm === 'true') {
            return (
              valNorm === 'y' ||
              valNorm === 'yes' ||
              valNorm === '1' ||
              valNorm === 'true' ||
              parentText === 'yes'
            );
          }
          if (desiredNorm === 'n' || desiredNorm === 'no' || desiredNorm === 'false') {
            return (
              valNorm === 'n' ||
              valNorm === 'no' ||
              valNorm === '0' ||
              valNorm === 'false' ||
              parentText === 'no'
            );
          }
          return false;
        });

        // The form prints "Yes" then "No", so position settles unreadable values
        if (config.fieldKey === 'other_passport' && !byValue && radios.length === 2) {
          const values = radios.map((r) => normalizeText(r.value));
          const readable = values.some((v) => /^(?:y|n|yes|no|true|false)$/.test(v));
          if (!readable) matched = radios[desiredNorm === 'yes' ? 0 : 1];
        }

        if (!matched) {
          return {
            label: config.label,
            status: 'error',
            reason: `No radio option matched "${desiredString}"`,
          };
        }

        if (!matched.checked) {
          dispatchFormEvents(matched, ['focus']);
          matched.click();
          if (!matched.checked) {
            matched.checked = true;
          }
          dispatchFormEvents(matched, ['input', 'change', 'blur']);
          flashIndicator(matched, 'rgba(16, 185, 129, 0.85)');

          if (config.waitAfterMs && config.waitAfterMs > 0) {
            await sleep(config.waitAfterMs);
          }
          // Some page scripts clear the choice while reacting to the click
          if (!matched.checked && matched.isConnected) {
            matched.checked = true;
          }
        } else {
          flashIndicator(matched, 'rgba(16, 185, 129, 0.85)');
        }
        return { label: config.label, status: 'filled' };
      }
      if (config.fieldKey === 'other_passport') {
        return {
          label: config.label,
          status: 'error',
          reason: `Yes/No buttons not found. Radios on page: ${describeRadios()}`,
        };
      }
    }

    const hasCustomSelector = Boolean(customSelectors?.[config.fieldKey]?.selector?.trim());
    const serviceField = hasCustomSelector ? undefined : findServiceField(config);
    let el =
      (hasCustomSelector ? null : findDependentField(config.fieldKey)) ??
      (serviceField === undefined ? findElement(candidateSelectors) : serviceField);
    if (config.fieldKey === 'occ_flag') {
      // Revealed by the portal only after some occupations (e.g. HOUSE WIFE) are chosen
      const started = Date.now();
      while (Date.now() - started < 2500) {
        el = findElement(candidateSelectors);
        if (!(el instanceof HTMLSelectElement && isSelectOrChosenVisible(el))) {
          // Give the labelled dropdown time to appear before accepting an unlabelled one
          el = findOccupationOfSelect(Date.now() - started < 1500);
        }
        if (el) break;
        await sleep(100);
      }
    }
    if (!el && config.fieldKey.startsWith('business_')) {
      el = findContextualBusinessField(config.fieldKey);
    }
    // Contextual lookups for Step 1 Registration fields
    if (!el && config.fieldKey === 'visa_country_code') {
      el = findContextualField(/country\s*\/?\s*region\s+you\s+are\s+applying|country\s+applying\s+from/i);
    }
    if (!el && config.fieldKey === 'mission_code') {
      el = findContextualField(/indian\s+mission\s*\/?\s*office|indian\s+mission/i);
    }
    if (!el && config.fieldKey === 'nationality_code') {
      el = findContextualField(/nationality\s*\/?\s*region|\bnationality\b/i);
    }
    if (!el && config.fieldKey === 'dob') {
      el = findContextualField(/date\s+of\s+birth/i);
    }
    if (!el && config.fieldKey === 'email_id') {
      el = findContextualField(/^email\s*id\b/i);
    }
    if (!el && config.fieldKey === 'email_re') {
      el = findContextualField(/re-?enter\s*email/i);
    }
    if (!el && config.fieldKey === 'jouryney_id') {
      el = findContextualField(/expected\s+date\s+of\s+arrival|expected\s+date\s+of\s+journey/i);
    }
    if (!el && config.fieldKey === 'places_visited') {
      el = findContextualField(/places? (?:likely )?to (?:be )?visit/i);
    }
    if (!el && config.fieldKey === 'country_visited') {
      el = findContextualField(/countries visited.*10 years|countries.*visited/i);
    }
    if (!el && config.fieldKey === 'nameofsponsor_ind') {
      el = findContextualField(/reference\s+(?:name\s+)?in\s+india|name of reference in india|sponsor.*india/i);
    }
    if (!el && config.fieldKey === 'add1ofsponsor_ind') {
      el = findContextualField(/reference\s+address\s+in\s+india|address.*reference.*india/i);
    }
    if (!el && config.fieldKey === 'phoneofsponsor_ind') {
      el = findContextualField(/reference\s+phone\s+in\s+india|phone.*reference.*india/i);
    }
    if (!el && config.fieldKey === 'nameofsponsor_msn') {
      el = findContextualField(/reference\s+(?:name\s+)?in\s+(?:bangladesh|home)|name of reference in (?:bangladesh|home)/i);
    }
    if (!el && config.fieldKey === 'add1ofsponsor_msn') {
      el = findContextualField(/reference\s+address\s+in\s+(?:bangladesh|home)|address.*reference.*(?:bangladesh|home)/i);
    }
    if (!el && config.fieldKey === 'phoneofsponsor_msn') {
      el = findContextualField(/reference\s+phone\s+in\s+(?:bangladesh|home)|phone.*reference.*(?:bangladesh|home)/i);
    }
    // Contextual lookups for Present Address
    if (!el && config.fieldKey === 'pres_country') {
      el = findContextualField(/present.*country|country.*applying|country.*present/i);
    }
    if (!el && config.fieldKey === 'pres_add1') {
      el = findContextualField(/present.*(?:house|street|address\s*1|address\s*line\s*1)|house\s*no.*street/i);
    }
    if (!el && config.fieldKey === 'pres_add2') {
      el = findContextualField(/present.*(?:village|town|city|address\s*2|address\s*line\s*2)|village.*town.*city/i);
    }
    if (!el && config.fieldKey === 'state_name') {
      el = findContextualField(/state.*province.*district|province.*district|present.*state/i);
    }
    if (!el && config.fieldKey === 'pincode') {
      el = findContextualField(/postal.*zip|pin\s*code|zip\s*code/i);
    }
    if (!el && config.fieldKey === 'pres_phone') {
      el = findContextualField(/phone\s*no|telephone\s*no/i);
    }
    if (!el && config.fieldKey === 'mobile') {
      el = findContextualField(/mobile|cell\s*no/i);
    }
    // Contextual lookups for Permanent Address
    if (!el && config.fieldKey === 'perm_address1') {
      el = findContextualField(/permanent.*(?:house|street|address\s*1|address\s*line\s*1)/i);
    }
    if (!el && config.fieldKey === 'perm_address2') {
      el = findContextualField(/permanent.*(?:village|town|city|address\s*2|address\s*line\s*2)/i);
    }
    if (!el && config.fieldKey === 'perm_address3') {
      el = findContextualField(/permanent.*(?:state|district|province)/i);
    }
    // Contextual lookups for Father
    if (!el && config.fieldKey === 'fthrname') {
      el = findContextualField(/father'?s?\s+name/i);
    }
    if (!el && config.fieldKey === 'father_nationality') {
      el = findContextualField(/father'?s?\s+nationality/i);
    }
    if (!el && config.fieldKey === 'father_previous_nationality') {
      el = findContextualField(/father'?s?\s+prev(?:ious)?\.?\s*nationality/i);
    }
    if (!el && config.fieldKey === 'father_place_of_birth') {
      el = findContextualField(/father'?s?\s+place of birth/i);
    }
    if (!el && config.fieldKey === 'father_country_of_birth') {
      el = findContextualField(/father'?s?\s+country of birth/i);
    }
    // Contextual lookups for Mother
    if (!el && config.fieldKey === 'mother_name') {
      el = findContextualField(/mother'?s?\s+name/i);
    }
    if (!el && config.fieldKey === 'mother_nationality') {
      el = findContextualField(/mother'?s?\s+nationality/i);
    }
    if (!el && config.fieldKey === 'mother_previous_nationality') {
      el = findContextualField(/mother'?s?\s+prev(?:ious)?\.?\s*nationality/i);
    }
    if (!el && config.fieldKey === 'mother_place_of_birth') {
      el = findContextualField(/mother'?s?\s+place of birth/i);
    }
    if (!el && config.fieldKey === 'mother_country_of_birth') {
      el = findContextualField(/mother'?s?\s+country of birth/i);
    }
    // Contextual lookups for Marital Status & Spouse
    if (!el && config.fieldKey === 'marital_status') {
      el = findContextualField(/marital\s*status/i);
    }
    if (!el && config.fieldKey === 'spouse_name') {
      el = findContextualField(/spouse'?s?\s+name/i);
    }
    if (!el && config.fieldKey === 'spouse_nationality') {
      el = findContextualField(/spouse'?s?\s+nationality/i);
    }
    if (!el && config.fieldKey === 'spouse_previous_nationality') {
      el = findContextualField(/spouse'?s?\s+prev(?:ious)?\.?\s*nationality/i);
    }
    if (!el && config.fieldKey === 'spouse_place_of_birth') {
      el = findContextualField(/spouse'?s?\s+place of birth/i);
    }
    if (!el && config.fieldKey === 'spouse_country_of_birth') {
      el = findContextualField(/spouse'?s?\s+country of birth/i);
    }
    if (!el) {
      return { label: config.label, status: 'not_found' };
    }

    // Handle checkbox controls (or single radio button targeted via #flag1 / #flag2)
    if (
      config.type === 'checkbox' ||
      (el instanceof HTMLInputElement && el.type.toLowerCase() === 'checkbox')
    ) {
      if (el instanceof HTMLInputElement && el.type.toLowerCase() === 'radio') {
        const desiredTrue =
          typeof rawValue === 'boolean'
            ? rawValue
            : ['true', '1', 'y', 'yes', 'on'].includes(
                normalizeText(String(rawValue))
              );

        const groupName = el.getAttribute('name');
        const radios = groupName
          ? Array.from(
              document.querySelectorAll<HTMLInputElement>(
                `input[type="radio"][name="${CSS.escape(groupName)}"]`
              )
            )
          : [el];

        // If radios has >1 elements and we targeted via name or specific flag
        let targetRadio: HTMLInputElement | undefined = el;
        if (radios.length > 1 && desiredTrue === false) {
          targetRadio = radios.find((r) => r !== el) ?? el;
        }

        if (desiredTrue) {
          targetRadio = el;
        }

        if (!targetRadio.checked) {
          dispatchFormEvents(targetRadio, ['focus']);
          targetRadio.click();
          if (!targetRadio.checked) {
            targetRadio.checked = true;
          }
          dispatchFormEvents(targetRadio, ['input', 'change', 'blur']);
          flashIndicator(targetRadio, 'rgba(16, 185, 129, 0.85)');
          if (config.waitAfterMs && config.waitAfterMs > 0) {
            await sleep(config.waitAfterMs);
          }
        }
        return { label: config.label, status: 'filled' };
      }

      if (!(el instanceof HTMLInputElement)) {
        return {
          label: config.label,
          status: 'error',
          reason: 'Matched element is not an <input>',
        };
      }

      const desiredChecked =
        typeof rawValue === 'boolean'
          ? rawValue
          : ['true', '1', 'y', 'yes', 'on'].includes(
              normalizeText(String(rawValue))
            );

      dispatchFormEvents(el, ['focus']);
      if (el.checked !== desiredChecked) {
        el.click();
        if (el.checked !== desiredChecked) {
          el.checked = desiredChecked;
          dispatchFormEvents(el, ['input', 'change']);
        }
        dispatchFormEvents(el, ['blur']);
        flashIndicator(el, 'rgba(16, 185, 129, 0.85)');
        if (config.waitAfterMs && config.waitAfterMs > 0) {
          await sleep(config.waitAfterMs);
        }
      } else {
        dispatchFormEvents(el, ['blur']);
        flashIndicator(el, 'rgba(16, 185, 129, 0.85)');
      }
      return { label: config.label, status: 'filled' };
    }

    // Handle Visiting India for / Purpose (supports jQuery Chosen UI + native select)
    if (config.fieldKey === 'purpose') {
      const strVal = String(rawValue);
      const res = await fillVisitingPurpose(strVal);
      if (res.success) {
        if (config.waitAfterMs && config.waitAfterMs > 0) {
          await sleep(config.waitAfterMs);
        }
        return { label: config.label, status: 'filled' };
      }
    }

    // Handle <select> dropdowns
    if (el instanceof HTMLSelectElement) {
      const strVal =
        typeof rawValue === 'boolean' && config.booleanValues
          ? rawValue
            ? config.booleanValues.trueValue
            : config.booleanValues.falseValue
          : String(rawValue);

      const resolved = resolveSelectOptionValue(el, strVal);
      if (resolved === null) {
        return {
          label: config.label,
          status: 'error',
          reason: `No <option> matched "${strVal}"`,
        };
      }

      if (el.value !== resolved) {
        const matchedIdx = Array.from(el.options).findIndex(
          (opt) => opt.value === resolved
        );
        if (matchedIdx >= 0) {
          el.options[matchedIdx].selected = true;
          el.selectedIndex = matchedIdx;
        }
        dispatchFormEvents(el, ['focus']);
        setNativeValue(el, resolved);
        dispatchFormEvents(el, ['input', 'change', 'blur']);
        el.dispatchEvent(new Event('chosen:updated', { bubbles: true }));
        flashIndicator(el, 'rgba(16, 185, 129, 0.85)');

        if (config.waitAfterMs && config.waitAfterMs > 0) {
          await sleep(config.waitAfterMs);
        }
      } else {
        flashIndicator(el, 'rgba(16, 185, 129, 0.85)');
      }
      return { label: config.label, status: 'filled' };
    }

    // Handle text / date / textarea inputs (including readonly jQuery datepickers)
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const isReadOnlyDateAllowed =
        config.type === 'date' && el instanceof HTMLInputElement;
      if (
        el.disabled ||
        ('readOnly' in el && el.readOnly && !isReadOnlyDateAllowed)
      ) {
        if (config.fieldKey.startsWith('perm_')) {
          await sleep(250);
          if (el.disabled) el.disabled = false;
          if (el.readOnly) el.readOnly = false;
        } else {
          return {
            label: config.label,
            status: 'skipped',
            reason: 'Readonly or disabled',
          };
        }
      }

      const rawStr = String(rawValue);
      let finalValue =
        el instanceof HTMLInputElement && config.type === 'date'
          ? formatDateForElement(el, rawStr)
          : rawStr;

      if (el.maxLength > 0 && finalValue.length > el.maxLength) {
        const lowerKey = config.fieldKey.toLowerCase();
        const isPhoneLike =
          lowerKey.includes('phone') ||
          lowerKey === 'phind' ||
          lowerKey === 'phmsn' ||
          lowerKey === 'mobile';
        finalValue = isPhoneLike
          ? formatPortalPhone(finalValue, el.maxLength)
          : clampPortalText(finalValue, el.maxLength);
      }

      const wasReadOnly = el instanceof HTMLInputElement && el.readOnly;
      if (wasReadOnly) {
        el.readOnly = false;
      }
      try {
        dispatchFormEvents(el, ['focus']);
        setNativeValue(el, finalValue);
        dispatchFormEvents(el, ['input', 'change', 'blur']);
        flashIndicator(el, 'rgba(16, 185, 129, 0.85)');
      } finally {
        if (wasReadOnly) {
          el.readOnly = true;
        }
      }

      if (config.waitAfterMs && config.waitAfterMs > 0) {
        await sleep(config.waitAfterMs);
      }
      return { label: config.label, status: 'filled' };
    }

    return {
      label: config.label,
      status: 'error',
      reason: `Unsupported element tag <${el.tagName.toLowerCase()}>`,
    };
  } catch (err) {
    return {
      label: config.label,
      status: 'error',
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

function hasAnyMarker(markers: string[]): boolean {
  return markers.some((selector) => {
    try {
      const nodes = Array.from(document.querySelectorAll(selector));
      return nodes.some((el) => {
        if (
          el instanceof HTMLInputElement &&
          el.type.toLowerCase() === 'hidden'
        ) {
          return false;
        }
        return isElementInteractable(el);
      });
    } catch {
      return false;
    }
  });
}

const isYesText = (text: string): boolean => /^(?:yes|y|true)$/.test(normalizeText(text));
const isNoText = (text: string): boolean => /^(?:no|n|false)$/.test(normalizeText(text));

interface YesNoGroup {
  yes: HTMLInputElement;
  no: HTMLInputElement;
}

/** Every visible Yes/No question on the page, whatever its inputs are called. */
function findYesNoGroups(): YesNoGroup[] {
  const byName = new Map<string, HTMLInputElement[]>();
  for (const radio of document.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
    if (!radio.name || !isElementInteractable(radio)) continue;
    byName.set(radio.name, [...(byName.get(radio.name) ?? []), radio]);
  }

  const groups: YesNoGroup[] = [];
  for (const radios of byName.values()) {
    if (radios.length !== 2) continue;
    const pick = (test: (text: string) => boolean, idWord: RegExp) =>
      radios.find((r) => test(r.value)) ??
      radios.find((r) => idWord.test(r.id)) ??
      radios.find((r) => test(readRadioOptionText(r)));
    const yes = pick(isYesText, /(?:^|[_-])yes(?:[_-]|$)/i);
    const no = pick(isNoText, /(?:^|[_-])no(?:[_-]|$)/i);
    if (yes && no && yes !== no) groups.push({ yes, no });
  }
  return groups;
}

/** The declaration tick box under the Step 5 questions. */
function findDeclarationCheckbox(): HTMLInputElement | null {
  const known = findElement([...PORTAL_HELPER_SELECTORS.verifyQuestions.selectors]);
  if (known instanceof HTMLInputElement) return known;
  const boxes = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
  ).filter(isElementInteractable);
  return boxes.length === 1 ? (boxes[0] as HTMLInputElement) : null;
}

export interface AutoAnswerResult {
  answered: number;
  declarationTicked: boolean;
  /** Set when a question needs the applicant's own answer, so nothing was declared. */
  needsReview?: string;
}

/**
 * Step 5: answers every question "No" and ticks the declaration without a button press.
 * A question already answered "Yes" is never changed, and then the declaration is left
 * for the applicant. The page is never submitted from here.
 */
export async function autoAnswerAdditionalQuestions(
  profile: TSProfile
): Promise<AutoAnswerResult | null> {
  // The questions may be rendered shortly after the page itself
  let groups = findYesNoGroups();
  for (let i = 0; groups.length === 0 && i < 20; i += 1) {
    await sleep(250);
    groups = findYesNoGroups();
  }
  if (groups.length === 0) return null;

  if (normalizeYesNoState(profile.fieldMap.visa_refused_before) === 'YES') {
    return {
      answered: 0,
      declarationTicked: false,
      needsReview: 'The Webfile says a visa was refused before. Please answer this page yourself.',
    };
  }

  const select = (input: HTMLInputElement): void => {
    if (input.checked) return;
    input.click();
    if (!input.checked) {
      input.checked = true;
      dispatchFormEvents(input, ['input', 'change']);
    }
    flashIndicator(input, 'rgba(16, 185, 129, 0.85)');
  };

  const unanswered = groups.filter((g) => !g.yes.checked);
  for (const group of unanswered) select(group.no);
  await sleep(150);

  if (unanswered.length < groups.length) {
    return {
      answered: unanswered.length,
      declarationTicked: false,
      needsReview: 'A question is answered Yes. Check it, then tick the declaration yourself.',
    };
  }
  const declaration = findDeclarationCheckbox();
  if (declaration) select(declaration);
  return { answered: unanswered.length, declarationTicked: Boolean(declaration?.checked) };
}

function hasPhotoUploadMarker(): boolean {
  return FORM_SELECTORS.photoUpload.pageMarkers.some((selector) => {
    try {
      const nodes = Array.from(document.querySelectorAll(selector));
      return nodes.some(
        (n) =>
          n instanceof HTMLInputElement &&
          n.type.toLowerCase() === 'file' &&
          !n.disabled &&
          !isPdfOnlyFileInput(n)
      );
    } catch {
      return false;
    }
  });
}

/**
 * The portal's document-upload step is intentionally not auto-filled.
 * It is identified by its own wording plus PDF-only file inputs, so a normal
 * passport/photo page is never mistaken for it.
 */
export function isDocumentUploadPage(): boolean {
  if (typeof document === 'undefined') return false;

  const url = window.location.href.toLowerCase();
  const bodyText = (document.body?.innerText ?? '').toLowerCase();
  const explicitDocumentStep =
    /upload\s+documents?|document\s+upload|upload\s+supporting\s+documents?/.test(
      bodyText
    ) || /uploaddoc|documentupload|upload_document/.test(url);
  if (!explicitDocumentStep) return false;

  const fileInputs = Array.from(
    document.querySelectorAll('input[type="file"]')
  ).filter(
    (n): n is HTMLInputElement =>
      n instanceof HTMLInputElement && !n.disabled && isPdfOnlyFileInput(n)
  );
  return fileInputs.length > 0;
}

export function detectCurrentStep(): VisaFormStep {
  const url = window.location.href.toLowerCase();
  const host = window.location.hostname.toLowerCase();

  if (
    host.includes('ivacbd.com') ||
    hasAnyMarker(FORM_SELECTORS.ivac.pageMarkers)
  ) {
    return 'ivac_payment';
  }

  // Document upload is a separate portal step and is intentionally skipped.
  if (isDocumentUploadPage()) {
    return 'document_upload';
  }

  // Dedicated photo upload URL takes priority if a photo file input is present
  if (
    FORM_SELECTORS.photoUpload.urlPatterns.some((p) => url.includes(p.toLowerCase())) &&
    hasPhotoUploadMarker()
  ) {
    return 'photo_upload';
  }

  // DOM markers take priority because Indian Visa URLs can share paths
  if (
    hasAnyMarker(FORM_SELECTORS.additionalQuestions.pageMarkers) &&
    !hasAnyMarker(FORM_SELECTORS.step4.pageMarkers)
  ) {
    return 'step4_additional_questions';
  }
  if (hasAnyMarker(FORM_SELECTORS.step4.pageMarkers)) {
    return 'step4_visa_previous_saarc';
  }
  if (hasAnyMarker(FORM_SELECTORS.step3.pageMarkers)) {
    return 'step3_address_family_profession';
  }
  if (hasAnyMarker(FORM_SELECTORS.step2.pageMarkers)) {
    return 'step2_applicant_passport';
  }
  if (hasAnyMarker(FORM_SELECTORS.step1.pageMarkers)) {
    return 'step1_registration';
  }
  // Questions page with unfamiliar input names: only Yes/No questions, no form fields
  if (findYesNoGroups().length >= 4) {
    return 'step4_additional_questions';
  }
  if (
    hasPhotoUploadMarker() ||
    FORM_SELECTORS.photoUpload.urlPatterns.some((p) => url.includes(p.toLowerCase()))
  ) {
    return 'photo_upload';
  }

  if (
    FORM_SELECTORS.additionalQuestions.urlPatterns.some((p) =>
      url.includes(p.toLowerCase())
    )
  ) {
    return 'step4_additional_questions';
  }
  if (FORM_SELECTORS.step4.urlPatterns.some((p) => url.includes(p.toLowerCase()))) {
    return 'step4_visa_previous_saarc';
  }
  if (FORM_SELECTORS.step3.urlPatterns.some((p) => url.includes(p.toLowerCase()))) {
    return 'step3_address_family_profession';
  }
  if (FORM_SELECTORS.step2.urlPatterns.some((p) => url.includes(p.toLowerCase()))) {
    return 'step2_applicant_passport';
  }
  if (FORM_SELECTORS.step1.urlPatterns.some((p) => url.includes(p.toLowerCase()))) {
    return 'step1_registration';
  }

  return 'unknown';
}

interface FillTask {
  config: FieldSelectorConfig;
  value: string | boolean | undefined;
  waitOptionsBeforeFill?: boolean;
  waitAfterParentKey?: string;
  fileNameHint?: string;
}

function readCurrentElementValue(selectors: string[]): string {
  if (typeof document === 'undefined') return '';
  const el = findElement(selectors);
  if (el instanceof HTMLSelectElement) {
    const label = el.options[el.selectedIndex]?.text ?? '';
    return el.value && !isPlaceholderLabel(label) ? el.value : '';
  }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return el.value ?? '';
  }
  return '';
}

async function runTasks(
  tasks: FillTask[],
  customSelectors: CustomSelectorsMap
): Promise<FillFieldOutcome[]> {
  const outcomes: FillFieldOutcome[] = [];
  const dependentSnapshots = new Map<string, DependentSelectSnapshot>();

  for (const task of tasks) {
    const isEmpty =
      task.value === undefined ||
      (typeof task.value === 'string' && task.value.trim() === '');
    if (isEmpty) {
      outcomes.push({
        label: task.config.label,
        status: 'skipped',
        reason: 'Empty value',
      });
      continue;
    }

    // Snapshot any child <select> elements BEFORE a parent dropdown changes,
    // so prepopulated dropdowns (e.g. #pos_dist_id1 with 822 districts) wait
    // reliably until fetchDistrict() replaces their options.
    const dependentTasks = tasks.filter(
      (t) => t.waitAfterParentKey === task.config.fieldKey
    );
    const parentValBefore =
      dependentTasks.length > 0
        ? readCurrentElementValue(
            resolveSelectorsWithCustom(task.config, customSelectors)
          )
        : '';

    const preChildStates = dependentTasks.map((depTask) => {
      const childSelectors = resolveSelectorsWithCustom(
        depTask.config,
        customSelectors
      );
      const childEl = findElement(childSelectors);
      return {
        fieldKey: depTask.config.fieldKey,
        prevCount: childEl instanceof HTMLSelectElement ? childEl.options.length : 0,
        prevSecondOption:
          childEl instanceof HTMLSelectElement
            ? (childEl.options[1] ?? null)
            : null,
      };
    });

    if (task.waitOptionsBeforeFill && task.config.fieldKey !== 'purpose') {
      const selectors = resolveSelectorsWithCustom(task.config, customSelectors);
      const snapshot = dependentSnapshots.get(task.config.fieldKey);
      await waitForSelectOptions(selectors, 5000, snapshot);
    }

    const outcome = await fillSingleField(
      task.config,
      task.value,
      customSelectors,
      task.fileNameHint
    );
    outcomes.push(outcome);

    if (preChildStates.length > 0) {
      const parentSelectors = resolveSelectorsWithCustom(task.config, customSelectors);
      const parentValAfter = readCurrentElementValue(parentSelectors);
      let changed =
        outcome.status === 'filled' && parentValAfter !== parentValBefore;

      // If parent already held the target value on page load while a dependent
      // dropdown (e.g. Mission or Nationality) is still empty/hidden, fire `change`
      // so the portal populates the child dropdown cleanly.
      if (!changed && outcome.status === 'filled' && parentValAfter) {
        const hasUnpopulatedChild = preChildStates.some((st) => st.prevCount <= 1);
        if (hasUnpopulatedChild) {
          const parentEl = findElement(parentSelectors);
          if (parentEl instanceof HTMLSelectElement) {
            dispatchFormEvents(parentEl, ['change', 'blur']);
            if (task.config.waitAfterMs && task.config.waitAfterMs > 0) {
              await sleep(task.config.waitAfterMs);
            }
            changed = true;
          }
        }
      }

      for (const st of preChildStates) {
        dependentSnapshots.set(st.fieldKey, {
          hadParentChange: changed,
          prevCount: st.prevCount,
          prevSecondOption: st.prevSecondOption,
        });
      }
    }
  }
  return outcomes;
}

function resolveCombinedYesNo(
  fm: FieldMap,
  primaryKey: keyof FieldMap,
  flagKey?: keyof FieldMap,
  yesIdKey?: keyof FieldMap,
  noIdKey?: keyof FieldMap
): 'YES' | 'NO' | '' {
  if (yesIdKey && fm[yesIdKey]?.trim()) return 'YES';
  if (noIdKey && fm[noIdKey]?.trim()) return 'NO';
  if (flagKey) {
    const fromFlag = normalizeYesNoState(fm[flagKey]);
    if (fromFlag) return fromFlag;
  }
  return normalizeYesNoState(fm[primaryKey]);
}

/**
 * Computes exactly one calendar month from `now` formatted as DD/MM/YYYY,
 * clamping month-end overflow (e.g. Jan 31 -> Feb 28/29).
 */
export function getOneMonthFromTodayDMY(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const targetMonth = (month + 1) % 12;
  const targetYear = month === 11 ? year + 1 : year;
  const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const targetDay = Math.min(day, lastDayOfTargetMonth);
  const dd = String(targetDay).padStart(2, '0');
  const mm = String(targetMonth + 1).padStart(2, '0');
  return `${dd}/${mm}/${targetYear}`;
}

function parseStrictFutureDMY(raw: string, now: Date = new Date()): string | null {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const d = Number(match[1]);
  const m = Number(match[2]);
  const y = Number(match[3]);
  const parsed = new Date(y, m - 1, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return parsed.getTime() > todayMidnight.getTime() ? trimmed : null;
}

/**
 * Resolves Expected Date of Arrival on Registration Page 1:
 * honors a strictly-future manually edited `jouryney_id` if present,
 * otherwise automatically defaults to 1 month from today (DD/MM/YYYY).
 */
export function resolveStep1ExpectedArrivalDate(
  profile: TSProfile,
  now: Date = new Date()
): string {
  const raw = (profile.fieldMap.jouryney_id ?? '').trim();
  const wasManuallyEdited = Boolean(profile.editedFields?.jouryney_id);
  if (wasManuallyEdited && raw) {
    const manualFuture = parseStrictFutureDMY(raw, now);
    if (manualFuture) return manualFuture;
  }
  return getOneMonthFromTodayDMY(now);
}

function normalizeStep1Mission(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (!upper) return 'BGDD';
  if (['BGDD', 'BGDC', 'BGDR', 'BGDS', 'BGDK'].includes(upper)) return upper;
  if (upper.includes('CHITTAGONG') || upper.includes('CHATTOGRAM')) return 'BGDC';
  if (upper.includes('RAJSHAHI')) return 'BGDR';
  if (upper.includes('SYLHET')) return 'BGDS';
  if (upper.includes('KHULNA')) return 'BGDK';
  if (upper.includes('DHAKA')) return 'BGDD';
  return upper;
}

function buildStep1Tasks(profile: TSProfile): FillTask[] {
  const fm = profile.fieldMap;
  const f = FORM_SELECTORS.step1.fields;
  const expectedArrival = resolveStep1ExpectedArrivalDate(profile);
  const countryVal = fm.visa_country_code?.trim() || 'BGD';
  const missionVal = normalizeStep1Mission(
    fm.mission_code?.trim() || profile.lastMission?.trim() || 'BGDD'
  );
  const nationalityVal = fm.nationality_code?.trim() || countryVal || 'BGD';
  const purposeVal =
    fm.purpose?.trim() || resolveProfilePurpose('', fm.visa_service_id)?.code || '';

  const tasks: FillTask[] = [
    { config: f.visa_country_code, value: countryVal },
    {
      config: f.mission_code,
      value: missionVal,
      waitOptionsBeforeFill: true,
      waitAfterParentKey: 'visa_country_code',
    },
    {
      config: f.nationality_code,
      value: nationalityVal,
      waitOptionsBeforeFill: true,
      waitAfterParentKey: 'mission_code',
    },
    { config: f.dob, value: fm.dob },
    { config: f.email_id, value: fm.email_id },
    { config: f.email_re, value: fm.email_re || fm.email_id },
    { config: f.jouryney_id, value: expectedArrival },
    {
      config: f.visa_service_id,
      value: fm.visa_service_id,
      waitOptionsBeforeFill: true,
      waitAfterParentKey: 'nationality_code',
    },
    {
      config: f.purpose,
      value: purposeVal,
      waitOptionsBeforeFill: true,
      waitAfterParentKey: 'nationality_code',
    },
  ];

  // Auto-select Ordinary Passport only if portal renders #passport_type_id unselected
  const pptTypeEl = findElement(PORTAL_HELPER_SELECTORS.passportType.selectors);
  if (
    pptTypeEl instanceof HTMLSelectElement &&
    (!pptTypeEl.value || isPlaceholderLabel(pptTypeEl.options[pptTypeEl.selectedIndex]?.text ?? ''))
  ) {
    tasks.splice(7, 0, {
      config: PORTAL_HELPER_SELECTORS.passportType,
      value: 'ORDINARY PASSPORT',
    });
  }

  return tasks;
}

function buildStep2Tasks(profile: TSProfile): FillTask[] {
  const fm = profile.fieldMap;
  const f = FORM_SELECTORS.step2.fields;
  const tasks: FillTask[] = [
    { config: f.surname, value: fm.surname },
    { config: f.givenName, value: fm.givenName },
    { config: f.gender, value: fm.gender },
    { config: f.birth_place, value: fm.birth_place },
    { config: f.country_birth, value: fm.country_birth },
    { config: f.nic_number, value: fm.nic_number },
    { config: f.identity_marks, value: fm.identity_marks },
    { config: f.religion, value: fm.religion },
    { config: f.religion_other, value: fm.religion_other },
    { config: f.education, value: fm.education },
    { config: f.nationality_by, value: fm.nationality_by },
    { config: f.prev_nationality, value: fm.prev_nationality },
    { config: f.passport_no, value: fm.passport_no },
    { config: f.passport_issue_place, value: fm.passport_issue_place },
    { config: f.passport_issue_date, value: fm.passport_issue_date },
    { config: f.passport_expiry_date, value: fm.passport_expiry_date },
  ];

  // Always answer this question: "No" unless the Webfile says YES or prints a second passport.
  const otherPptAnswer = normalizeYesNoState(fm.other_passport);
  const otherPptNo = fm.other_ppt_no.trim();
  const hasOtherPpt = otherPptAnswer
    ? otherPptAnswer === 'YES'
    : Boolean(otherPptNo && otherPptNo !== fm.passport_no.trim());
  tasks.push({ config: f.other_passport, value: hasOtherPpt ? 'YES' : 'NO' });

  if (hasOtherPpt) {
    tasks.push(
      { config: f.other_ppt_no, value: fm.other_ppt_no },
      { config: f.other_ppt_country, value: fm.other_ppt_country },
      { config: f.other_ppt_issue_place, value: fm.other_ppt_issue_place },
      { config: f.other_ppt_issue_date, value: fm.other_ppt_issue_date },
      { config: f.other_ppt_nat, value: fm.other_ppt_nat }
    );
  }

  return tasks;
}

function buildStep3Tasks(profile: TSProfile): FillTask[] {
  const fm = profile.fieldMap;
  const f = FORM_SELECTORS.step3.fields;

  // Robust default fallbacks for Bangladeshi and general profiles
  const isBgdProfile =
    fm.nationality_code?.toUpperCase() === 'BANGLADESH' ||
    fm.nationality_code?.toUpperCase() === 'BGD' ||
    profile.ivac?.webFileNumber?.toUpperCase().startsWith('BGD') ||
    profile.lastMission?.toUpperCase().startsWith('BGD');

  const presCountry =
    fm.pres_country?.trim() ||
    fm.nationality_code?.trim() ||
    (isBgdProfile ? 'BANGLADESH' : '');

  const stateName =
    fm.state_name?.trim() ||
    fm.pres_add2?.trim() ||
    fm.birth_place?.trim() ||
    (isBgdProfile ? 'DHAKA' : '');

  const isdCode =
    fm.isd_code1?.trim() ||
    (presCountry.toUpperCase() === 'BANGLADESH' || isBgdProfile ? '880' : '');

  const presPhone = fm.pres_phone?.trim() || fm.mobile?.trim() || '';
  // Portal Mobile No. is a copy of the BGD Phone No. without its leading trunk 0.
  const mobile = stripMobileTrunkZero(presPhone);

  const hasDistinctPerm =
    Boolean(fm.perm_address1.trim() || fm.perm_address2.trim() || fm.perm_address3.trim()) &&
    (fm.perm_address1.trim().toUpperCase() !== fm.pres_add1.trim().toUpperCase() ||
      fm.perm_address2.trim().toUpperCase() !== fm.pres_add2.trim().toUpperCase());

  const permAddress3 =
    fm.perm_address3?.trim() ||
    fm.state_name?.trim() ||
    fm.pres_add2?.trim() ||
    '';

  const fatherCob =
    fm.father_country_of_birth?.trim() ||
    fm.father_nationality?.trim() ||
    (isBgdProfile ? 'BANGLADESH' : '');
  const fatherPob =
    fm.father_place_of_birth?.trim() ||
    fm.birth_place?.trim() ||
    '';

  const motherCob =
    fm.mother_country_of_birth?.trim() ||
    fm.mother_nationality?.trim() ||
    (isBgdProfile ? 'BANGLADESH' : '');
  const motherPob =
    fm.mother_place_of_birth?.trim() ||
    fm.birth_place?.trim() ||
    '';

  const isMarried =
    fm.marital_status === '0' ||
    fm.marital_status.trim().toUpperCase() === 'MARRIED' ||
    Boolean(fm.spouse_name.trim());

  const maritalStatusVal = isMarried
    ? (fm.marital_status?.trim() || '0')
    : (fm.marital_status?.trim() || '');

  const spouseCob =
    fm.spouse_country_of_birth?.trim() ||
    fm.spouse_nationality?.trim() ||
    (isBgdProfile ? 'BANGLADESH' : '');
  const spousePob =
    fm.spouse_place_of_birth?.trim() ||
    fm.birth_place?.trim() ||
    '';

  // BGD occupations are often free-text and may not exist in the portal's fixed
  // dropdown. When there is no match, select OTHERS and keep the printed BGD
  // occupation in the conditional "If Others" input.
  const occupationSelect = findElement(f.occupation.selectors);
  let occupationValue = fm.occupation?.trim() || '';
  let occupationOtherValue = fm.occupationOther?.trim() || '';
  if (occupationValue && occupationSelect instanceof HTMLSelectElement) {
    const matchedOccupation = resolveSelectOptionValue(
      occupationSelect,
      occupationValue
    );
    if (!matchedOccupation) {
      occupationValue = 'OTHERS';
      occupationOtherValue = occupationOtherValue || fm.occupation.trim();
    }
  }

  const tasks: FillTask[] = [
    { config: f.pres_add1, value: fm.pres_add1 },
    { config: f.pres_add2, value: fm.pres_add2 },
    { config: f.pres_country, value: presCountry },
    {
      config: f.state_name,
      value: stateName,
      waitOptionsBeforeFill: true,
      waitAfterParentKey: 'pres_country',
    },
    { config: f.pincode, value: fm.pincode },
    { config: f.pres_phone, value: presPhone },
    { config: f.isd_code1, value: isdCode },
    { config: f.mobile, value: mobile },
    { config: FORM_SELECTORS.step1.fields.email_id, value: fm.email_id },
    {
      config: PORTAL_HELPER_SELECTORS.sameAddress,
      value: !hasDistinctPerm && Boolean(fm.pres_add1.trim()),
    },
  ];

  if (hasDistinctPerm) {
    tasks.push(
      { config: f.perm_address1, value: fm.perm_address1 },
      { config: f.perm_address2, value: fm.perm_address2 },
      { config: f.perm_address3, value: permAddress3 }
    );
  }

  tasks.push(
    { config: f.fthrname, value: fm.fthrname },
    { config: f.father_nationality, value: fm.father_nationality || (isBgdProfile ? 'BANGLADESH' : '') },
    {
      config: f.father_previous_nationality,
      value: isBgdProfile
        ? 'BANGLADESH'
        : fm.father_previous_nationality || fm.father_nationality,
    },
    { config: f.father_place_of_birth, value: fatherPob },
    { config: f.father_country_of_birth, value: fatherCob },
    { config: f.mother_name, value: fm.mother_name },
    { config: f.mother_nationality, value: fm.mother_nationality || (isBgdProfile ? 'BANGLADESH' : '') },
    {
      config: f.mother_previous_nationality,
      value: fm.mother_previous_nationality || fm.mother_nationality || (isBgdProfile ? 'BANGLADESH' : ''),
    },
    { config: f.mother_place_of_birth, value: motherPob },
    { config: f.mother_country_of_birth, value: motherCob },
    { config: f.marital_status, value: maritalStatusVal }
  );

  if (isMarried) {
    tasks.push(
      { config: f.spouse_name, value: fm.spouse_name },
      { config: f.spouse_nationality, value: fm.spouse_nationality || (isBgdProfile ? 'BANGLADESH' : '') },
      {
        config: f.spouse_previous_nationality,
        value: fm.spouse_previous_nationality || fm.spouse_nationality || (isBgdProfile ? 'BANGLADESH' : ''),
      },
      { config: f.spouse_place_of_birth, value: spousePob },
      { config: f.spouse_country_of_birth, value: spouseCob }
    );
  }

  const hasPakOrigin =
    normalizeYesNoState(fm.grandparent_pakistan) === 'YES' ||
    Boolean(fm.grandparent_details.trim());
  tasks.push({
    config: f.grandparent_pakistan,
    value: fm.grandparent_pakistan || (hasPakOrigin ? 'YES' : ''),
  });
  if (hasPakOrigin) {
    tasks.push({ config: f.grandparent_details, value: fm.grandparent_details });
  }

  tasks.push(
    { config: f.occupation, value: occupationValue },
    { config: f.occupationOther, value: occupationOtherValue },
    { config: f.occ_flag, value: fm.occ_flag },
    { config: f.empname, value: fm.empname },
    { config: f.empdesignation, value: fm.empdesignation },
    { config: f.empaddress, value: fm.empaddress },
    { config: f.empphone, value: fm.empphone }
  );

  const hasMilitary =
    normalizeYesNoState(fm.military_organization) === 'YES' ||
    Boolean(fm.previous_organization.trim());
  tasks.push({
    config: f.military_organization,
    value: fm.military_organization || (hasMilitary ? 'YES' : ''),
  });

  if (hasMilitary) {
    tasks.push(
      { config: f.previous_organization, value: fm.previous_organization },
      { config: f.previous_designation, value: fm.previous_designation },
      { config: f.previous_rank, value: fm.previous_rank },
      { config: f.previous_posting, value: fm.previous_posting }
    );
  }

  return tasks;
}

function buildStep4Tasks(profile: TSProfile): FillTask[] {
  const fm = profile.fieldMap;
  const f = FORM_SELECTORS.step4.fields;
  const s1 = FORM_SELECTORS.step1.fields;

  const tasks: FillTask[] = [
    { config: f.places_visited, value: fm.places_visited },
    { config: f.places_visited2, value: fm.places_visited2 },
    { config: f.duration, value: fm.duration },
    { config: f.visa_entry_id, value: fm.visa_entry_id },
    { config: s1.purpose, value: fm.purpose, waitOptionsBeforeFill: true },
    {
      config: s1.jouryney_id,
      value:
        parseStrictFutureDMY(fm.jouryney_id) ??
        resolveStep1ExpectedArrivalDate(profile),
    },
    { config: f.entrypoint, value: fm.entrypoint },
    { config: f.exitpointprc, value: fm.exitpointprc },
    // Medical & Dependent
    // The portal looks up the hospital in India (name, address, doctor, phone) from the
    // certificate number, so wait for that and only add its email ID.
    { config: { ...f.medical_cert_no, waitAfterMs: 1200 }, value: fm.medical_cert_no },
    { config: f.emailInd, value: fm.emailInd },
    // Hospital in Country of Residence (fill these explicitly)
    { config: f.hsptNameMsn, value: fm.hsptNameMsn },
    { config: f.hsptAddMsn, value: fm.hsptAddMsn },
    { config: f.docNameMsn, value: fm.docNameMsn },
    { config: f.phMsn, value: fm.phMsn },
    { config: f.emailMsn, value: fm.emailMsn },
    // Business Visa Company in India
    {
      config: f.business_company_ind,
      value:
        fm.business_company_ind ||
        (fm.visa_service_id === '3' || /business/i.test(fm.purpose || '')
          ? fm.nameofsponsor_ind
          : ''),
    },
    {
      config: f.business_address_ind,
      value:
        fm.business_address_ind ||
        (fm.visa_service_id === '3' || /business/i.test(fm.purpose || '')
          ? fm.add1ofsponsor_ind
          : ''),
    },
    {
      config: f.business_phone_ind,
      value:
        fm.business_phone_ind ||
        (fm.visa_service_id === '3' || /business/i.test(fm.purpose || '')
          ? fm.phoneofsponsor_ind
          : ''),
    },
    { config: f.business_email_ind, value: fm.business_email_ind },
    { config: f.illness, value: fm.illness },
    { config: f.dependent_name, value: fm.dependent_name },
    { config: f.dependent_dob, value: fm.dependent_dob },
    { config: f.dependent_nationality, value: fm.dependent_nationality },
    { config: f.dependent_pptno, value: fm.dependent_pptno },
    { config: f.dependent_applicationid, value: fm.dependent_applicationid },
    { config: f.dependent_passport_no, value: fm.dependent_passport_no },
    { config: f.dependent_appl_id, value: fm.dependent_appl_id },
  ];

  // Previous visit Yes/No
  let visitedIndia = resolveCombinedYesNo(
    fm,
    'visited_india_before',
    'old_visa_flag',
    'old_visa_flag1',
    'old_visa_flag2'
  );

  // If old visa fields are populated, it is definitely YES
  if (
    visitedIndia !== 'YES' &&
    (Boolean(fm.old_visa_no?.trim()) ||
      Boolean(fm.oldvisaissuedate?.trim()) ||
      Boolean(fm.visited_city?.trim()) ||
      Boolean(fm.prv_visit_add1?.trim()) ||
      Boolean(fm.oldvisaissueplace?.trim()))
  ) {
    visitedIndia = 'YES';
  }
  if (visitedIndia === 'YES') {
    if (findElement(f.old_visa_flag1.selectors)) {
      tasks.push({ config: f.old_visa_flag1, value: true });
    } else {
      tasks.push({ config: f.visited_india_before, value: 'YES' });
    }
    tasks.push(
      { config: f.prv_visit_add1, value: fm.prv_visit_add1 },
      { config: f.prv_visit_add2, value: fm.prv_visit_add2 },
      { config: f.prv_visit_add3, value: fm.prv_visit_add3 },
      { config: f.visited_city, value: fm.visited_city },
      { config: f.old_visa_no, value: fm.old_visa_no },
      { config: f.old_visa_type_id, value: fm.old_visa_type_id },
      { config: f.oldvisaissueplace, value: fm.oldvisaissueplace },
      { config: f.oldvisaissuedate, value: fm.oldvisaissuedate }
    );
  } else if (visitedIndia === 'NO') {
    if (findElement(f.old_visa_flag2.selectors)) {
      tasks.push({ config: f.old_visa_flag2, value: true });
    } else {
      tasks.push({ config: f.visited_india_before, value: 'NO' });
    }
  }

  // Visa refused Yes/No
  const visaRefused = resolveCombinedYesNo(
    fm,
    'visa_refused_before',
    'refuse_flag',
    'refuse_flag1',
    'refuse_flag2'
  );
  if (visaRefused === 'YES') {
    if (findElement(f.refuse_flag1.selectors)) {
      tasks.push({ config: f.refuse_flag1, value: true });
    } else {
      tasks.push({ config: f.visa_refused_before, value: 'YES' });
    }
    tasks.push({ config: f.refuse_details, value: fm.refuse_details });
  } else if (visaRefused === 'NO') {
    if (findElement(f.refuse_flag2.selectors)) {
      tasks.push({ config: f.refuse_flag2, value: true });
    } else {
      tasks.push({ config: f.visa_refused_before, value: 'NO' });
    }
  }

  // Countries & SAARC
  tasks.push({ config: f.country_visited, value: fm.country_visited });

  // SAARC Country Visit Details must always be answered "No".
  if (findElement(f.saarc_flag2.selectors)) {
    tasks.push({ config: f.saarc_flag2, value: true });
  } else {
    tasks.push({ config: f.saarc_flag, value: 'NO' });
  }

  // Profiles saved before this rule may still carry the district/state in Address 2
  const cleanRefAddress2 = stripTrailingIndianLocation(
    fm.add2ofsponsor_ind,
    fm.stateofsponsor_ind,
    fm.districtofsponsor_ind
  );

  // Augment blank Reference-in-India / Hospital fields with any live DOM inputs
  // so Place of Stay/Hotel can still derive even if the user typed Sponsor on page
  const effectiveFm: FieldMap = {
    ...fm,
    nameofsponsor_ind:
      fm.nameofsponsor_ind ||
      fm.business_company_ind ||
      readCurrentElementValue(f.nameofsponsor_ind.selectors),
    add1ofsponsor_ind:
      fm.add1ofsponsor_ind ||
      fm.business_address_ind ||
      readCurrentElementValue(f.add1ofsponsor_ind.selectors),
    add2ofsponsor_ind:
      cleanRefAddress2 || readCurrentElementValue(f.add2ofsponsor_ind.selectors),
    stateofsponsor_ind:
      fm.stateofsponsor_ind || readCurrentElementValue(f.stateofsponsor_ind.selectors),
    districtofsponsor_ind:
      fm.districtofsponsor_ind || readCurrentElementValue(f.districtofsponsor_ind.selectors),
    phoneofsponsor_ind:
      fm.phoneofsponsor_ind ||
      fm.business_phone_ind ||
      readCurrentElementValue(f.phoneofsponsor_ind.selectors),
    hsptNameInd:
      fm.hsptNameInd || readCurrentElementValue(f.hsptNameInd.selectors),
    hsptAddInd:
      fm.hsptAddInd || readCurrentElementValue(f.hsptAddInd.selectors),
    phInd: fm.phInd || readCurrentElementValue(f.phInd.selectors),
    emailInd: fm.emailInd || readCurrentElementValue(f.emailInd.selectors),
  };

  const hasIndiaRef = Boolean(
    effectiveFm.nameofsponsor_ind.trim() ||
      effectiveFm.add1ofsponsor_ind.trim() ||
      effectiveFm.add2ofsponsor_ind.trim()
  );
  const inferredRefLoc = hasIndiaRef
    ? inferIndianStateAndDistrictFromTexts(
        [
          effectiveFm.districtofsponsor_ind,
          effectiveFm.add2ofsponsor_ind,
          effectiveFm.add1ofsponsor_ind,
          effectiveFm.nameofsponsor_ind,
        ],
        effectiveFm.stateofsponsor_ind
      )
    : { state: '', district: '' };

  const refState =
    canonicalizeIndianState(effectiveFm.stateofsponsor_ind) || inferredRefLoc.state;
  const refDistrict =
    canonicalizeIndianDistrict(effectiveFm.districtofsponsor_ind) ||
    inferredRefLoc.district;

  // The hotel in the profile (printed in the BGD file) wins; the Indian reference is
  // used only when there is none.
  const stay = derivePlaceOfStayFromFieldMap(effectiveFm);

  // Place of Stay & Hotel (auto-extracted from Reference in India / Hotel / Hospital)
  tasks.push(
    { config: f.place_of_stay1, value: stay.place_of_stay1 },
    { config: f.pos_address1, value: stay.pos_address1 },
    { config: f.pos_state_id1, value: stay.pos_state_id1 },
    {
      config: f.pos_dist_id1,
      value: stay.pos_dist_id1,
      waitOptionsBeforeFill: true,
      waitAfterParentKey: 'pos_state_id1',
    },
    { config: f.pos_phone1, value: stay.pos_phone1 },
    { config: f.pos_email1, value: stay.pos_email1 },
    { config: f.hotel_name, value: fm.hotel_name },
    { config: f.hotel_address, value: fm.hotel_address },
    { config: f.hotel_state, value: fm.hotel_state },
    { config: f.hotel_phone, value: fm.hotel_phone }
  );

  // References
  tasks.push(
    {
      config: f.nameofsponsor_ind,
      value:
        fm.nameofsponsor_ind ||
        (fm.visa_service_id === '3' || /business/i.test(fm.purpose || '')
          ? fm.business_company_ind
          : ''),
    },
    {
      config: f.add1ofsponsor_ind,
      value:
        fm.add1ofsponsor_ind ||
        (fm.visa_service_id === '3' || /business/i.test(fm.purpose || '')
          ? fm.business_address_ind
          : ''),
    },
    { config: f.add2ofsponsor_ind, value: cleanRefAddress2 },
    { config: f.stateofsponsor_ind, value: refState },
    {
      config: f.districtofsponsor_ind,
      value: refDistrict,
      waitOptionsBeforeFill: true,
      waitAfterParentKey: 'stateofsponsor_ind',
    },
    {
      config: f.phoneofsponsor_ind,
      value:
        fm.phoneofsponsor_ind ||
        (fm.visa_service_id === '3' || /business/i.test(fm.purpose || '')
          ? fm.business_phone_ind
          : ''),
    },
    { config: f.nameofsponsor_msn, value: fm.nameofsponsor_msn },
    { config: f.add1ofsponsor_msn, value: fm.add1ofsponsor_msn },
    { config: f.add2ofsponsor_msn, value: fm.add2ofsponsor_msn },
    { config: f.phoneofsponsor_msn, value: fm.phoneofsponsor_msn }
  );

  // Security declaration questions default to "No" + #verifyQuestions checked
  tasks.push(...buildAdditionalQuestionsTasks());

  return tasks;
}

function buildAdditionalQuestionsTasks(): FillTask[] {
  if (typeof document === 'undefined') return [];
  const tasks: FillTask[] = [];
  for (let i = 0; i < PORTAL_HELPER_SELECTORS.securityDeclarations.length; i += 1) {
    const qConfig = PORTAL_HELPER_SELECTORS.securityDeclarations[i];
    const radios = findAllElements(qConfig.selectors).filter(
      (r): r is HTMLInputElement =>
        r instanceof HTMLInputElement && r.type.toLowerCase() === 'radio'
    );
    if (radios.length === 0) continue;

    const yesRadio = radios.find((r) => {
      const val = normalizeText(r.value);
      return val === 'yes' || val === 'y' || val === '1' || val === 'true';
    });
    const answerBox = document.getElementById(`answer_${i + 1}`) as
      | HTMLTextAreaElement
      | HTMLInputElement
      | null;
    const hasUserYesDetails = Boolean(
      yesRadio?.checked && answerBox?.value.trim()
    );

    if (!hasUserYesDetails) {
      tasks.push({ config: qConfig, value: false });
    }
  }

  if (findElement(PORTAL_HELPER_SELECTORS.verifyQuestions.selectors)) {
    tasks.push({
      config: PORTAL_HELPER_SELECTORS.verifyQuestions,
      value: true,
    });
  }

  return tasks;
}

function buildIvacTasks(profile: TSProfile): FillTask[] {
  const f = FORM_SELECTORS.ivac.fields;
  const fm = profile.fieldMap;
  const iv = profile.ivac;

  const fallbackName = [fm.givenName, fm.surname]
    .filter(Boolean)
    .join(' ')
    .trim();

  const missionHighCom =
    MISSION_LABELS[fm.mission_code || profile.lastMission]?.replace(
      /^Bangladesh\s*-\s*/i,
      ''
    ) ?? '';

  return [
    {
      config: f.highCommission,
      value: iv?.highCommission || missionHighCom,
    },
    {
      config: f.ivacCenter,
      value: iv?.ivacCenter,
      waitOptionsBeforeFill: true,
    },
    {
      config: f.visaType,
      value: iv?.visaType || fm.visa_service_id,
      waitOptionsBeforeFill: true,
    },
    { config: f.webFileNumber, value: iv?.webFileNumber },
    { config: f.fullName, value: iv?.fullName || fallbackName },
    { config: f.email, value: iv?.email || fm.email_id },
    { config: f.phone, value: iv?.phone || fm.mobile || fm.pres_phone },
    {
      config: f.appointmentDate,
      value: iv?.appointmentDate,
      waitOptionsBeforeFill: true,
    },
    {
      config: f.appointmentTimeSlot,
      value: iv?.appointmentTimeSlot,
      waitOptionsBeforeFill: true,
    },
  ];
}

/**
 * Passively captures any visible BGD Web File ID or Temporary Application ID
 * from Indian Visa confirmation banners/inputs without requiring autofill.
 * Only writes when a value actually changed, so the widget's storage listener
 * does not loop.
 */
export async function capturePortalIdsIfPresent(profileId: string): Promise<void> {
  if (typeof document === 'undefined' || !profileId) return;
  try {
    const text = document.body?.innerText ?? '';

    const tempCandidate =
      text.match(
        /Temporary\s+Application\s+(?:ID|No\.?|Number)\s*[:#\-]?\s*((?=[A-Z0-9/-]*\d)[A-Z0-9/-]{6,30})/i
      )?.[1] ??
      Array.from(
        document.querySelectorAll<HTMLInputElement>('input')
      ).find((el) =>
        /temporary\s*application/i.test(
          `${el.id} ${el.name} ${el.getAttribute('aria-label') ?? ''}`
        )
      )?.value ??
      '';

    const tempId = tempCandidate
      .replace(/[^A-Z0-9/-]+$/i, '')
      .replace(/-/g, '')
      .toUpperCase();
    const bgdId =
      text.match(/\b(BGD[A-Z0-9]{8,16})\b/)?.[1]?.toUpperCase() ?? '';

    const [bgdIds, tempAppIds] = await Promise.all([
      getBgdIds(),
      getTempAppIds(),
    ]);

    if (tempId && tempAppIds[profileId]?.id !== tempId) {
      await saveTempAppId(profileId, { at: Date.now(), id: tempId });
    }

    const existingBgd = bgdIds[profileId];
    if (
      bgdId &&
      (existingBgd?.id !== bgdId || (tempId && existingBgd?.temp !== tempId))
    ) {
      await saveBgdId(profileId, {
        at: Date.now(),
        id: bgdId,
        temp: tempId,
      });
    }
  } catch {
    // Non-fatal
  }
}

function buildPhotoUploadTasks(profile: TSProfile): FillTask[] {
  return [
    {
      config: FORM_SELECTORS.photoUpload.fields.photo,
      value: profile.photo ?? '',
      fileNameHint: profile.name,
    },
  ];
}

export async function hasEmptyPhotoUploadInput(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const customSelectors = await getCustomSelectors();
  const allowSingle = detectCurrentStep() === 'photo_upload';
  const input = findPhotoUploadInput(customSelectors, allowSingle);
  return Boolean(input && (!input.files || input.files.length === 0));
}

export interface AutofillPreviewItem {
  label: string;
  value: string;
}

function buildTasksForStep(
  detectedStep: VisaFormStep,
  profile: TSProfile,
  hasInlinePhoto: boolean
): FillTask[] {
  switch (detectedStep) {
    case 'step1_registration':
      return [
        ...buildStep1Tasks(profile),
        ...(hasInlinePhoto && profile.photo ? buildPhotoUploadTasks(profile) : []),
      ];
    case 'step2_applicant_passport':
      return [
        ...buildStep2Tasks(profile),
        ...(hasInlinePhoto && profile.photo ? buildPhotoUploadTasks(profile) : []),
      ];
    case 'step3_address_family_profession':
      return [
        ...buildStep3Tasks(profile),
        ...(hasInlinePhoto && profile.photo ? buildPhotoUploadTasks(profile) : []),
      ];
    case 'step4_visa_previous_saarc':
      return [
        ...buildStep4Tasks(profile),
        ...(hasInlinePhoto && profile.photo ? buildPhotoUploadTasks(profile) : []),
      ];
    case 'step4_additional_questions':
      return buildAdditionalQuestionsTasks();
    case 'photo_upload':
      return buildPhotoUploadTasks(profile);
    case 'document_upload':
      // Intentionally ignored: the portal's document-upload step is not auto-filled.
      return [];
    case 'ivac_payment':
      return buildIvacTasks(profile);
    case 'unknown':
      return [
        ...buildStep1Tasks(profile),
        ...buildStep2Tasks(profile),
        ...buildStep3Tasks(profile),
        ...buildStep4Tasks(profile),
        ...(profile.photo ? buildPhotoUploadTasks(profile) : []),
        ...buildIvacTasks(profile),
      ];
  }
}

function formatPreviewTaskValue(task: FillTask): string {
  if (typeof task.value === 'boolean') return task.value ? 'YES' : 'NO';
  if (typeof task.value !== 'string') return '';

  const raw = task.value.trim();
  if (!raw) return '';
  if (raw.startsWith('data:')) return '[photo attached]';

  if (typeof document !== 'undefined') {
    const el = findElement(task.config.selectors);
    if (el instanceof HTMLSelectElement) {
      const resolved = resolveSelectOptionValue(el, raw);
      const opt = resolved
        ? Array.from(el.options).find((o) => o.value === resolved)
        : undefined;
      if (opt?.text.trim()) return opt.text.trim();
    }
  }
  return raw;
}

/**
 * Returns every value that the current page would fill, for the widget's
 * "Check / Preview before autofill" panel.
 */
export function getAutofillPreview(
  profile: TSProfile,
  stepOverride?: VisaFormStep
): { detectedStep: VisaFormStep; items: AutofillPreviewItem[] } {
  const detectedStep =
    stepOverride && stepOverride !== 'unknown'
      ? stepOverride
      : detectCurrentStep();
  const hasInlinePhoto =
    typeof document !== 'undefined' &&
    Boolean(findPhotoUploadInput(undefined, false));
  const tasks = buildTasksForStep(detectedStep, profile, hasInlinePhoto);

  const items: AutofillPreviewItem[] = [];
  for (const task of tasks) {
    const value = formatPreviewTaskValue(task);
    if (!value) continue;
    items.push({ label: task.config.label, value });
  }

  return { detectedStep, items };
}

export async function autofillCurrentPage(
  profile: TSProfile,
  stepOverride?: VisaFormStep
): Promise<AutofillResult> {
  const detectedStep =
    stepOverride && stepOverride !== 'unknown'
      ? stepOverride
      : detectCurrentStep();

  const customSelectors = await getCustomSelectors();
  const hasInlinePhoto = Boolean(findPhotoUploadInput(customSelectors, false));

  const tasks = buildTasksForStep(detectedStep, profile, hasInlinePhoto);

  if (detectedStep === 'document_upload') {
    return {
      success: true,
      detectedStep,
      filledCount: 0,
      skippedCount: 0,
      errors: [],
      details: [],
    };
  }

  const outcomes = await runTasks(tasks, customSelectors);
  void capturePortalIdsIfPresent(profile.id);


  const filled = outcomes.filter((o) => o.status === 'filled');
  const skipped = outcomes.filter(
    (o) => o.status === 'skipped' || o.status === 'not_found'
  );
  const errors = outcomes
    .filter((o) => o.status === 'error')
    .map((o) => `${o.label}: ${o.reason ?? 'Unknown error'}`);

  if (
    detectedStep === 'photo_upload' &&
    !profile.photo?.trim() &&
    findPhotoUploadInput(customSelectors, true)
  ) {
    errors.push(
      'No photo saved for this applicant. Extract from Webfile PDF/Passport or add in Edit fields.'
    );
  }

  return {
    success: filled.length > 0 || errors.length === 0,
    detectedStep,
    filledCount: filled.length,
    skippedCount: skipped.length,
    errors,
    details: filled.map((o) => o.label),
  };
}

function matchOptionByOrderedAliases(
  selectEl: HTMLSelectElement,
  aliases: string[],
  excludeTerms: string[] = []
): HTMLOptionElement | null {
  const excludes = excludeTerms.map((t) => normalizeLoose(t)).filter(Boolean);
  const validOptions = Array.from(selectEl.options).filter((opt) => {
    if (isPlaceholderLabel(opt.text)) return false;
    const val = normalizeText(opt.value);
    if (!val || val === '-1') return false;
    const labelLoose = normalizeLoose(opt.text);
    if (excludes.some((ex) => labelLoose.includes(ex))) return false;
    return true;
  });

  for (const alias of aliases) {
    const normA = normalizeText(alias);
    const looseA = normalizeLoose(alias);

    const byVal = validOptions.find(
      (opt) =>
        normalizeText(opt.value) === normA ||
        normalizeLoose(opt.value) === looseA
    );
    if (byVal) return byVal;

    const byExactLabel = validOptions.find(
      (opt) =>
        normalizeText(opt.text) === normA ||
        normalizeLoose(opt.text) === looseA
    );
    if (byExactLabel) return byExactLabel;
  }

  for (const alias of aliases) {
    const looseA = normalizeLoose(alias);
    if (looseA.length < 2) continue;
    const byPartial = validOptions.find((opt) => {
      const labelLoose = normalizeLoose(opt.text);
      return labelLoose.includes(looseA) || looseA.includes(labelLoose);
    });
    if (byPartial) return byPartial;
  }

  return null;
}

export interface ApplyVisaPresetResult {
  ok: boolean;
  presetCode: VisaPresetCode;
  onPage: boolean;
  appliedVisaValue?: string;
  appliedVisaLabel?: string;
  appliedPurposeValue?: string;
  appliedPurposeLabel?: string;
  reason?: string;
}

/**
 * Selects Visa Type / Indian Visa for (`T1`, `M1`, `M2`, `B1`, `S1`, `X-Misc`)
 * directly on the current portal page, waits for dependent AJAX Purpose options
 * to load, and auto-selects the matching Purpose.
 */
export async function applyVisaPresetOnPage(
  code: VisaPresetCode
): Promise<ApplyVisaPresetResult> {
  const preset: VisaPresetConfig | undefined = VISA_PRESETS.find(
    (p) => p.code === code
  );
  if (!preset) {
    return {
      ok: false,
      presetCode: code,
      onPage: false,
      reason: `Unknown visa preset: ${code}`,
    };
  }

  const customSelectors = await getCustomSelectors();
  const step1VisaSelectors = resolveSelectorsWithCustom(
    FORM_SELECTORS.step1.fields.visa_service_id,
    customSelectors
  );
  const ivacVisaSelectors = resolveSelectorsWithCustom(
    FORM_SELECTORS.ivac.fields.visaType,
    customSelectors
  );
  const visaSelect = findElement([...step1VisaSelectors, ...ivacVisaSelectors]);

  if (!(visaSelect instanceof HTMLSelectElement)) {
    return {
      ok: false,
      presetCode: code,
      onPage: false,
      reason: 'Visa Type dropdown not found on this page.',
    };
  }

  const purposeSelectors = resolveSelectorsWithCustom(
    FORM_SELECTORS.step1.fields.purpose,
    customSelectors
  );
  const purposeBefore = findElement(purposeSelectors);
  const snapshot: DependentSelectSnapshot | undefined =
    purposeBefore instanceof HTMLSelectElement
      ? {
          hadParentChange: false,
          prevCount: purposeBefore.options.length,
          prevSecondOption: purposeBefore.options[1] ?? null,
        }
      : undefined;

  const matchedVisaOpt = matchOptionByOrderedAliases(
    visaSelect,
    preset.visaServiceAliases,
    preset.excludeVisaAliases
  );
  if (!matchedVisaOpt) {
    return {
      ok: false,
      presetCode: code,
      onPage: true,
      reason: `No option matched Visa Type "${preset.code}" on this page.`,
    };
  }

  const visaChanged = visaSelect.value !== matchedVisaOpt.value;
  dispatchFormEvents(visaSelect, ['focus']);
  if (visaChanged) {
    setNativeValue(visaSelect, matchedVisaOpt.value);
  }
  dispatchFormEvents(visaSelect, ['input', 'change', 'blur']);
  flashIndicator(visaSelect, 'rgba(16, 185, 129, 0.85)');

  if (snapshot) {
    snapshot.hadParentChange = visaChanged;
  }

  const purposeElAfterWait = await waitForSelectOptions(
    purposeSelectors,
    2600,
    snapshot
  );
  const purposeEl = purposeElAfterWait ?? findElement(purposeSelectors);

  let appliedPurposeValue: string | undefined;
  let appliedPurposeLabel: string | undefined;

  if (purposeEl instanceof HTMLSelectElement) {
    let matchedPurpose = matchOptionByOrderedAliases(
      purposeEl,
      preset.purposeAliases,
      preset.excludePurposeAliases
    );

    if (!matchedPurpose) {
      const nonPlaceholders = Array.from(purposeEl.options).filter((o) => {
        if (isPlaceholderLabel(o.text)) return false;
        const val = normalizeText(o.value);
        return Boolean(val) && val !== '-1';
      });
      if (nonPlaceholders.length === 1) {
        matchedPurpose = nonPlaceholders[0];
      } else if (nonPlaceholders.length > 0) {
        const nonExcluded = nonPlaceholders.filter((opt) => {
          const lbl = normalizeLoose(opt.text);
          return !(preset.excludePurposeAliases ?? []).some((ex) =>
            lbl.includes(normalizeLoose(ex))
          );
        });
        matchedPurpose = nonExcluded[0] ?? nonPlaceholders[0];
      }
    }

    if (matchedPurpose) {
      dispatchFormEvents(purposeEl, ['focus']);
      setNativeValue(purposeEl, matchedPurpose.value);
      dispatchFormEvents(purposeEl, ['input', 'change', 'blur']);
      flashIndicator(purposeEl, 'rgba(16, 185, 129, 0.85)');
      appliedPurposeValue = matchedPurpose.value;
      appliedPurposeLabel = matchedPurpose.text.trim();
    }
  } else if (
    purposeEl instanceof HTMLInputElement &&
    !purposeEl.disabled &&
    !purposeEl.readOnly
  ) {
    dispatchFormEvents(purposeEl, ['focus']);
    setNativeValue(purposeEl, preset.defaultPurpose);
    dispatchFormEvents(purposeEl, ['input', 'change', 'blur']);
    flashIndicator(purposeEl, 'rgba(16, 185, 129, 0.85)');
    appliedPurposeValue = preset.defaultPurpose;
    appliedPurposeLabel = preset.defaultPurpose;
  }

  return {
    ok: true,
    presetCode: code,
    onPage: true,
    appliedVisaValue: matchedVisaOpt.value,
    appliedVisaLabel: matchedVisaOpt.text.trim(),
    appliedPurposeValue,
    appliedPurposeLabel,
  };
}

export interface ApplyVisitingPurposeResult {
  ok: boolean;
  /** False when this page has neither a purpose nor a visa type dropdown. */
  onPage: boolean;
  reason?: string;
}

/**
 * Selects a visa type & purpose on the current page. The portal's Page 1 lists both
 * in one dropdown ("TOURIST VISA (T1) - ..."); other pages may have a visa type only.
 */
export async function applyVisitingPurposeOnPage(
  option: VisitingPurposeOption
): Promise<ApplyVisitingPurposeResult> {
  const customSelectors = await getCustomSelectors();
  const visaSelect = findElement([
    ...resolveSelectorsWithCustom(FORM_SELECTORS.step1.fields.visa_service_id, customSelectors),
    ...resolveSelectorsWithCustom(FORM_SELECTORS.ivac.fields.visaType, customSelectors),
  ]);
  const hasVisaSelect = visaSelect instanceof HTMLSelectElement;
  const isStep1 = detectCurrentStep() === 'step1_registration';
  if (!hasVisaSelect && !isStep1) return { ok: false, onPage: false };

  let typeReason: string | undefined;
  if (hasVisaSelect) {
    const preset = VISA_PRESETS.find((p) => p.code === option.code);
    if (preset) {
      typeReason = (await applyVisaPresetOnPage(preset.code)).reason;
    } else {
      const isAttendant = option.visaServiceId === '18';
      const typeName = option.shortLabel.replace(/\s*\([^)]*\)\s*$/, '');
      const match = matchOptionByOrderedAliases(
        visaSelect,
        isAttendant ? ['MEDICAL ATTENDANT VISA', 'MEDICAL ATTENDANT'] : [typeName],
        isAttendant ? [] : ['ATTENDANT']
      );
      if (match) {
        setNativeValue(visaSelect, match.value);
        dispatchFormEvents(visaSelect, ['focus', 'input', 'change', 'blur']);
        flashIndicator(visaSelect, 'rgba(16, 185, 129, 0.85)');
      } else {
        typeReason = `This page has no visa type matching ${option.shortLabel}.`;
      }
    }
  }

  const listsCode = Array.from(
    document.querySelectorAll('select option, .chosen-results li')
  ).some((el) => hasPurposeCode(el.textContent ?? '', option.code));
  if (listsCode || (isStep1 && !hasVisaSelect)) {
    const filled = await fillVisitingPurpose(option.fullText);
    return {
      ok: filled.success,
      onPage: true,
      reason: filled.success
        ? undefined
        : `${option.shortLabel} is not in this page's list yet. Fill Nationality first, then choose it again.`,
    };
  }
  return { ok: !typeReason, onPage: true, reason: typeReason };
}

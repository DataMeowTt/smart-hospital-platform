// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { FIELD_TEXT } from './viFields';
import { UI_TEXT } from './viInterface';

const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'];

// Text typed by people, and code, must be shown exactly as it was written.
const SKIP = 'script, style, textarea, pre, code, [contenteditable], [class*="_chatBubble_"], [class*="noteBody"]';

const dictionary = new Map<string, string>();
addText(FIELD_TEXT + UI_TEXT);

function addText(text: string): void {
  for (const line of text.split('\n')) {
    const separator = line.indexOf(' | ');
    if (separator > 0) {
      dictionary.set(line.slice(0, separator).toLowerCase(), line.slice(separator + 3));
    }
  }
}

const VERBS: Record<string, string> = {
  add: 'Thêm',
  'add group:': 'Thêm nhóm:',
  remove: 'Xóa',
  delete: 'Xóa',
  edit: 'Sửa',
  new: 'Tạo',
  create: 'Tạo',
  replace: 'Thay',
  show: 'Hiện',
  hide: 'Ẩn',
  pin: 'Ghim',
  unpin: 'Bỏ ghim',
  details: 'Chi tiết',
  'actions for': 'Thao tác cho',
  'resend subscriptions': 'Gửi lại đăng ký nhận sự kiện',
  'checkbox for': 'Chọn',
  'export as': 'Xuất dạng',
};
const VERB_PATTERN = new RegExp(`^(${Object.keys(VERBS).join('|')}) (.+)$`, 'i');
const REFERENCE_OR_ID = /^([A-Z][A-Za-z]+\/)?[0-9a-f-]{36}$/;

const UNITS: Record<string, string> = {
  second: 'giây',
  minute: 'phút',
  hour: 'giờ',
  day: 'ngày',
  week: 'tuần',
  month: 'tháng',
  year: 'năm',
};

const MONTHS = 'January February March April May June July August September October November December'.split(' ');

const PATTERNS: [RegExp, (...groups: string[]) => string][] = [
  // Calendar headings and times
  [new RegExp(`^(${MONTHS.join('|')}) (\\d{4})$`), (month, year) => `Tháng ${MONTHS.indexOf(month) + 1}, ${year}`],
  [/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\d{1,2})$/, (day, date) => `${translate(day)} ${date}`],
  [
    /^(\d{1,2})(?::(\d\d))? ?([ap])m$/i,
    (hour, minute, half) => `${(Number(hour) % 12) + (half.toLowerCase() === 'p' ? 12 : 0)}:${minute ?? '00'}`,
  ],
  [/^(.+) from (\d{1,2}\/\d{1,2}\/\d{4})$/, (title, date) => `${translate(title)} · ${date}`],
  [/^(Due|For:|Assigned to) (.+)$/, (label, value) => `${translate(label)} ${value}`],
  [/^of (~?[\d.,]+)$/, (total) => `trên ${total}`],
  [/^(\d+) (second|minute|hour|day|week|month|year)s? ago$/, (count, unit) => `${count} ${UNITS[unit]} trước`],
  [/^Uploaded: (.+)$/, (progress) => `Đã tải lên: ${progress}`],
  [/^Show all (\d+) entries$/, (count) => `Hiện cả ${count} mục`],
  [/^Target (type|name) (\d+)$/, (kind, index) => `${kind === 'type' ? 'Loại' : 'Tên'} đích ${index}`],
  [/^Target (\d.+)$/, (date) => `Mục tiêu ${date}`],
  [/^Started (\d.+)$/, (date) => `Bắt đầu ${date}`],
  [/^(Numerator|Denominator): (\d+)$/, (kind, count) => `${kind === 'Numerator' ? 'Tử số' : 'Mẫu số'}: ${count}`],
  [/^(\d+) invalid index(?:es)? detected$/, (count) => `Phát hiện ${count} chỉ mục không hợp lệ`],
  [/^(.+) \(Latest\)$/, (version) => `${version} (mới nhất)`],
  [/^Why is this unavailable\? (.+)$/, (reason) => `Vì sao không dùng được? ${reason}`],
  [/^Value set (\S+) is unavailable$/, (url) => `Không dùng được bộ giá trị ${url}`],
  [/^Conform resource to (.+)$/, (profile) => `Áp dụng hồ sơ chuẩn ${profile} cho bản ghi`],
  [/^(Authenticator app|Email) removed$/, (method) => `Đã gỡ ${translate(method)}`],
  [
    /^Reset (.+) MFA\. The member has been emailed a notice\.$/,
    (method) => `Đã đặt lại xác thực ${translate(method)}. Thành viên đã nhận được email thông báo.`,
  ],
];

/**
 * Translates one piece of interface text. Text that is not known is returned unchanged.
 * @param text - The English text.
 * @returns The Vietnamese text.
 */
export function translate(text: string): string {
  const core = text.replace(/\s+/g, ' ').trim();
  if (!core) {
    return text;
  }
  const result = translateCore(core);
  if (result === undefined) {
    return text;
  }
  return (/^\s+/.exec(text)?.[0] ?? '') + result + (/\s+$/.exec(text)?.[0] ?? '');
}

// Wording that depends on the page, keyed by the first part of the path
const PAGE_TEXT: Record<string, Record<string, string>> = {
  MedicationRequest: { requester: 'Bác sĩ kê thuốc' },
};

function translateCore(core: string): string | undefined {
  const page = PAGE_TEXT[window.location.pathname.split('/')[1]]?.[core.toLowerCase()];
  if (page !== undefined) {
    return page;
  }
  const exact = dictionary.get(core.toLowerCase());
  if (exact !== undefined) {
    return exact;
  }
  const verb = VERB_PATTERN.exec(core);
  if (verb) {
    const object = dictionary.get(verb[2].toLowerCase());
    if (object !== undefined) {
      return `${VERBS[verb[1].toLowerCase()]} ${object.charAt(0).toLowerCase()}${object.slice(1)}`;
    }
    if (REFERENCE_OR_ID.test(verb[2])) {
      return `${VERBS[verb[1].toLowerCase()]} ${verb[2]}`;
    }
  }
  for (const [pattern, build] of PATTERNS) {
    const match = pattern.exec(core);
    if (match) {
      return build(...match.slice(1));
    }
  }
  return undefined;
}

function translateTextNode(node: Text): void {
  const parent = node.parentElement;
  if (!parent || parent.closest(SKIP)) {
    return;
  }
  const result = translate(node.data);
  if (result === node.data) {
    return;
  }
  // Without a value attribute, the text of an option is also the value that gets submitted.
  if (parent instanceof HTMLOptionElement && !parent.hasAttribute('value')) {
    parent.setAttribute('value', parent.text);
  }
  node.data = result;
}

function translateAttributes(element: Element): void {
  for (const name of ATTRIBUTES) {
    const value = element.getAttribute(name);
    if (value) {
      const result = translate(value);
      if (result !== value) {
        element.setAttribute(name, result);
      }
    }
  }
}

function translateTree(root: Node): void {
  if (root instanceof Text) {
    translateTextNode(root);
    return;
  }
  if (!(root instanceof Element)) {
    return;
  }
  translateAttributes(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof Text) {
      translateTextNode(node);
    } else {
      translateAttributes(node as Element);
    }
  }
}

/**
 * Shows the app in Vietnamese.
 *
 * Most of the text comes from the shared component library, which has no translation support and is also used by
 * other apps. So the text is replaced in the page, right after React writes it and before the browser paints it.
 * @param extraText - More "English | Vietnamese" lines, which take precedence over the ones here.
 */
export function startVietnamese(extraText = ''): void {
  addText(extraText);
  document.documentElement.lang = 'vi';
  setVietnameseDates();
  translateTree(document.body);
  new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') {
        translateTextNode(mutation.target as Text);
      } else if (mutation.type === 'attributes') {
        translateAttributes(mutation.target as Element);
      } else {
        mutation.addedNodes.forEach(translateTree);
      }
    }
  }).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRIBUTES,
  });
}

// The Medplum components do not accept a locale, so the default is changed on Date itself.
function setVietnameseDates(): void {
  for (const method of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
    const original = Date.prototype[method];
    // eslint-disable-next-line no-extend-native
    Date.prototype[method] = function (locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string {
      const unspecified = locales === undefined || (Array.isArray(locales) && locales.length === 0);
      return original.call(this, unspecified ? 'vi-VN' : locales, options);
    };
  }
}

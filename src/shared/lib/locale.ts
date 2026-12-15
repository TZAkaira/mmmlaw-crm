/**
 * App-wide language setup, run once at startup (main.tsx). The language only changes
 * through a page reload (see switchLanguage), so everything here is applied once.
 *
 * - <html lang/dir>: so dialogs, dropdowns and toasts rendered in portals also flip to RTL.
 * - Dates: in Arabic, every Date#toLocale*String call shows the Gregorian date with Arabic
 *   month names plus the Hijri (Umm al-Qura) date, e.g. "١٥ ديسمبر ٢٠٢٦ (٢٤ جمادى الآخرة ١٤٤٨ هـ)".
 *   In English, dates use en-US. Callers' locale arguments are overridden so that a
 *   hard-coded 'ar-SA' or 'en-US' never shows the wrong language.
 * - Server messages: English API messages are translated to Arabic in Arabic mode.
 */
import { getCurrentLanguage } from '@/shared/copy';
import { translateServerMessage } from '@/shared/copy/serverMessages';

const ARABIC_GREGORIAN = 'ar-SA-u-ca-gregory';
const ARABIC_HIJRI = 'ar-SA-u-ca-islamic-umalqura';
const ENGLISH = 'en-US';

const isArabic = () => getCurrentLanguage() === 'ar';

export function applyDocumentLanguage(): void {
  const arabic = isArabic();
  document.documentElement.lang = arabic ? 'ar-SA' : 'en';
  document.documentElement.dir = arabic ? 'rtl' : 'ltr';
}

const hijriFormatter = new Intl.DateTimeFormat(ARABIC_HIJRI, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function hijriSuffix(date: Date, options?: Intl.DateTimeFormatOptions): string {
  try {
    const hijri = options?.timeZone
      ? new Intl.DateTimeFormat(ARABIC_HIJRI, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: options.timeZone,
        }).format(date)
      : hijriFormatter.format(date);
    return ` (${hijri})`;
  } catch {
    return '';
  }
}

/** Only full dates (day + month + year) get the Hijri date appended. */
function isFullDate(options: Intl.DateTimeFormatOptions | undefined, kind: 'date' | 'datetime'): boolean {
  if (!options) return true;
  if (options.dateStyle) return true;
  const hasDay = !!options.day;
  const hasMonth = !!options.month;
  const hasYear = !!options.year;
  if (hasDay || hasMonth || hasYear || options.weekday) return hasDay && hasMonth && hasYear;
  // No date fields at all → the default full date (toLocaleDateString / toLocaleString).
  return kind === 'date' || !(options.hour || options.minute || options.second || options.timeStyle);
}

let datesInstalled = false;

export function installDateFormatting(): void {
  if (datesInstalled) return;
  datesInstalled = true;

  const originalDate = Date.prototype.toLocaleDateString;
  const originalString = Date.prototype.toLocaleString;
  const originalTime = Date.prototype.toLocaleTimeString;

  Date.prototype.toLocaleDateString = function (
    this: Date,
    _locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions
  ): string {
    if (Number.isNaN(this.getTime())) return originalDate.call(this, ENGLISH, options);
    if (!isArabic()) return originalDate.call(this, ENGLISH, options);
    const opts = options && Object.keys(options).length > 0 ? options : { day: 'numeric', month: 'long', year: 'numeric' } as const;
    const text = originalDate.call(this, ARABIC_GREGORIAN, opts);
    return isFullDate(opts, 'date') ? text + hijriSuffix(this, opts) : text;
  };

  Date.prototype.toLocaleString = function (
    this: Date,
    _locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions
  ): string {
    if (Number.isNaN(this.getTime())) return originalString.call(this, ENGLISH, options);
    if (!isArabic()) return originalString.call(this, ENGLISH, options);
    const opts =
      options && Object.keys(options).length > 0
        ? options
        : ({ day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' } as const);
    const text = originalString.call(this, ARABIC_GREGORIAN, opts);
    return isFullDate(opts, 'datetime') ? text + hijriSuffix(this, opts) : text;
  };

  Date.prototype.toLocaleTimeString = function (
    this: Date,
    _locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions
  ): string {
    return originalTime.call(this, isArabic() ? ARABIC_GREGORIAN : ENGLISH, options);
  };
}

let messagesInstalled = false;

/** Translate the `message` field of /api JSON responses when the UI is in Arabic. */
export function installServerMessageTranslation(): void {
  if (messagesInstalled || typeof Response === 'undefined') return;
  messagesInstalled = true;

  const originalJson = Response.prototype.json;
  Response.prototype.json = async function (this: Response) {
    const data = await originalJson.call(this);
    if (isArabic() && data && typeof data === 'object' && this.url.includes('/api/')) {
      const body = data as { message?: unknown; error?: unknown };
      if (typeof body.message === 'string') body.message = translateServerMessage(body.message);
      if (typeof body.error === 'string') body.error = translateServerMessage(body.error);
    }
    return data;
  };
}

export function setupLocale(): void {
  applyDocumentLanguage();
  installDateFormatting();
  installServerMessageTranslation();
}

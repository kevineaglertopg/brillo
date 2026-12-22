/**
 * Hides contact details in booking chats between hosts and cleaners.
 *
 * Why: arranging cleanings outside the app is the main way a marketplace loses
 * both sides (and the guarantee that protects them). It also keeps cleaners'
 * personal phones private. Staff messages are not masked.
 */
export const CONTACT_PLACEHOLDER = '[dato de contacto oculto]';

const EMAIL = /[A-Z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[A-Z0-9.-]+\s*\.\s*[A-Z]{2,}/gi;
const LINKS = /\b(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|instagram\.com|m\.me)\/\S*/gi;
// 8+ digits, optionally separated by spaces, dots, dashes or parentheses, optional +56 prefix
const PHONE = /(?:\+\s*\d{1,3}[\s.-]*)?(?:\(?\d\)?[\s.-]*){8,}/g;

/** Returns the masked text and whether anything was hidden. */
export function maskContacts(text: string): { text: string; masked: boolean } {
  let masked = false;
  const hide = () => {
    masked = true;
    return CONTACT_PLACEHOLDER;
  };
  const out = text
    .replace(LINKS, hide)
    .replace(EMAIL, hide)
    .replace(PHONE, (m) => {
      // keep times, amounts and dates such as "$45.000", "12-01-2027" or "11:00": a phone has at least 8 digits
      // and is not a CLP amount with thousands separators
      const digits = m.replace(/\D/g, '');
      if (digits.length < 8) return m;
      if (/^\s*\d{1,3}(\.\d{3})+\s*$/.test(m)) return m;
      if (/^\s*\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\s*$/.test(m)) return m; // a date
      return hide() + (/\s$/.test(m) ? ' ' : '');
    });
  return { text: out, masked };
}

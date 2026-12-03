/**
 * Bangladeshi mobile numbers in order forms.
 *
 * Customers type or paste the number in many ways: 01784184222, +8801784184222, 8801784184222,
 * 01784-184222, Bengali digits (০১৭...), or with spaces. Orders keep one spelling: 01XXXXXXXXX.
 */

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

function digitsOf(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/\D/g, '');
}

/**
 * For the phone box while the customer types: drops a +88 / 88 country code so the 11 digits
 * of the number all fit, and never cuts a number short.
 */
export function typingBdPhone(raw: unknown): string {
  const d = digitsOf(raw);
  if (d === '8' || d === '88') return d; // country code still being typed
  if (d.startsWith('880')) return d.slice(2, 13); // +880 1XXXXXXXXX -> 01XXXXXXXXX
  if (d.startsWith('88') && d.length > 11) return d.slice(2, 13);
  return d.slice(0, 11);
}

/** The number as 01XXXXXXXXX, or '' when it is not a full Bangladeshi mobile number. */
export function toLocalBdMobile(raw: unknown): string {
  let d = digitsOf(raw);
  if (d.startsWith('880')) d = d.slice(2);
  else if (d.startsWith('88') && d.length === 13) d = d.slice(2);
  if (d.length === 10 && d.startsWith('1')) d = '0' + d;
  return /^01[3-9]\d{8}$/.test(d) ? d : '';
}

export const BD_PHONE_ERROR = 'সঠিক মোবাইল নম্বর দিন: 01 দিয়ে শুরু, মোট ১১ সংখ্যা (যেমন 01712345678)';

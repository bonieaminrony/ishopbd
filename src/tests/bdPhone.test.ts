import { describe, expect, it } from 'vitest';
import { toLocalBdMobile, typingBdPhone } from '../utils/bdPhone';

/** Types the text one character at a time through the phone box. */
function typeIntoBox(text: string): string {
  let box = '';
  for (const ch of text) box = typingBdPhone(box + ch);
  return box;
}

describe('Bangladeshi phone numbers in order forms', () => {
  it('keeps the whole number when the customer types +88 first', () => {
    expect(typeIntoBox('+8801784184222')).toBe('01784184222');
    expect(typeIntoBox('8801784184222')).toBe('01784184222');
    expect(typeIntoBox('+880 1784-184222')).toBe('01784184222');
  });

  it('keeps an ordinary number and stops at 11 digits', () => {
    expect(typeIntoBox('01784184222')).toBe('01784184222');
    expect(typeIntoBox('017841842229')).toBe('01784184222');
    expect(typeIntoBox('০১৭৮৪১৮৪২২২')).toBe('01784184222');
  });

  it('handles a pasted or autofilled number', () => {
    expect(typingBdPhone('+8801784184222')).toBe('01784184222');
    expect(typingBdPhone('+88 017 8418 4222')).toBe('01784184222');
  });

  it('accepts only full mobile numbers when ordering', () => {
    expect(toLocalBdMobile('+8801784184222')).toBe('01784184222');
    expect(toLocalBdMobile('1784184222')).toBe('01784184222');
    expect(toLocalBdMobile('01784184222')).toBe('01784184222');
    // the order in the screenshot: only 9 digits after +88
    expect(toLocalBdMobile('+88017841842')).toBe('');
    expect(toLocalBdMobile('88017841842')).toBe('');
    expect(toLocalBdMobile('0178418422')).toBe('');
    expect(toLocalBdMobile('01284184222')).toBe('');
  });
});

import { describe, it, expect } from 'vitest';
import { pickVoiceMime, micErrorMessage, fmtVoiceTime } from './useVoiceRecorder';
import { chatDisplayName } from '../components/admin/AdminSupportTab';

describe('voice messages', () => {
  it('prefers MP4/AAC so iPhones can play it', () => {
    expect(pickVoiceMime((t) => t.startsWith('audio/mp4') || t.startsWith('audio/webm'))).toBe('audio/mp4;codecs=mp4a.40.2');
    expect(pickVoiceMime((t) => t.startsWith('audio/webm'))).toBe('audio/webm;codecs=opus');
    expect(pickVoiceMime(() => false)).toBeUndefined();
  });
  it('explains a blocked microphone in Bangla', () => {
    expect(micErrorMessage({ name: 'NotAllowedError' })).toContain('অনুমতি');
    expect(micErrorMessage({ name: 'NotFoundError' })).toContain('মাইক্রোফোন');
  });
  it('formats time', () => {
    expect(fmtVoiceTime(65)).toBe('1:05');
  });
});

describe('chat names', () => {
  it('never shows a bare Guest', () => {
    expect(chatDisplayName({ id: 'guest_abc12345', userName: 'Guest', messages: [] })).toBe('নাম দেয়নি · #12345');
    expect(chatDisplayName({ id: 'x', userName: 'Guest', messages: [{ isAdmin: false, senderName: 'Rahim' }] })).toBe('Rahim');
    expect(chatDisplayName({ id: 'x', userName: 'Karim' })).toBe('Karim');
  });
});

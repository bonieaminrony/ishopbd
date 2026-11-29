import { useCallback, useEffect, useRef, useState } from 'react';

// Voice messages for the support chat (customer and admin).
// - Records AAC/MP4 when the browser can (plays on iPhone and Android alike), otherwise WebM/Ogg.
// - Low bitrate and a time limit, so a voice note stays small inside the chat record.
// - Always releases the microphone when recording ends.

export const MAX_VOICE_SECONDS = 60;
const MAX_DATA_URL_CHARS = 700_000; // ~500 KB of audio

const MIME_PREFERENCE = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/aac',
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
];

export function pickVoiceMime(isSupported: (t: string) => boolean): string | undefined {
  return MIME_PREFERENCE.find((t) => {
    try {
      return isSupported(t);
    } catch {
      return false;
    }
  });
}

/** Plain-language reason when the microphone cannot be used. */
export function micErrorMessage(err: any): string {
  const name = String(err?.name || '');
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/FBAN|FBAV|Instagram|Messenger/i.test(ua)) {
    return 'ফেসবুক/মেসেঞ্জারের ভেতরের ব্রাউজারে ভয়েস রেকর্ড হয় না। উপরের ⋮ মেনু থেকে Chrome-এ খুলে চেষ্টা করুন।';
  }
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজারের ঠিকানার পাশের 🔒 চিহ্নে চাপ দিয়ে মাইক্রোফোন Allow করুন।';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'কোনো মাইক্রোফোন পাওয়া যায়নি।';
  if (name === 'NotReadableError') return 'মাইক্রোফোন অন্য কোনো অ্যাপ ব্যবহার করছে। সেটা বন্ধ করে আবার চেষ্টা করুন।';
  if (name === 'Unsupported') return 'এই ব্রাউজারে ভয়েস রেকর্ড করা যায় না। Chrome বা Safari-র নতুন ভার্সন ব্যবহার করুন।';
  return 'ভয়েস রেকর্ড শুরু করা যায়নি। আবার চেষ্টা করুন।';
}

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

export interface VoiceRecorder {
  isRecording: boolean;
  seconds: number;
  isSending: boolean;
  error: string;
  /** a finished recording waiting to be listened to, then sent or thrown away */
  pending: { url: string; seconds: number } | null;
  start: () => Promise<void>;
  /** stop recording; the recording waits in `pending` (nothing is sent yet) */
  stop: () => void;
  /** stop and throw away */
  cancel: () => void;
  /** send the pending recording */
  send: () => Promise<void>;
  /** throw away the pending recording */
  discard: () => void;
  clearError: () => void;
}

export function useVoiceRecorder(onRecorded: (audioDataUrl: string, seconds: number) => Promise<void> | void): VoiceRecorder {
  const [isRecording, setIsRecording] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<{ url: string; seconds: number } | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const onRecordedRef = useRef(onRecorded);
  onRecordedRef.current = onRecorded;

  const releaseMic = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => () => {
    cancelledRef.current = true;
    try {
      recRef.current?.state === 'recording' && recRef.current.stop();
    } catch {}
    releaseMic();
  }, []);

  const stop = useCallback(() => {
    const rec = recRef.current;
    if (rec && rec.state === 'recording') rec.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    stop();
  }, [stop]);

  const send = useCallback(async () => {
    if (!pending) return;
    setIsSending(true);
    try {
      await onRecordedRef.current(pending.url, pending.seconds);
      setPending(null);
    } catch {
      setError('ভয়েস মেসেজ পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।');
    } finally {
      setIsSending(false);
    }
  }, [pending]);

  const discard = useCallback(() => setPending(null), []);

  const start = useCallback(async () => {
    setError('');
    setPending(null);
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(micErrorMessage({ name: 'Unsupported' }));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const mimeType = pickVoiceMime((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32000 });
      chunksRef.current = [];
      cancelledRef.current = false;
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        const secs = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        releaseMic();
        setIsRecording(false);
        recRef.current = null;
        if (cancelledRef.current || chunksRef.current.length === 0) return;
        if (secs < 1) return;
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || mimeType || 'audio/webm' });
        try {
          const url = await blobToDataUrl(blob);
          if (url.length > MAX_DATA_URL_CHARS) {
            setError('ভয়েস মেসেজটা অনেক বড় হয়ে গেছে। একটু ছোট করে আবার রেকর্ড করুন।');
            return;
          }
          // Not sent yet: the sender listens first, then sends or deletes it
          setPending({ url, seconds: secs });
        } catch {
          setError('রেকর্ড প্রসেস করা যায়নি। আবার চেষ্টা করুন।');
        }
      };
      rec.start(1000);
      recRef.current = rec;
      startedAtRef.current = Date.now();
      setSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setSeconds(s);
        if (s >= MAX_VOICE_SECONDS) rec.state === 'recording' && rec.stop();
      }, 250);
    } catch (err) {
      releaseMic();
      setIsRecording(false);
      setError(micErrorMessage(err));
    }
  }, []);

  return { isRecording, seconds, isSending, error, pending, start, stop, cancel, send, discard, clearError: () => setError('') };
}

export const fmtVoiceTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

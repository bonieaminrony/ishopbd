import React from 'react';
import { Loader2, Mic, Send, Square, Trash2 } from 'lucide-react';
import { fmtVoiceTime, MAX_VOICE_SECONDS, VoiceRecorder } from '../../utils/useVoiceRecorder';

/**
 * Shown in place of the text box while recording, and afterwards to listen before sending.
 * Nothing reaches the other person until "পাঠান" is pressed.
 */
export function RecordingBar({ rec }: { rec: VoiceRecorder; compact?: boolean }) {
  if (rec.pending) {
    return (
      <div className="w-full space-y-2" role="group" aria-label="ভয়েস মেসেজ পাঠানোর আগে শুনে নিন">
        <audio src={rec.pending.url} controls preload="metadata" className="block w-full h-10" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={rec.discard}
            disabled={rec.isSending}
            className="flex-1 h-11 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Trash2 size={16} /> মুছে ফেলুন
          </button>
          <button
            type="button"
            onClick={rec.send}
            disabled={rec.isSending}
            className="flex-1 h-11 rounded-xl bg-primary text-white text-sm font-bold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            {rec.isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} পাঠান ({fmtVoiceTime(rec.pending.seconds)})
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 w-full" role="status" aria-live="polite">
      <button
        type="button"
        onClick={rec.cancel}
        className="h-11 px-3 shrink-0 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold flex items-center gap-1.5 cursor-pointer"
        aria-label="রেকর্ড বাতিল, কিছু পাঠানো হবে না"
      >
        <Trash2 size={16} /> বাতিল
      </button>
      <div className="flex-1 min-w-0 h-11 rounded-xl bg-red-50 border border-red-200 px-3 flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
        <span className="text-sm font-bold text-red-600 tabular-nums">{fmtVoiceTime(rec.seconds)}</span>
        <span className="text-xs text-gray-500 truncate">/ {fmtVoiceTime(MAX_VOICE_SECONDS)}</span>
      </div>
      <button
        type="button"
        onClick={rec.stop}
        className="h-11 px-3 shrink-0 rounded-xl bg-gray-900 text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
        aria-label="রেকর্ড থামান (পাঠানোর আগে শুনতে পারবেন)"
      >
        <Square size={14} /> থামান
      </button>
    </div>
  );
}

/** A voice message inside a chat bubble. */
export function VoicePlayer({ src, seconds, light = false }: { src: string; seconds?: number; light?: boolean }) {
  return (
    <div className="space-y-1.5 min-w-[220px]">
      <div className={`flex items-center gap-1.5 text-[11px] font-bold ${light ? 'text-white/80' : 'text-gray-500'}`}>
        <Mic size={12} /> ভয়েস মেসেজ{seconds ? ` · ${fmtVoiceTime(seconds)}` : ''}
      </div>
      <audio src={src} controls preload="metadata" className="block w-full h-10 rounded-full" />
    </div>
  );
}

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Headset, X, TrendingUp, Mic, Heart, ThumbsUp, Camera, Send, UserRound, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { deleteChatMessage } from '../utils/chatMessages';
import { useVoiceRecorder } from '../utils/useVoiceRecorder';
import { RecordingBar, VoicePlayer } from './chat/VoiceUI';
import { normalizeBdPhone } from '../utils/courierDisplay';

export interface ChatModalProps {
  setIsChatOpen: any;
  chatMessages: any;
  user: any;
  sessionId: any;
  handleToggleReaction: any;
  setChatReplyingTo: any;
  chatEndRef: any;
  chatReplyingTo: any;
  handleSendMessage: any;
  handleImageUpload: any;
  chatMessage: any;
  setChatMessage: any;
  handleVoiceToggle: any;
  isRecording: any;
  isChatOpen: any;
  /** name + number the customer gave (or the shop already knows) */
  chatIdentity?: { name: string; phone: string };
  saveChatIdentity?: (identity: { name: string; phone: string }) => Promise<void> | void;
}

const validName = (n: string) => n.trim().length >= 2;
const validPhone = (p: string) => /^01[3-9]\d{8}$/.test(normalizeBdPhone(p || ''));

/** Asked once before the first message, so every chat has a name and a number. */
function IdentityForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: { name: string; phone: string };
  onSave: (v: { name: string; phone: string }) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial.name || '');
  const [phone, setPhone] = useState(initial.phone || '');
  const [touched, setTouched] = useState(false);
  const ok = validName(name) && validPhone(phone);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (ok) onSave({ name, phone });
      }}
      className="p-4 bg-white border-t border-gray-100 space-y-2.5 shrink-0"
    >
      <p className="text-sm font-bold text-secondary">আপনার নাম ও মোবাইল নম্বর দিন</p>
      <p className="text-xs text-gray-500 -mt-1.5">যাতে আমরা আপনাকে চিনে উত্তর দিতে পারি।</p>
      <div className="grid grid-cols-1 gap-2">
        <input
          type="text"
          autoComplete="name"
          aria-label="আপনার নাম"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="আপনার নাম"
          className={`w-full h-12 bg-gray-50 border rounded-xl px-4 text-[15px] outline-none focus:border-primary ${touched && !validName(name) ? 'border-red-400' : 'border-gray-200'}`}
        />
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          aria-label="মোবাইল নম্বর"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="01XXXXXXXXX"
          className={`w-full h-12 bg-gray-50 border rounded-xl px-4 text-[15px] outline-none focus:border-primary ${touched && !validPhone(phone) ? 'border-red-400' : 'border-gray-200'}`}
        />
      </div>
      {touched && !ok && (
        <p className="text-xs text-red-500">
          {!validName(name) ? 'নাম লিখুন। ' : ''}
          {!validPhone(phone) ? 'সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন।' : ''}
        </p>
      )}
      <div className="flex gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="h-12 px-4 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold">
            বাতিল
          </button>
        )}
        <button type="submit" className="flex-1 h-12 rounded-xl bg-primary text-white text-sm font-bold">
          চ্যাট শুরু করুন
        </button>
      </div>
    </form>
  );
}

export default function ChatModal(props: ChatModalProps) {
  const {
    setIsChatOpen,
    chatMessages,
    user,
    sessionId,
    handleToggleReaction,
    setChatReplyingTo,
    chatEndRef,
    chatReplyingTo,
    handleSendMessage,
    handleImageUpload,
    chatMessage,
    setChatMessage,
    handleVoiceToggle,
    isRecording,
    isChatOpen,
    chatIdentity = { name: '', phone: '' },
    saveChatIdentity,
  } = props;
  const [editingIdentity, setEditingIdentity] = useState(false);
  const hasIdentity = validName(chatIdentity.name) && validPhone(chatIdentity.phone);
  const rec = useVoiceRecorder((audio, secs) => handleVoiceToggle(audio, secs));

  return (
    <>
      {isChatOpen && (
        <div className="fixed inset-0 z-[100] flex items-end justify-end md:p-6 pointer-events-none">
          <motion.div
            initial={{ opacity: 0, y: 100, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 100, scale: 0.9 }}
            className="w-full md:w-[400px] h-[85vh] max-h-[650px] md:h-[600px] bg-white rounded-t-3xl md:rounded-[2.5rem] shadow-2xl flex flex-col pointer-events-auto overflow-hidden relative pb-[env(safe-area-inset-bottom,0px)]"
          >
            {/* Chat Header */}
            <div className="bg-primary p-6 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center">
                  <Headset size={24} />
                </div>
                <div>
                  <h3 className="font-black text-lg">i SHOP BD Support</h3>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                    <span className="text-[10px] font-bold text-white/70 uppercase tracking-widest">
                      AI Assistant Online
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setIsChatOpen(false)}
                className="p-2 hover:bg-white/10 rounded-xl transition-colors"
              >
                <X />
              </button>
            </div>
            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-gray-50/50">
              {chatMessages.length === 0 && (
                <div className="text-center py-10 px-6">
                  <div className="w-16 h-16 bg-red-50 text-primary rounded-3xl flex items-center justify-center mx-auto mb-4">
                    <TrendingUp size={24} />
                  </div>
                  <p className="text-sm font-bold text-secondary mb-1">
                    কীভাবে সাহায্য করতে পারি?
                  </p>
                  <p className="text-xs text-gray-400 leading-relaxed">
                    পণ্য, অর্ডার বা ডেলিভারি নিয়ে যেকোনো প্রশ্ন লিখুন, অথবা 🎤 চেপে ভয়েস মেসেজ পাঠান।
                  </p>
                </div>
              )}
              {chatMessages.map((msg: any, idx: number) => {
                const isMe = msg.senderId === (user?.uid || sessionId);
                
                return (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, x: isMe ? 20 : -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                  >
                    <div className="flex flex-col gap-1 max-w-[85%]">
                      <div
                        className={`px-4 py-3 rounded-2xl shadow-sm text-sm font-medium relative ${
                          isMe
                            ? "bg-primary text-white rounded-tr-none"
                            : "bg-white text-secondary border border-gray-100 rounded-tl-none"
                        }`}
                      >
                        {msg.replyTo && (
                          <div className={`text-[10px] p-2 rounded-lg mb-2 opacity-80 border-l-2 ${isMe ? 'bg-black/20 border-white/30' : 'bg-gray-100 border-primary/30'}`}>
                            <span className="font-bold">Replying to:</span> {msg.replyTo}
                          </div>
                        )}
                        {msg.text}
                        {msg.image && (
                          <img loading="lazy"
                            src={msg.image}
                            className="w-full rounded-lg mt-2"
                            alt="Upload"
                          />
                        )}
                        {msg.audio && <VoicePlayer src={msg.audio} seconds={msg.audioSeconds} light={isMe} />}
                        {/* Reactions (Visible for user) */}
                        {msg.reactions && (Object.values(msg.reactions).some((v: any) => v)) && (
                          <div className={`absolute -bottom-2 ${isMe ? 'right-2' : 'left-2'} flex gap-1 bg-white shadow-xl border border-gray-100 rounded-full px-1.5 py-0.5 scale-75 origin-top z-10`}>
                            {msg.reactions.love && <span className="text-red-500 animate-bounce">❤️</span>}
                            {msg.reactions.like && <span className="text-blue-500 animate-bounce">👍</span>}
                          </div>
                        )}
                      </div>
                      <div className={`flex items-center gap-2 ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <span className={`text-[8px] font-bold text-gray-300 ${isMe ? 'text-right mr-1' : 'ml-1'}`}>
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {isMe && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm('এই মেসেজটা মুছে ফেলবেন?')) return;
                              try {
                                await deleteChatMessage(user?.uid || sessionId, msg);
                                toast.success('মেসেজ মুছে ফেলা হয়েছে');
                              } catch {
                                toast.error('মোছা যায়নি, আবার চেষ্টা করুন');
                              }
                            }}
                            className="h-6 px-1.5 rounded-full text-[10px] font-bold text-gray-400 hover:text-red-500 flex items-center gap-1"
                            aria-label="আমার মেসেজ মুছুন"
                          >
                            <Trash2 size={11} /> মুছুন
                          </button>
                        )}
                        {!isMe && (
                          <div className="flex gap-1">
                            <button 
                              onClick={() => handleToggleReaction(user?.uid || sessionId, idx, 'love')}
                              className={`p-1 rounded-full transition-all ${msg.reactions?.love ? 'bg-red-50 text-red-500 scale-110 shadow-sm' : 'text-gray-300 hover:bg-gray-100 hover:text-red-400'}`}
                            >
                              <Heart size={10} fill={msg.reactions?.love ? "currentColor" : "none"} />
                            </button>
                            <button 
                              onClick={() => handleToggleReaction(user?.uid || sessionId, idx, 'like')}
                              className={`p-1 rounded-full transition-all ${msg.reactions?.like ? 'bg-blue-50 text-blue-500 scale-110 shadow-sm' : 'text-gray-300 hover:bg-gray-100 hover:text-blue-400'}`}
                            >
                              <ThumbsUp size={10} fill={msg.reactions?.like ? "currentColor" : "none"} />
                            </button>
                            <button 
                              onClick={() => setChatReplyingTo(msg)}
                              className="text-[8px] text-primary bg-primary/5 px-2 py-0.5 rounded-full hover:bg-primary/10 font-bold ml-1 transition-colors"
                            >
                              Reply
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
              <div ref={chatEndRef} />
            </div>
            {/* Chat Input */}
            {chatReplyingTo && (
              <div className="px-4 py-2 bg-gray-50 border-t flex justify-between items-center text-xs text-gray-500 font-medium">
                <div className="line-clamp-1 border-l-2 border-primary pl-2"><span className="font-bold mr-1">Replying to:</span> {chatReplyingTo.text || "Media"}</div>
                <button type="button" onClick={() => setChatReplyingTo(null)} className="hover:text-red-500"><X size={14} /></button>
              </div>
            )}
            {!hasIdentity || editingIdentity ? (
              <IdentityForm
                initial={chatIdentity}
                onCancel={hasIdentity ? () => setEditingIdentity(false) : undefined}
                onSave={async (v) => {
                  await saveChatIdentity?.(v);
                  setEditingIdentity(false);
                }}
              />
            ) : (
              <>
                <div className="px-4 pt-2 bg-white border-t border-gray-100 flex items-center gap-1.5 text-[11px] text-gray-500">
                  <UserRound size={12} />
                  <span className="truncate">
                    {chatIdentity.name} · {chatIdentity.phone}
                  </span>
                  <button type="button" onClick={() => setEditingIdentity(true)} className="ml-auto font-bold text-primary shrink-0">
                    বদলান
                  </button>
                </div>
                {rec.error && (
                  <div className="mx-4 mt-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-600 flex items-start gap-2">
                    <span className="flex-1">{rec.error}</span>
                    <button type="button" onClick={rec.clearError} aria-label="বন্ধ করুন" className="shrink-0">
                      <X size={14} />
                    </button>
                  </div>
                )}
                {rec.isRecording || rec.pending ? (
                  <div className="p-4 bg-white shrink-0">
                    <RecordingBar rec={rec} />
                  </div>
                ) : (
            <form
                  onSubmit={handleSendMessage}
                  className="p-4 pt-2 bg-white flex items-center gap-2 shrink-0"
                >
                  <div className="flex-1 relative flex items-center gap-2">
                    <div className="relative">
                      <input
                        id="chat-image-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageUpload}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          document.getElementById("chat-image-upload")?.click()
                        }
                        className="p-2 text-gray-400 hover:text-primary transition-colors hover:bg-gray-50 rounded-xl"
                      >
                        <Camera size={20} />
                      </button>
                    </div>
                    <div className="flex-1 relative">
                      <input
                        type="text"
                        value={chatMessage}
                        onChange={(e) => setChatMessage(e.target.value)}
                        placeholder={rec.isSending ? "ভয়েস পাঠানো হচ্ছে…" : "মেসেজ লিখুন..."}
                        className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3.5 pl-4 pr-12 text-base md:text-sm font-medium focus:border-primary outline-none transition-all"
                      />
                      <button
                        type="button"
                        onClick={rec.start}
                        disabled={rec.isSending}
                        aria-label="ভয়েস মেসেজ রেকর্ড করুন"
                        title="ভয়েস মেসেজ"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-xl text-gray-500 hover:text-primary disabled:opacity-50 transition-colors"
                      >
                        <Mic size={19} />
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={!chatMessage.trim()}
                    className="w-12 h-12 bg-primary text-white rounded-2xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20 disabled:opacity-50"
                  >
                    <Send size={20} />
                  </button>
                </form>
                )}
              </>
            )}
          </motion.div>
        </div>
      )}
    </>
  );
}

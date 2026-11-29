import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

const sameMessage = (a: any, b: any) =>
  a?.id && b?.id ? a.id === b.id : a?.createdAt === b?.createdAt && a?.senderId === b?.senderId;

/** Short text for the chat list after a change */
export const lastMessageText = (m: any): string =>
  !m ? '' : m.text ? String(m.text) : m.audio ? '🎤 ভয়েস মেসেজ' : m.image ? '📷 ছবি' : '';

/** Remove one message from a support chat (admin). Returns the messages left. */
export async function deleteChatMessage(chatId: string, msg: any): Promise<any[]> {
  const ref = doc(db, 'support_chats', chatId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return [];
  const messages: any[] = (snap.data() as any).messages || [];
  const idx = messages.findIndex((m) => sameMessage(m, msg));
  if (idx < 0) return messages;
  const left = messages.filter((_, i) => i !== idx);
  const last = left[left.length - 1];
  await updateDoc(ref, {
    messages: left,
    lastMessage: lastMessageText(last),
    ...(last?.createdAt ? { lastMessageAt: last.createdAt } : {}),
  });
  return left;
}

// ============================================================
// Sender signature for replies written in the inbox.
//
// Each user switches it on for themselves in Settings → Your profile
// (`profiles.message_signature_enabled`, migration 070). The format
// matches what the internal dashboard appends to its own replies.
// ============================================================

export const SIGNATURE_COMPANY = 'Bosch Service Sichler';

/** WhatsApp's limit for a text message body. */
export const TEXT_MAX_LENGTH = 4096;

const TRAILING_SIGNATURE = new RegExp(`\\n\\n– [^\\n]+, ${SIGNATURE_COMPANY}$`);

/** "– Andi, Bosch Service Sichler", or null without a usable name. */
export function buildSignature(
  fullName: string | null | undefined
): string | null {
  const firstName = (fullName ?? '').trim().split(/\s+/)[0];
  // A profile without a real name can hold the e-mail address instead.
  if (!firstName || firstName.includes('@')) return null;
  return `– ${firstName}, ${SIGNATURE_COMPANY}`;
}

export function stripSignature(text: string): string {
  return text.replace(TRAILING_SIGNATURE, '');
}

/**
 * Whether this reply carries text the user wrote. Templates are fixed
 * by Meta's approval, voice notes have no caption, and for a document
 * sent without a caption the inbox passes the file name as its text.
 */
export function isSignable(message: {
  messageType: string;
  contentText?: string | null;
  filename?: string | null;
}): boolean {
  const { messageType, contentText, filename } = message;
  if (typeof contentText !== 'string' || !contentText.trim()) return false;
  if (messageType === 'text') return true;
  return (
    ['image', 'video', 'document'].includes(messageType) &&
    contentText !== filename
  );
}

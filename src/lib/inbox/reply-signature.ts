/** Company part of the reply signature. */
export const SIGNATURE_COMPANY = 'Bosch Service Sichler';

/**
 * "– Vorname, Bosch Service Sichler". Without a usable first name (empty,
 * or a shared login named after the company) only the company is used.
 */
export function buildReplySignature(
  fullName: string | null | undefined
): string {
  const name = (fullName ?? '').trim();
  const isCompany = name
    .toLowerCase()
    .startsWith(SIGNATURE_COMPANY.toLowerCase());
  const firstName = isCompany ? '' : name.split(/\s+/)[0];
  return firstName
    ? `– ${firstName}, ${SIGNATURE_COMPANY}`
    : `– ${SIGNATURE_COMPANY}`;
}

/**
 * Put the signature on its own line below `text`. Text that already ends
 * with it, or that would exceed `maxLength` with it, is left unchanged so
 * signing can never make a message unsendable.
 */
export function signReply(
  text: string,
  signature: string,
  maxLength: number
): string {
  if (!text || text.endsWith(signature)) return text;
  const signed = `${text}\n${signature}`;
  return signed.length > maxLength ? text : signed;
}

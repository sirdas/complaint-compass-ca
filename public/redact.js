// Removes SSN-like numbers and 12-19 digit runs (card or account numbers,
// including ones typed in groups with spaces or dashes) before text leaves
// the browser. The server applies it again, so it must be idempotent.

const CARD_OR_ACCOUNT = /\b\d(?:[ -]?\d){11,18}\b/g;
const SSN = /\b\d{3}-?\d{2}-?\d{4}\b/g;
export const REDACTED = '[REDACTED]';

export function redact(text) {
  let count = 0;
  const replace = () => {
    count += 1;
    return REDACTED;
  };
  const result = String(text ?? '').replace(CARD_OR_ACCOUNT, replace).replace(SSN, replace);
  return { text: result, count };
}

export const REDACTED_SECRET = '[REDACTED_SECRET]';

/**
 * Pair each label's first opener with its next closer. Unmatched headers
 * must not cause another scan of the remaining document for each header.
 * @param {string} text
 */
function redactPrivateKeys(text) {
  if (!text.includes('-----BEGIN ')) return text;
  const pending = new Map();
  const blocks = [];
  for (const match of text.matchAll(/-----(BEGIN|END) ((?:[A-Z0-9]+ )*PRIVATE KEY)-----/g)) {
    const [, side, label] = match;
    if (side === 'BEGIN') {
      if (pending.has(label)) continue;
      const block = { start: match.index, end: 0 };
      pending.set(label, block);
      blocks.push(block);
    } else if (pending.has(label)) {
      pending.get(label).end = match.index + match[0].length;
      pending.delete(label);
    }
  }

  let cursor = 0;
  const output = [];
  for (const { start, end } of blocks) {
    if (!end) continue;
    if (start >= cursor) output.push(text.slice(cursor, start), REDACTED_SECRET);
    cursor = Math.max(cursor, end);
  }
  return cursor ? output.join('') + text.slice(cursor) : text;
}

const SECRET_PATTERNS = [
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/g,
  /\b(?:aws_secret_access_key|aws_session_token|client_secret|refresh_token|(?:[a-z0-9]+_)*api_key)\b["']?\s*[:=]\s*(?:"(?:\\[^\r\n]|[^"\\\r\n])+"|'[^'\r\n]+'|[^\s"',;]{8,})/gi,
  /\b(?:api[_-]?key|access[_-]?token|secret|password)\b["']?\s*[:=]\s*(?:"(?:\\[^\r\n]|[^"\\\r\n])+"|'[^'\r\n]{8,}')/gi,
  /\b(?:https?|postgres(?:ql)?|mysql|redis|amqps?):\/\/[^\s/@:]+:[^\s/@]+@/gi,
  /\bsk-[A-Za-z0-9_-]{12,}\b/g,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b/gi,
  /\b(?:api[_-]?key|access[_-]?token|secret|password)\s*[:=]\s*["']?[^\s"',;]{8,}["']?/gi,
  /\btoken\s*[:=]\s*["']?[A-Za-z0-9._~+/=_-]{16,}["']?/gi,
];

export function redactString(value) {
  if (typeof value !== 'string') return { value, redacted: false };

  let text = redactPrivateKeys(value);
  let redacted = text !== value;
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, () => {
      redacted = true;
      return REDACTED_SECRET;
    });
  }
  return { value: text, redacted };
}

export const isSensitiveMetadataKey = key => /^(?:api[_-]?key|access[_-]?token|secret|password|aws_secret_access_key|aws_session_token|client_secret|refresh_token|(?:[a-z0-9]+_)*api_key)$/i.test(key);

export const REDACTED_SECRET = '[REDACTED_SECRET]';

const SECRET_PATTERNS = [
  /-----BEGIN ((?:[A-Z0-9]+ )*PRIVATE KEY)-----[\s\S]*?-----END \1-----/g,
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

  let text = value;
  let redacted = false;
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, () => {
      redacted = true;
      return REDACTED_SECRET;
    });
  }
  return { value: text, redacted };
}

export const isSensitiveMetadataKey = key => /^(?:api[_-]?key|access[_-]?token|secret|password|aws_secret_access_key|aws_session_token|client_secret|refresh_token|(?:[a-z0-9]+_)*api_key)$/i.test(key);

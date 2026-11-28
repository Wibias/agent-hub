import { createHash } from 'node:crypto';
import { classifyMemoryCandidatePrompt, isExplicitMemoryManagementPrompt, MAX_AUTO_CAPTURE_PROMPT_CHARS } from './memory-capture-policy.mjs';
import { MAX_ATOMIC_CAPTURE_SUGGESTIONS, proposeAtomicCandidateShadows, segmentAtomicSource } from './memory-atomic-candidate-shadow.mjs';

export const SHORT_CAPTURE_POLICY_VERSION = 'short-capture-v1';

const SCOPED_INTRO = /^(?:for this (?:demo|test|task|sprint)(?: only)?|only for this (?:demo|test|task|sprint)|nur f\u00fcr (?:diesen test|diese demo|diese aufgabe))\s*[.!]$/iu;
const QUOTED_INTRO = /^(?:this is a quotation|(?:the example|the quote|the sample prompt) says\b|das beispiel sagt\b|(?:er|sie) sagte\b|zitat\s*:)/iu;
const INDEPENDENT_TASK = /^(?:(?:please\s+)?(?:fix|add|run|test|check|update|implement|create|upload|review)\b|(?:can|could|would) you\b|(?:maybe|perhaps|vielleicht)\b|(?:kannst|k\u00f6nntest|w\u00fcrdest) du\b|(?:bitte\s+)?(?:mach|mache|f\u00fcge|teste|pr\u00fcfe|erstelle|aktualisiere)\b)/iu;
const INDEPENDENT_STATEMENT = /^(?:we|i|wir|ich|correction\s*:|korrektur\s*:|known (?:issue|bug)\s*:|bekannt(?:es problem|er fehler)\s*:)/iu;
const REFERENTIAL = /^(?:we|i|wir|ich)\s+(?:also|then|therefore|dann|deshalb|daher)\b|\b(?:use|keep|prefer|verwenden|nutzen|behalten)\s+(?:it|that|them|das|es|sie)\b/iu;
const FOLLOW_UP_QUALIFIER = /\b(?:only|except|unless|nur|ausser|au\u00dfer|sofern)\b/iu;
const TENTATIVE_FOLLOW_UP = /^(?:maybe|perhaps|vielleicht)\b/iu;
const CHECK_CONTEXT = /\b(?:whether|if|ob|still true|noch gilt|stimmt)\b/iu;
const hash = value => createHash('sha256').update(value, 'utf8').digest('hex');

/**
 * A null plan means the existing whole-prompt classifier retains ownership.
 * Split only when every fragment is understood; unknown qualifiers must not
 * be detached from their statements. This is capture, not a promotion decision.
 */
export function planShortMemoryCapture(source) {
  if (typeof source !== 'string' || source.length > MAX_AUTO_CAPTURE_PROMPT_CHARS) return null;
  if (isExplicitMemoryManagementPrompt(source)) return null;
  const chunks = segmentAtomicSource(source);
  if (chunks.length === 0 || chunks.length > 200) return null;
  if (SCOPED_INTRO.test(chunks[0].text) || QUOTED_INTRO.test(chunks[0].text)) {
    return { policyVersion: SHORT_CAPTURE_POLICY_VERSION, suggestions: [] };
  }
  const shadow = proposeAtomicCandidateShadows(source);
  if (shadow.reason === 'sensitive_source') {
    return { policyVersion: SHORT_CAPTURE_POLICY_VERSION, suggestions: [] };
  }
  if (chunks.length < 2) return null;
  if (!['review_suggestions', 'no_confident_suggestions'].includes(shadow.reason)) return null;
  const shadowByStart = new Map(shadow.suggestions.map(s => [s.start, s]));
  const suggestions = [];
  const sourceHash = hash(source);
  for (const chunk of chunks) {
    const { text, start, end } = chunk;
    if (QUOTED_INTRO.test(text) || SCOPED_INTRO.test(text)) return null;
    if (start > chunks[0].start && INDEPENDENT_STATEMENT.test(text)
      && (REFERENTIAL.test(text) || FOLLOW_UP_QUALIFIER.test(text))) return null;
    if (/["\u201c\u201d\u201e\u201f\u00ab\u00bb\u2039\u203a]/u.test(text) || /^\s*>/u.test(text)) return null;
    const review = shadowByStart.get(start);
    if (review) {
      const candidate = classifyMemoryCandidatePrompt(text);
      suggestions.push({ ...review, type: candidate?.type ?? 'constraint' });
      continue;
    }
    if (INDEPENDENT_TASK.test(text)) {
      // A follow-up can qualify or retract an earlier statement rather than add a task.
      if (suggestions.length > 0 && (TENTATIVE_FOLLOW_UP.test(text)
        || CHECK_CONTEXT.test(text) || FOLLOW_UP_QUALIFIER.test(text))) return null;
      continue;
    }
    if (!INDEPENDENT_STATEMENT.test(text) || REFERENTIAL.test(text)) return null;
    const candidate = classifyMemoryCandidatePrompt(text);
    if (!candidate) return null;
    suggestions.push({
      start, end, fragment: text, sourceHash, fragmentHash: hash(text),
      type: candidate.type, disposition: 'ambiguous_review', reasonCode: 'independent_statement',
    });
  }
  return suggestions.length && suggestions.length <= MAX_ATOMIC_CAPTURE_SUGGESTIONS
    ? { policyVersion: SHORT_CAPTURE_POLICY_VERSION, suggestions }
    : null;
}

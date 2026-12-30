export const shadowVersion = 'recall-conservative-shadow-v2';

// Offline calibration can compare stricter ceilings. Runtime uses the fixed defaults.
/** @param {unknown} candidates @param {number} [cap] */
export function localNegative(candidates, cap = 1) {
  if (!Array.isArray(candidates) || !candidates.length || candidates.length > 10) return false;
  if (!candidates.every(c => c?.budget_retained === true && Number.isFinite(c.similarity)
    && c.similarity >= -1 && Number.isInteger(c.semantic_rank) && c.semantic_rank > 0)) return false;
  const ceiling = Math.min(cap, candidates.length === 1 ? 0.82 : candidates.length <= 3 ? 0.81 : 0.76);
  // Retrieval and rescoring must agree. Missing ranks can hide a stronger candidate.
  const ranked = [...candidates].sort((a,b) => a.semantic_rank - b.semantic_rank);
  return ranked.every((c,i) => c.lexical_rank === null && c.semantic_rank === i + 1
    && c.similarity < ceiling && (!i || ranked[i-1].similarity > c.similarity));
}

/** @param {{failed:boolean,candidate_count:number,diagnostics?:{candidates:unknown[]}|null}} result */
export function conservativeShadow(result) {
  if (result.failed || !result.candidate_count) return result;
  const rows = result.diagnostics?.candidates;
  const negative = rows?.length === result.candidate_count && localNegative(rows);
  return { ...result, route: negative ? 'fast_v1' : 'fallback',
    decision: negative ? 'negative' : 'ambiguous', selected_ids: [], selected_count: 0,
    policy_version: shadowVersion };
}

/** @param {ReturnType<typeof import('./embedding-ipc.mjs').createEmbeddingIpcClient>} source */
export function withQueryReuse(source) {
  let lastQuery = '';
  /** @type {Float32Array | undefined} */
  let vector;
  return {
    ...source,
    /** @param {string[]} passages */
    embedPassages: passages => source.embedPassages(passages),
    /** @param {string} query */
    async embedQuery(query) {
      if (vector && query === lastQuery) return vector.slice();
      const next = await source.embedQuery(query);
      if (next instanceof Float32Array && next.every(Number.isFinite)
          && (!source.dimensions || next.length === source.dimensions)) {
        lastQuery = query;
        vector = next.slice();
      }
      return next;
    },
  };
}

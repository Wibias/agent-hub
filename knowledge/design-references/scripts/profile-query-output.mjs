const SPATIAL_PLATFORMS = new Set(['interactive-3d', 'spatial-xr']);

export function presentProfileQuery(result, compact) {
  if (!compact) return result;
  const exactSpatial = SPATIAL_PLATFORMS.has(result.requested.platform);
  const candidates = exactSpatial
    ? result.records.filter(record => record.platform === result.requested.platform)
    : result.records;
  const patterns = exactSpatial
    ? []
    : result.patterns.map(({ id, name }) => ({ id, name }));
  return {
    ...result,
    output: {
      mode: 'COMPACT_DISCOVERY_NOT_INSPECTED_EVIDENCE',
      omittedTransferRecords: result.records.length - candidates.length,
      omittedPatterns: result.patterns.length - patterns.length,
      guidance: exactSpatial && candidates.length === 0
        ? 'No profile records match this spatial platform. Keep the reported gap. Do not retry under a broader platform unless seeking a specific transferable principle; make a reversible study and use bounded live research for an unresolved decision.'
        : 'Inspect only candidates that address an open question. The profile coverage describes selection, not visual inspection or proof of transfer.',
    },
    records: candidates.map(record => ({
      id: record.id,
      title: record.title,
      canonicalUrl: record.canonicalUrl,
      platform: record.platform,
      surfaceFamily: record.surfaceFamily,
      primaryStratum: record.primaryStratum,
      evidenceClass: record.evidenceClass,
      accessStatus: record.accessStatus,
      hasVisualRecord: Boolean(record.tags?.includes('visual-verified') && record.visualWorld),
      firstScreenJob: record.firstScreenJob,
    })),
    patterns,
  };
}

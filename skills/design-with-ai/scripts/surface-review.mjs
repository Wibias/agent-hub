import { createHash } from 'node:crypto';
// A repeated filled row is a review lead, never a diagnosis by itself.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { pngDimensions } from './concept-png.mjs';

function footerCheck(rows, row, y, channels) {
  const width = row.length / channels;
  const pixel = (line,x) => line.readUIntBE(x*channels,channels);
  const below = pixel(row,width-1);
  if (pixel(row,width-2)!==below || pixel(rows[0],width-1)===below) return;
  let left=width-1;
  while (left>0 && pixel(row,left-1)===below) left--;
  if (width-left < width/2) return;
  const above=rows[0];
  for(let end=width-1;end>left+140;) {
    const fill=pixel(above,end);
    let start=end;
    while(start>left && pixel(above,start-1)===fill) start--;
    if (start>left && end<width-1 && end-start>=140 && end-start<width/2 && fill!==below) {
      const strokes = rows.slice(1).every(line => {
        let clusters=0, ink=false, base=0;
        for(let x=start+2;x<end-1;x++) {
          const index=x*channels;
          if(pixel(line,x)===fill) base++;
          const strong=Math.max(...[0,1,2].map(c=>Math.abs(line[index+c]-above[index+c])))>72;
          if(strong && !ink) clusters++;
          ink=strong;
        }
        return clusters>=5 && base>(end-start)*0.55;
      });
      if(strokes) return {top:y-4,bottom:y,span:[start,end],gap:1};
    }
    end=start-1;
  }
}

export function scanRows(bytes) {
  let best = null, edge = null;
  const rows=[];
  const bottom = bytes.readUInt32BE(20)*0.75;
  const columns = new Map(), stacks = new Map();
  const image = pngDimensions(bytes, (row, y, channels) => {
    if (!edge && y>=bottom) {
      if(rows.length===4) edge = footerCheck(rows,row,y,channels) ?? null;
      rows.unshift(Buffer.from(row));
      rows.length=Math.min(4,rows.length);
    }
    // Sample the quiet area of controls. Require a wide, uninterrupted
    // horizontal span inside each band to exclude text strokes and grids.
    const width = row.length / channels;
    const at = x => row.readUIntBE(x * channels, channels);
    for (let x = 12; x < width; x += 24) {
      const color = at(x);
      const old = columns.get(x);
      if (old?.color !== color) {
        if (old?.span && y - old.top >= 24 && y - old.top <= 84) {
          const h = y - old.top;
          const key = [x, old.span, old.color].join('/');
          const prev = stacks.get(key);
          const gap = old.top - (prev?.bottom ?? Infinity);
          const repeat = prev && gap >= 1 && gap <= h / 5 &&
            Math.abs(h - prev.height) <= 2 && Math.abs(gap - (prev.gap ?? gap)) <= 2;
          const band = {top: repeat ? prev.top : old.top, bottom:y, height:h,
            count:repeat ? prev.count + 1 : 1, gap:repeat ? gap : undefined, span:old.span};
          stacks.set(key, band);
          if (band.count >= 5 && (!best || band.count > best.count)) best = band;
        }
        columns.set(x, {color, top:y});
      } else if (y - old.top === 7) {
        let left=x, right=x;
        while (left>0 && x-left<640 && at(left-1)===color) left--;
        while (right+1<width && right-x<640 && at(right+1)===color) right++;
        const size=right-left+1;
        if (left>0 && right<width-1 && size>=144 && size<=640) old.span=[left,right];
      }
    }
  });
  return {pixelSha256:image.pixelSha256, band:best,edge};
}

const inside = (root, path) => {
  const name = relative(root, path);
  return name && !isAbsolute(name) && name !== '..' && !name.startsWith('..'+sep);
};

export function inspectSurface(receipt, root) {
  const scans = [], leads = [];
  if (!root || !Array.isArray(receipt?.findings)) return {scans, leads};
  const addressed = receipt.changeSummary?.addressedFindingIds;
  const seen = new Set();
  for (const f of receipt.findings) {
    const extra=f?.after?.additionalRefs;
    for (const ref of [f?.after?.ref,...(Array.isArray(extra)?extra:[])]) {
      if (typeof ref !== 'string' || !/^\.design-with-ai\/[\w./-]+\.png$/i.test(ref) ||
          ref.split('/').includes('..') || seen.has(ref) ||
          (Array.isArray(addressed) && addressed.length && !addressed.includes(f.id))) continue;
      seen.add(ref);
      let result;
      try {
        const base = realpathSync(root);
        const path = realpathSync(resolve(base,ref));
        if (!inside(base,path)) throw Error('outside');
        const stat = statSync(path);
        if (!stat.isFile() || stat.size > 24*1024*1024 || seen.size > 16) throw Error('limit');
        result = scanRows(readFileSync(path));
      } catch {
        scans.push({ref,status:'NOT_VERIFIED'});
        leads.push({findingId:f.id,ref,code:'CAPTURE_UNAVAILABLE'});
        if (seen.size>16) return {scans,leads};
        continue;
      }
      const {pixelSha256} = result;
      scans.push({ref,pixelSha256});
      for (const [code,band] of [['DENSE_FILLED_ROWS',result.band],['FOOTER_INK_CLEARANCE',result.edge]]) {
        if (!band) continue;
        const review = Array.isArray(receipt.surfaceReviews) && receipt.surfaceReviews.find(r =>
          r?.ref===ref && r.pixelSha256===pixelSha256 && r.code===code);
        if (review?.decision==='INTENTIONAL' && typeof review.observation==='string' &&
            review.observation.trim().length>=32 && typeof review.taskReason==='string' &&
            review.taskReason.trim().length>=32 && review.observation!==review.taskReason) continue;
        const linked = receipt.findings.find(i => i?.id && i.id===review?.findingId &&
          i.route===f.route && ['PERSISTS','REGRESSED','IMPROVED_BUT_OPEN'].includes(i.disposition));
        leads.push({findingId:f.id,ref,pixelSha256,code,band,
          ...(linked ? {repairId:linked.id} : {})});
      }
    }
  }
  if (scans.length < 2 && !receipt.designReview) return {scans,leads};
  const review = assessDesign(scans, receipt.designReview);
  return {scans,leads,review};
}

// Pixel evidence binds the critique to this candidate. This is a consistency
// check, not authentication of the reviewer or a numerical taste score.
export function assessDesign(scans, review = {}) {
  const digest = createHash('sha256').update(JSON.stringify(scans)).digest('hex');
  const issues = [];
  const concrete = s => typeof s === 'string' && s.trim().length >= 32;
  const refs = new Set(scans.map(s => s.ref));
  const comparisons = Array.isArray(review?.comparisons) ? review.comparisons : [];
  const products = new Set();
  for (const c of comparisons) {
    if (typeof c?.product === 'string' && c.product.trim() && /^https?:\/\/[^/]+\//.test(c.url) &&
        refs.has(c.ref) && concrete(c.difference) && concrete(c.decision)) products.add(c.product.trim().toLowerCase());
  }
  if (products.size < 2) issues.push('REFERENCE_COMPARISON_REQUIRED');
  const dimensions = ['hierarchy','proportions','typography','density','icons','composition','interaction'];
  const observations = new Set();
  for (const key of dimensions) {
    const item = review?.critique?.[key];
    if (!refs.has(item?.ref) || !concrete(item?.observation) || observations.has(item.observation.trim()))
      issues.push('CHECK_' + key.toUpperCase());
    else observations.add(item.observation.trim());
  }
  const decision = review?.independent;
  const id = s => typeof s === 'string' ? s.trim().toLowerCase() : '';
  if (!id(review?.author) || !id(decision?.reviewer) || id(review.author) === id(decision.reviewer) ||
      !['AGENT','HUMAN'].includes(decision?.mode) || !concrete(decision?.reason) ||
      !refs.has(decision?.weakestRef) || decision?.digest !== digest)
    issues.push('INDEPENDENT_REVIEW_REQUIRED');
  if (decision?.verdict === 'REVISE') issues.push('DESIGN_REWORK_REQUIRED');
  if (decision?.protocol !== 'BLIND_V1' || decision?.verdict !== undefined)
    issues.push('BLIND_REVIEW_REQUIRED');
  const ratings = Array.isArray(decision?.views) ? decision.views : [];
  const notes = new Set();
  for (const ref of refs) {
    const matches = ratings.filter(row => row?.ref === ref);
    const item = matches[0];
    if (matches.length !== 1 || !concrete(item?.reason) || notes.has(item.reason.trim()) ||
        !Number.isFinite(item.score) || item.score > 10 || item.score < 0 ||
        !Array.isArray(item.blockers)) {
      issues.push('VIEW_ASSESSMENT_REQUIRED');
      break;
    }
    notes.add(item.reason.trim());
    if (item.score < 9 || item.blockers.length) {
      issues.push('DESIGN_REWORK_REQUIRED');
      break;
    }
  }
  if (ratings.length !== refs.size) issues.push('VIEW_COVERAGE_MISMATCH');
  return {digest,issues:[...new Set(issues)]};
}

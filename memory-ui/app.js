const state = {
  overview: null,
  scope: null,
  claim: null,
  graph: null,
  graphLoading: false,
  graphError: '',
  graphSearch: '',
  graphOrigin: 'all',
  graphGroup: 'all',
  graphNodeState: 'all',
  graphCommunity: 'all',
  graphScope: 'branch',
  graphBranchFilter: 'all',
  graphNodeType: 'all',
  graphShowIsolated: false,
  graphRequestSeq: 0,
  graphApiMs: null,
  graphRenderMs: null,
  projectSearch: '',
  showEmptyProjects: false,
  graphSimilarityThreshold: 0.82,
  graphZoom: 1,
  graphPanX: 0,
  graphPanY: 0,
  graphPositionOverrides: {},
  selectedGraphNodeId: null,
  selectedGraphEdgeId: null,
  graphSelectionExplicit: false,
  graphInspectorOpen: false,
  memoryInspectorOpen: false,
  view: 'memories',
  projectId: null,
  branch: null,
  selectedClaimId: null,
  selectedCandidateId: null,
  selectedEvidenceProposalId: null,
  evidencePreflight: null,
  evidencePreflightRef: null,
  evidencePreflightBusy: false,
  evidencePreflightError: '',
  actionToken: null,
  claimActionMode: null,
  reviewRelation: 'unrelated',
  reviewTargetRef: null,
  reviewRejectArmed: false,
  actionMessage: '',
  actionError: '',
  busy: false,
  search: '',
  authority: 'all',
  claimState: 'all',
  scopeRequestSeq: 0,
  claimRequestSeq: 0,
  refreshSeq: 0,
};

const el = {
  projectList: document.querySelector('#project-list'),
  projectTotal: document.querySelector('#project-total'),
  projectSearch: document.querySelector('#project-search'),
  projectShowEmpty: document.querySelector('#project-show-empty'),
  projectTitle: document.querySelector('#project-title'),
  projectKicker: document.querySelector('#project-kicker'),
  branchSelect: document.querySelector('#branch-select'),
  scopeMeta: document.querySelector('#scope-meta'),
  refreshButton: document.querySelector('#refresh-button'),
  tabs: document.querySelector('#tabs'),
  view: document.querySelector('#view'),
  loadingTemplate: document.querySelector('#loading-template'),
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function perfNow() {
  return globalThis.performance?.now?.() ?? Date.now();
}

function projectName(projectId) {
  const raw = String(projectId ?? '');
  if (raw.startsWith('local.git/')) {
    return raw
      .slice('local.git/'.length)
      .replace(/@[0-9a-f]{12}$/i, '');
  }
  const parts = raw.split('/');
  return parts.length >= 3 ? parts.slice(2).join('/') : raw;
}

function number(value) {
  return Number(value ?? 0).toLocaleString();
}

function percent(value) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed.toFixed(2) + '%' : '0.00%';
}

const memoryDate = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function dateTime(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : memoryDate.format(parsed);
}

function duration(value) {
  const ms = Number(value);
  if (!Number.isFinite(ms)) return '—';
  if (ms < 1000) return Math.round(ms) + ' ms';
  if (ms < 60000) return (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' s';
  return (ms / 60000).toFixed(1) + ' min';
}

function statusClass(value) {
  if (['healthy', 'ok', 'ready', 'drained', 'active', 'promoted'].includes(value)) {
    return 'status-ok';
  }
  if (['partial', 'degraded', 'stale', 'needs_confirmation', 'conflicted'].includes(value)) {
    return 'status-warn';
  }
  if (['failed', 'broken', 'rejected', 'expired'].includes(value)) {
    return 'status-danger';
  }
  return '';
}

function loading() {
  el.view.replaceChildren(el.loadingTemplate.content.cloneNode(true));
}

async function fetchJson(path) {
  const response = await fetch(path, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.message || response.statusText);
  }
  return payload;
}

async function postAction(path, payload) {
  if (!state.actionToken) {
    throw new Error('Memory Console action session is unavailable. Refresh the page.');
  }
  const response = await fetch(path, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Agent-Hub-Action-Token': state.actionToken,
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.message || response.statusText);
  }
  return result;
}

function resetActionState() {
  state.claimActionMode = null;
  state.reviewRelation = 'unrelated';
  state.reviewTargetRef = null;
  state.reviewRejectArmed = false;
  state.actionMessage = '';
  state.actionError = '';
}

function resetGraphState() {
  state.graph = null;
  state.graphLoading = false;
  state.graphError = '';
  state.graphSearch = '';
  state.graphOrigin = 'all';
  state.graphGroup = 'all';
  state.graphNodeState = 'all';
  state.graphCommunity = 'all';
  state.graphScope = 'branch';
  state.graphBranchFilter = 'all';
  state.graphNodeType = 'all';
  state.graphShowIsolated = false;
  state.graphRequestSeq += 1;
  state.selectedGraphEdgeId = null;
  state.graphSelectionExplicit = false;
  state.graphPositionOverrides = {};
  state.graphZoom = 1;
  state.graphPanX = 0;
  state.graphPanY = 0;
  state.selectedGraphNodeId = null;
  state.graphInspectorOpen = false;
}

function actionsAreOpen() {
  return (
    state.claimActionMode !== null
    || state.reviewRejectArmed
    || state.busy
  );
}

function api(path, params = {}) {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined) {
      url.searchParams.set(key, value);
    }
  }
  return url.pathname + url.search;
}

function activeProject() {
  return state.overview?.projects.find(
    (item) => item.projectId === state.projectId,
  ) ?? null;
}

function activeBranchSummary() {
  return activeProject()?.branches.find(
    (item) => item.branch === state.branch,
  ) ?? null;
}

function updateUrl() {
  const url = new URL(window.location.href);
  if (state.projectId) url.searchParams.set('project', state.projectId);
  else url.searchParams.delete('project');
  if (state.branch) url.searchParams.set('branch', state.branch);
  else url.searchParams.delete('branch');
  if (state.view !== 'memories') url.searchParams.set('view', state.view);
  else url.searchParams.delete('view');
  if (state.selectedClaimId && state.view === 'memories') {
    url.searchParams.set('claim', state.selectedClaimId);
  } else {
    url.searchParams.delete('claim');
  }
  if (state.selectedCandidateId && state.view === 'review') {
    url.searchParams.set('candidate', state.selectedCandidateId);
  } else {
    url.searchParams.delete('candidate');
  }
  history.replaceState(null, '', url);
}

function projectDisplayName(projectId, projects) {
  const name = projectName(projectId);
  const count = projects.filter((project) => projectName(project.projectId) === name).length;
  return count > 1 ? name + " · " + String(projectId).slice(-6) : name;
}

function renderProjects() {
  const allProjects = state.overview?.projects ?? [];
  const query = state.projectSearch.trim().toLowerCase();
  const matched = allProjects.filter((project) => (
    !query
    || project.projectId.toLowerCase().includes(query)
    || projectName(project.projectId).toLowerCase().includes(query)
  ));
  const projects = state.showEmptyProjects
    ? matched
    : matched.filter((project) => project.total > 0 || project.projectId === state.projectId);
  el.projectTotal.textContent = projects.length + "/" + allProjects.length;
  el.projectList.innerHTML = projects.map((project) => {
    const branchCount = project.branches.length;
    return `
      <button
        class="project-row ${project.projectId === state.projectId ? 'is-active' : ''}"
        data-project="${escapeHtml(project.projectId)}"
        title="${escapeHtml(project.projectId)}"
      >
        <span class="project-row-main">
          <span class="project-name">${escapeHtml(projectDisplayName(project.projectId, allProjects))}</span>
          <span class="project-meta">${number(branchCount)} branch${branchCount === 1 ? '' : 'es'} · ${number(project.active)} active</span>
        </span>
        <span class="project-count">${number(project.total)}</span>
      </button>
    `;
  }).join('');

  el.projectList.querySelectorAll('[data-project]').forEach((button) => {
    button.addEventListener('click', () => {
      const project = allProjects.find(
        (item) => item.projectId === button.dataset.project,
      );
      if (!project || project.projectId === state.projectId) return;
      state.projectId = project.projectId;
      state.branch = project.defaultBranch;
      loadScope();
    });
  });
}

function renderScopeHeader() {
  const project = activeProject();
  const branch = activeBranchSummary();
  if (!project) return;

  const localProject = project.projectId.startsWith('local.git/');
  el.projectKicker.textContent = localProject
    ? 'Local Git repository'
    : project.canonicalRemote || 'Project';
  el.projectTitle.textContent = localProject
    ? projectName(project.projectId)
    : project.projectId;
  el.scopeMeta.innerHTML = [
    `<span>${number(branch?.active ?? 0)} active</span>`,
    '<span>·</span>',
    `<span>${number(branch?.total ?? 0)} total</span>`,
  ].join('');

  el.branchSelect.innerHTML = project.branches.map((item) => `
    <option
      value="${escapeHtml(item.branch)}"
      ${item.branch === state.branch ? 'selected' : ''}
    >${escapeHtml(item.branch)}</option>
  `).join('');
}

function renderTabs() {
  el.tabs.querySelectorAll('[data-view]').forEach((button) => {
    const active = button.dataset.view === state.view;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function memoryFilters(memories) {
  const query = state.search.trim().toLowerCase();
  return memories.filter((memory) => {
    if (
      state.authority !== 'all'
      && memory.authority !== state.authority
    ) return false;
    if (
      state.claimState !== 'all'
      && memory.state !== state.claimState
    ) return false;
    if (!query) return true;

    return [
      memory.ref,
      memory.value,
      memory.authority,
      graphAuthorityLabel(memory.authority),
      memory.state,
      memory.provenance?.label,
      memory.kind,
    ].some((value) => String(value ?? '').toLowerCase().includes(query));
  });
}

function memoryRow(memory) {
  return `
    <button
      class="memory-row"
      aria-pressed="false"
      data-claim="${escapeHtml(memory.claimId)}"
    >
      <span class="memory-row-top">
        <span class="ref">${escapeHtml(memory.ref)}</span>
        <span class="authority">${escapeHtml(graphAuthorityLabel(memory.authority))}</span>
      </span>
      <span class="memory-value">${escapeHtml(memoryDisplayTitle(memory.value))}</span>
      <span class="memory-row-bottom">
        <span class="inline-state ${escapeHtml(memory.state)}">${escapeHtml(memory.state)}</span>
        <span>${escapeHtml(memory.provenance?.label ?? 'Unknown')}</span>
        <span>${memory.semanticIndexed ? 'semantic indexed' : 'not indexed'}</span>
        ${memory.stale ? '<span class="status-warn">stale advisory</span>' : ''}
        <span>${escapeHtml(dateTime(memory.createdAt))}</span>
      </span>
    </button>
  `;
}

function inspectorEmpty() {
  return `
    <div class="inspector-empty">
      Select a memory to inspect authority, provenance, pipeline state, usage,
      lifecycle, conflicts and semantic indexing.
    </div>
  `;
}

function compactTechnicalId(value) {
  const raw = String(value ?? '');
  if (raw.length <= 28) return raw;
  if (/^[0-9a-f-]{30,}$/i.test(raw)) {
    return raw.slice(0, 8) + '…' + raw.slice(-6);
  }
  return raw.slice(0, 22) + '…' + raw.slice(-8);
}

function chainPart(value, {
  fullValue = null,
} = {}) {
  const title = fullValue
    ? ` title="${escapeHtml(fullValue)}"`
    : '';
  return `<span${title}>${escapeHtml(value)}</span>`;
}

function provenanceChain(claim) {
  const p = claim?.claim?.provenance;
  if (!p) return '—';

  const parts = [];
  if (p.sessionId) {
    parts.push({
      value: 'session ' + compactTechnicalId(p.sessionId),
      fullValue: 'session ' + p.sessionId,
    });
  }
  if (p.type === 'subagent') {
    parts.push({ value: 'subagent' });
    if (p.agentType) parts.push({ value: 'type ' + p.agentType });
    if (p.agentId) {
      parts.push({
        value: 'id ' + compactTechnicalId(p.agentId),
        fullValue: 'id ' + p.agentId,
      });
    }
  } else if (p.type === 'root_agent') {
    parts.push({ value: 'root agent' });
  } else {
    parts.push({ value: p.label || p.type });
  }
  if (p.turnId) {
    parts.push({
      value: 'turn ' + compactTechnicalId(p.turnId),
      fullValue: 'turn ' + p.turnId,
    });
  }
  parts.push({ value: 'decision' });

  return parts.map((part, index) => (
    (index ? '<span class="chain-arrow">→</span>' : '')
    + chainPart(part.value, { fullValue: part.fullValue })
  )).join('');
}

function definition(rows) {
  return `
    <dl class="definition-list">
      ${rows.map(([label, value, className = '', fullValue = null]) => {
        const title = fullValue
          ? ` title="${escapeHtml(fullValue)}"`
          : '';
        return `
          <dt>${escapeHtml(label)}</dt>
          <dd class="${escapeHtml(className)}"${title}>${escapeHtml(value ?? '—')}</dd>
        `;
      }).join('')}
    </dl>
  `;
}

/** Keep optional diagnostics inspectable without showing a sea of n/a fields. */
function definitionOptional(rows) {
  const meaningful = rows.filter((row) => row[1] !== undefined && row[1] !== null
    && row[1] !== '' && row[1] !== '—' && row[1] !== 'n/a' && row[1] !== 'none');
  return meaningful.length ? definition(meaningful) : '';
}

/** Render an optional advanced disclosure only when data exists. */
function optionalInspectorSection(label, rows) {
  const content = definitionOptional(rows);
  if (!content) return '';
  return "<section class='inspect-section'><details class='inspector-advanced'><summary>"
    + escapeHtml(label) + '</summary>' + content + '</details></section>';
}
function renderClaimActions(claim) {
  if (
    claim?.authority !== 'user_direct'
    || claim?.state !== 'active'
  ) {
    return '';
  }

  const message = state.actionError
    ? `<div class="action-message error">${escapeHtml(state.actionError)}</div>`
    : state.actionMessage
      ? `<div class="action-message">${escapeHtml(state.actionMessage)}</div>`
      : '<div class="action-message"></div>';

  const replacePanel = state.claimActionMode === 'replace'
    ? `
      <div class="action-panel">
        <label class="action-label" for="replace-memory-value">Replacement value</label>
        <textarea id="replace-memory-value" class="action-textarea">${escapeHtml(claim.value)}</textarea>
        <div class="action-row">
          <button id="confirm-replace-memory" class="text-action" type="button">
            Apply replacement
          </button>
          <button id="cancel-memory-action" class="text-action" type="button">
            Cancel
          </button>
        </div>
        ${message}
      </div>
    `
    : '';

  const forgetPanel = state.claimActionMode === 'forget'
    ? `
      <div class="action-panel">
        <div class="action-message">
          This will expire ${escapeHtml(claim.ref)} for this project and branch.
          History and audit evidence remain.
        </div>
        <div class="action-row">
          <button id="confirm-forget-memory" class="text-action danger" type="button">
            Confirm forget
          </button>
          <button id="cancel-memory-action" class="text-action" type="button">
            Cancel
          </button>
        </div>
        ${message}
      </div>
    `
    : '';

  return `
    <section class="inspect-section">
      <h3>Actions</h3>
      <div class="action-row">
        <button id="replace-memory" class="text-action" type="button">
          Replace
        </button>
        <button id="forget-memory" class="text-action danger" type="button">
          Forget
        </button>
      </div>
      ${replacePanel}
      ${forgetPanel}
    </section>
  `;
}

function renderInspector() {
  if (!state.selectedClaimId) return inspectorEmpty();
  if (state.claim?.error) {
    return `<div class="error" role="alert">${escapeHtml(state.claim.error)}</div>`;
  }
  if (!state.claim) {
    return '<div class="loading-row"><span></span><span></span><span></span></div>';
  }

  const detail = state.claim;
  const claim = detail.claim;
  const evidence = detail.evidence ?? {};
  const candidate = detail.candidate;
  const importance = candidate?.importance;
  const usage = detail.recallUsage ?? {};
  const lifecycle = detail.lifecycle ?? [];
  const conflicts = detail.conflicts ?? [];

  return `
    <div class="inspector-scroll">
      <div class="inspector-head">
        <div class="inspector-ref">${escapeHtml(claim.ref)}</div>
        <h2>${escapeHtml(claim.value)}</h2>
      </div>

      <section class="inspect-section">
        <h3>Source & status</h3>
        ${definition([
          ['Evidence authority', graphAuthorityLabel(claim.authority)],
          ['Record state', claim.state, statusClass(claim.state)],
          ['Created', dateTime(claim.created_at)],
          ['Branch', claim.branch_scope],
        ])}
        <details class="inspector-advanced">
          <summary>Technical memory fields</summary>
          ${definition([
            ['Kind', claim.kind],
            ['Semantic index', detail.semanticIndexed ? 'available' : 'not indexed'],
          ])}
        </details>
      </section>

      <section class="inspect-section">
        <h3>Provenance</h3>
        <div class="inspector-chain">${provenanceChain(detail)}</div>
        <div class="spacer-12"></div>
        ${definitionOptional([
          [
            'Evidence',
            compactTechnicalId(evidence.id),
            'mono technical-id',
            evidence.id,
          ],
          [
            'Source',
            compactTechnicalId(evidence.source_ref || evidence.source_kind),
            'mono technical-id',
            evidence.source_ref || evidence.source_kind,
          ],
          ['Captured', dateTime(evidence.captured_at)],
          ['Agent type', claim.provenance?.agentType],
          [
            'Agent id',
            compactTechnicalId(claim.provenance?.agentId),
            'mono technical-id',
            claim.provenance?.agentId,
          ],
        ])}
      </section>

      ${optionalInspectorSection('Pipeline details', [
        ['Candidate', candidate?.ref],
        ['Status', candidate?.status, statusClass(candidate?.status)],
        ['Importance', importance?.decision],
        ['Durability', importance?.durability],
        ['Utility', importance?.future_utility],
        ['Relation', detail.relation?.relation],
        ['Relation target', detail.relation?.targetRef],
      ])}
      <section class="inspect-section">
        <details class="inspector-advanced"><summary>Recall usage</summary>
        ${definition([
          ['Retrieved', number(usage.retrieval_count)],
          ['Budget retained', number(usage.retained_count)],
          ['In context', number(usage.context_count)],
          ['Last retained', dateTime(usage.last_retained_at)],
          ['Last context', dateTime(usage.last_context_at)],
        ])}
        </details>
      </section>

      <section class="inspect-section">
        <h3>Lifecycle</h3>
        ${lifecycle.length
          ? lifecycle.map((item) => `
              <div class="data-row inspect-event-row">
                <span class="mono">${escapeHtml(item.action)}</span>
                <span class="muted">${escapeHtml(item.sourceRef || '—')} → ${escapeHtml(item.targetRef || '—')} · ${escapeHtml(dateTime(item.created_at))}</span>
              </div>
            `).join('')
          : '<div class="inline-empty">No lifecycle transitions.</div>'}
      </section>

      <section class="inspect-section">
        <h3>Conflicts</h3>
        ${conflicts.length
          ? conflicts.map((item) => `
              <div class="data-row inspect-conflict-row">
                <span class="${statusClass(item.state)}">${escapeHtml(item.state)}</span>
                <span class="mono muted">${escapeHtml(item.claimARef)} ↔ ${escapeHtml(item.claimBRef)}</span>
              </div>
            `).join('')
          : '<div class="inline-empty">No conflicts.</div>'}
      </section>


      ${renderClaimActions(claim)}
    </div>
  `;
}

async function reloadCurrentData({ background = false } = {}) {
  const request = ++state.refreshSeq;
  const current = () => request === state.refreshSeq
    && !(background && pauseAutoRefresh());
  const { projectId, branch, selectedClaimId } = state;
  const overview = await fetchJson('/api/overview');
  if (!current()) return;

  const project = overview.projects.find((item) => item.projectId === projectId);
  if (!project || !project.branches.some((item) => item.branch === branch)) {
    const next = project ?? overview.projects[0];
    state.overview = overview;
    state.actionToken = overview.actions?.token ?? null;
    state.projectId = next?.projectId ?? null;
    state.branch = next?.defaultBranch ?? null;
    await loadScope();
    return;
  }

  // Commit one coherent snapshot only if the user still wants this selection.
  const scope = await fetchJson(api('/api/scope', { projectId, branch }));
  if (!current()) return;
  const claimId = selectedClaimId && scope.memories.some((item) => item.claimId === selectedClaimId)
    ? selectedClaimId : null;
  const claim = claimId
    ? await fetchJson(api('/api/claim', { projectId, branch, claimId }))
    : null;
  if (!current()) return;

  state.overview = overview;
  state.actionToken = overview.actions?.token ?? null;
  state.scope = scope;
  state.selectedClaimId = claimId;
  state.claim = claim;
  if (!claimId) state.memoryInspectorOpen = false;
  if (!scope.candidates.some((item) => item.id === state.selectedCandidateId)) {
    state.selectedCandidateId = null;
  }
  if (!scope.evidenceBoundReview?.items?.some((item) => item.id === state.selectedEvidenceProposalId)) {
    state.selectedEvidenceProposalId = null;
  }

  if (state.view === 'graph' || state.view === 'quality') {
    await loadGraph({ render: false });
    if (!current()) return;
  }
  updateUrl();
  renderView();
}

async function performConsoleAction(path, payload) {
  if (state.busy) return null;
  state.refreshSeq += 1;
  state.busy = true;
  state.actionError = '';
  renderView();

  try {
    const result = await postAction(path, payload);
    resetActionState();
    state.actionMessage = result.reason ?? 'Memory action applied.';
    await reloadCurrentData();
    return result;
  } catch (error) {
    state.actionError = error.message;
    renderView();
    return null;
  } finally {
    state.busy = false;
  }
}

function resetMemoryFilters() {
  state.search = '';
  state.authority = 'all';
  state.claimState = 'all';
}

function renderMemories() {
  const scrollTop = el.view.querySelector('.memory-list')?.scrollTop ?? 0;
  const focusedClaim = document.activeElement?.dataset.claim;
  const memories = state.scope?.memories ?? [];
  const authorities = [...new Set(memories.map((item) => item.authority))].sort();
  const states = [...new Set(memories.map((item) => item.state))].sort();

  el.view.innerHTML = `
    <div class="memory-layout">
      <section class="memory-column">
        <div class="toolbar">
          <input
            id="memory-search"
            class="search"
            type="search"
            autocomplete="off"
            aria-label="Search memories"
            placeholder="Search memories…"
            value="${escapeHtml(state.search)}"
          >
          <select id="authority-filter" class="filter" aria-label="Filter by authority">
            <option value="all">All authority</option>
            ${authorities.map((value) => `
              <option value="${escapeHtml(value)}" ${value === state.authority ? 'selected' : ''}>
                ${escapeHtml(graphAuthorityLabel(value))}
              </option>
            `).join('')}
          </select>
          <select id="state-filter" class="filter" aria-label="Filter by state">
            <option value="all">All states</option>
            ${states.map((value) => `
              <option value="${escapeHtml(value)}" ${value === state.claimState ? 'selected' : ''}>
                ${escapeHtml(value)}
              </option>
            `).join('')}
          </select>
        </div>
        <div class="memory-results">
          <span id="memory-count" role="status"></span>
          <button type="button" class="text-action" id="memory-clear" hidden>Clear filters</button>
        </div>
        <div class="memory-list">
          ${memories.map(memoryRow).join('')}
          <div class="empty" hidden>${memories.length
            ? 'No memories match the current filters.'
            : 'No memories on this branch.'}</div>
        </div>
      </section>
      <aside class="inspector" aria-label="Selected memory details"></aside>
    </div>
  `;

  const search = document.querySelector('#memory-search');
  const authority = document.querySelector('#authority-filter');
  const claimState = document.querySelector('#state-filter');

  const list = el.view.querySelector('.memory-list');
  const rows = list.querySelectorAll('[data-claim]');
  const clear = document.querySelector('#memory-clear');
  const count = document.querySelector('#memory-count');

  function applyFilters() {
    state.search = search.value;
    state.authority = authority.value;
    state.claimState = claimState.value;
    const matches = new Set(memoryFilters(memories).map((item) => item.claimId));
    for (const row of rows) {
      const hidden = !matches.has(row.dataset.claim);
      if (row.hidden !== hidden) row.hidden = hidden;
    }
    const filtering = state.search !== '' || state.authority !== 'all' || state.claimState !== 'all';
    clear.hidden = !filtering;
    count.textContent = (filtering ? number(matches.size) + ' of ' : '')
      + number(memories.length) + (memories.length === 1 ? ' memory' : ' memories');
    list.querySelector('.empty').hidden = matches.size > 0;
    if (state.selectedClaimId && !matches.has(state.selectedClaimId)) {
      state.refreshSeq += 1;
      state.selectedClaimId = null;
      state.claim = null;
      state.memoryInspectorOpen = false;
      resetActionState();
      updateUrl();
      renderMemoryDetails();
    }
  }

  search.addEventListener('input', applyFilters);
  authority.addEventListener('change', applyFilters);
  claimState.addEventListener('change', applyFilters);
  clear.addEventListener('click', () => {
    search.value = '';
    authority.value = 'all';
    claimState.value = 'all';
    applyFilters();
    search.focus();
  });
  list.addEventListener('click', (event) => {
    const row = event.target.closest('[data-claim]');
    if (!row || row.hidden) return;
    resetActionState();
    selectClaim(row.dataset.claim);
  });
  applyFilters();
  renderMemoryDetails();
  list.scrollTop = scrollTop;
  if (focusedClaim) {
    list.querySelector('[data-claim="' + CSS.escape(focusedClaim) + '"]')?.focus({ preventScroll: true });
  }
}

function renderMemoryDetails() {
  const layout = el.view.querySelector('.memory-layout');
  const inspector = layout.querySelector('.inspector');
  const previous = layout.querySelector('.memory-row.is-active');
  const selected = state.selectedClaimId
    ? layout.querySelector('[data-claim="' + CSS.escape(state.selectedClaimId) + '"]')
    : null;
  if (previous !== selected) {
    previous?.classList.remove('is-active');
    previous?.setAttribute('aria-pressed', 'false');
    selected?.classList.add('is-active');
    selected?.setAttribute('aria-pressed', 'true');
  }

  layout.classList.toggle('is-details-open', state.memoryInspectorOpen);
  inspector.innerHTML = `
    <div class="mobile-detail-heading"><strong>Memory details</strong><button class="text-action" id="memory-close-details" type="button">Close</button></div>
    ${renderInspector()}
  `;
  const close = inspector.querySelector('#memory-close-details');
  if (state.memoryInspectorOpen && close.offsetHeight) close.focus({ preventScroll: true });
  close.addEventListener('click', () => {
    state.memoryInspectorOpen = false;
    resetActionState();
    renderMemoryDetails();
    selected?.focus();
  });

  document.querySelector('#replace-memory')?.addEventListener('click', () => {
    state.claimActionMode = 'replace';
    state.actionError = '';
    state.actionMessage = '';
    renderMemoryDetails();
    document.querySelector('#replace-memory-value')?.focus();
  });
  document.querySelector('#forget-memory')?.addEventListener('click', () => {
    state.claimActionMode = 'forget';
    state.actionError = '';
    state.actionMessage = '';
    renderMemoryDetails();
    document.querySelector('#cancel-memory-action')?.focus();
  });
  document.querySelector('#cancel-memory-action')?.addEventListener('click', () => {
    const mode = state.claimActionMode;
    state.claimActionMode = null;
    state.actionError = '';
    renderMemoryDetails();
    document.querySelector('#' + mode + '-memory')?.focus();
  });
  document.querySelector('#confirm-replace-memory')?.addEventListener(
    'click',
    async () => {
      const value = document.querySelector('#replace-memory-value')?.value ?? '';
      await performConsoleAction('/api/actions/replace', {
        projectId: state.projectId,
        branch: state.branch,
        claimRef: state.claim?.claim?.ref,
        newValue: value,
      });
    },
  );
  document.querySelector('#confirm-forget-memory')?.addEventListener(
    'click',
    async () => {
      await performConsoleAction('/api/actions/forget', {
        projectId: state.projectId,
        branch: state.branch,
        claimRef: state.claim?.claim?.ref,
      });
    },
  );
}

/** Compact a recorded label for a filter without changing its meaning. */
function graphCommunityLabel(value, maxChars = 52) {
  const full = memoryDisplayTitle(value);
  const chars = [...full];
  if (chars.length <= maxChars) return full;
  return chars.slice(0, maxChars - 1).join('').trimEnd() + '…';
}

/** Derive visible communities from persisted edges, never from invented topics. */
function graphCommunityData(nodes, edges) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const adjacent = new Map(nodes.map((node) => [node.id, new Set()]));
  for (const edge of edges) {
    if (!adjacent.has(edge.from) || !adjacent.has(edge.to)) continue;
    adjacent.get(edge.from).add(edge.to);
    adjacent.get(edge.to).add(edge.from);
  }
  const visited = new Set();
  const components = [];
  for (const node of nodes) {
    if (visited.has(node.id)) continue;
    const queue = [node.id];
    visited.add(node.id);
    const memberIds = [];
    for (let index = 0; index < queue.length; index += 1) {
      const id = queue[index];
      memberIds.push(id);
      for (const next of adjacent.get(id) ?? []) {
        if (visited.has(next)) continue;
        visited.add(next);
        queue.push(next);
      }
    }
    memberIds.sort((a, b) => (
      (adjacent.get(b)?.size ?? 0) - (adjacent.get(a)?.size ?? 0)
      || a.localeCompare(b, 'en')
    ));
    components.push({ memberIds });
  }
  components.sort((a, b) => b.memberIds.length - a.memberIds.length
    || a.memberIds[0].localeCompare(b.memberIds[0], 'en'));
  const byNode = new Map();
  const list = components.map((component, index) => {
    const members = component.memberIds.map((id) => byId.get(id)).filter(Boolean);
    const entities = members
      .filter((node) => node.nodeType === 'entity')
      .sort((a, b) => (
        (b.claimIds?.length ?? 0) - (a.claimIds?.length ?? 0)
        || (adjacent.get(b.id)?.size ?? 0) - (adjacent.get(a.id)?.size ?? 0)
        || memoryDisplayTitle(a.value).localeCompare(memoryDisplayTitle(b.value), 'de')
      ));
    const lead = byId.get(component.memberIds[0]);
    const id = 'community-' + index;
    const claimCount = members.filter((node) => node.nodeType !== 'entity').length;
    const detail = entities.length
      ? entities.slice(0, 2).map((node) => memoryDisplayTitle(node.value)).join(' · ')
      : memoryDisplayTitle(lead?.value ?? 'Memory group');
    const label = graphCommunityLabel(
      detail || 'Memory group ' + (index + 1),
      entities.length ? 48 : 52,
    );
    const entry = {
      id,
      label: label || 'Memory group ' + (index + 1),
      detail,
      basis: entities.length ? 'entity' : 'claim',
      claimCount,
      entityCount: entities.length,
      count: component.memberIds.length,
      color: index % 8,
      isolated: component.memberIds.length === 1,
    };
    for (const nodeId of component.memberIds) byNode.set(nodeId, entry);
    return entry;
  });
  return { byNode, list };
}

/** Apply project-local search, lifecycle, authority and community filters. */
function graphFilteredNodes(communityByNode = new Map()) {
  const graph = state.graph;
  if (!graph) return [];
  const query = state.graphSearch.trim().toLowerCase();
  return graph.nodes.filter((node) => {
    if (
      state.graphNodeType !== 'all'
      && (node.nodeType ?? 'claim') !== state.graphNodeType
    ) return false;
    if (
      state.graphNodeState !== 'all'
      && node.state !== state.graphNodeState
    ) return false;
    if (state.graphGroup !== 'all' && node.group !== state.graphGroup) return false;
    if (state.graphCommunity !== 'all') {
      const community = communityByNode.get(node.id);
      if (!community || community.id !== state.graphCommunity) return false;
    }
    if (state.graphScope === 'project' && state.graphBranchFilter !== 'all') {
      const branches = node.branches ?? (node.branch ? [node.branch] : []);
      if (!branches.includes(state.graphBranchFilter)) return false;
    }
    if (!query && state.graphShowIsolated !== true) {
      const connected = graph.edges.some((edge) => edge.from === node.id || edge.to === node.id);
      if (!connected) return false;
    }
    if (!query) return true;
    return [
      node.ref,
      node.value,
      node.subject,
      node.predicate,
      node.kind,
      node.authority,
      node.state,
      node.label,
      node.entityKey,
      Array.isArray(node.branches) ? node.branches.join(' ') : '',
    ].some((value) => String(value ?? '').toLowerCase().includes(query));
  });
}

/** Keep only displayed edges and apply the selected relation-origin filter. */
function graphFilteredEdges(nodes) {
  const graph = state.graph;
  if (!graph) return [];
  const visible = new Set(nodes.map((node) => node.id));
  return graph.edges.filter((edge) => {
    if (!visible.has(edge.from) || !visible.has(edge.to)) return false;
    if (state.graphOrigin === 'all') return true;
    if (state.graphOrigin === 'typed') return edge.source === 'typed_relation';
    if (state.graphOrigin === 'entity') return edge.source === 'entity_projection';
    return edge.source !== 'typed_relation'
      && edge.source !== 'entity_projection'
      && edge.origin === state.graphOrigin;
  });
}

/** Render excerpts from recorded claim text only; never reinterpret content. */
function memoryDisplayTitle(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
    .replace(/^(?:memory|agent decision):\s*/i, '');
  return text || 'Untitled memory';
}

/** Two readable lines at a stable width; the full original stays in the inspector. */
function graphLabelLines(value, maxChars = 27) {
  const words = [...memoryDisplayTitle(value)].join('').split(/\s+/);
  const lines = ['', ''];
  let index = 0;
  for (const word of words) {
    const next = lines[index] ? lines[index] + ' ' + word : word;
    if ([...next].length <= maxChars) {
      lines[index] = next;
      continue;
    }
    if (index === 0) {
      if (!lines[0]) lines[0] = [...word].slice(0, maxChars).join('');
      index = 1;
      if ([...word].length > maxChars) {
        lines[1] = [...word].slice(maxChars, maxChars * 2 - 1).join('');
      } else {
        lines[1] = word;
      }
    } else {
      break;
    }
  }
  const original = memoryDisplayTitle(value);
  const shown = lines.filter(Boolean).join(' ');
  if ([...original].length > [...shown].length) {
    lines[1] = [...(lines[1] || lines[0])].slice(0, maxChars - 1).join('') + '…';
    if (!lines[1]) lines[1] = '…';
  }
  return lines.filter(Boolean);
}

/** Keep relation semantics from the actual edge, never from inferred keywords. */
function graphRelationLabel(edge) {
  return String(edge?.relation ?? 'related').replaceAll('_', ' ');
}

/** Compact circular node with the label progressively revealed by CSS. */
function graphNodeCircleSvg(node, { radius, community, labelVisible }) {
  const label = memoryDisplayTitle(node.value);
  const clipped = [...label].length > 34
    ? [...label].slice(0, 33).join('') + '…'
    : label;
  if (node.nodeType === 'entity') {
    const size = radius * 1.55;
    return "<rect class='graph-node-entity' x='" + (-size / 2).toFixed(2)
      + "' y='" + (-size / 2).toFixed(2)
      + "' width='" + size.toFixed(2) + "' height='" + size.toFixed(2)
      + "' rx='2' transform='rotate(45)'></rect>"
      + "<circle class='graph-node-ring' r='" + (radius + 4).toFixed(2) + "'></circle>"
      + (labelVisible && clipped
        ? "<text class='graph-node-label' y='" + (radius + 15).toFixed(2) + "' text-anchor='middle'>" + escapeHtml(clipped) + '</text>'
        : '');
  }
  return "<circle class='graph-node-halo' r='" + (radius + 7).toFixed(2) + "'></circle>"
    + "<circle class='graph-node-dot community-" + Number(community?.color ?? 0) + "' r='" + radius.toFixed(2) + "'></circle>"
    + "<circle class='graph-node-ring' r='" + (radius + 2.5).toFixed(2) + "'></circle>"
    + (labelVisible && clipped
      ? "<text class='graph-node-label' y='" + (radius + 14).toFixed(2) + "' text-anchor='middle'>" + escapeHtml(clipped) + '</text>'
      : '');
}

/** Only actual selected-node relations receive inline semantic labels. */
function graphSelectedRelationNote(edge, from, to, selected) {
  if (!selected || (edge.from !== selected.id && edge.to !== selected.id)) return '';
  const relation = graphRelationLabel(edge);
  const width = Math.min(196, Math.max(68, relation.length * 7.3 + 24));
  const x = ((from.x + to.x) / 2).toFixed(2);
  const y = ((from.y + to.y) / 2).toFixed(2);
  const source = edge.source === 'typed_relation' ? 'advisory' : edge.origin;
  const direction = edge.from === selected.id ? 'outgoing' : 'incoming';
  return "<g class='graph-edge-note " + escapeHtml(source) + "' transform='translate(" + x + ' ' + y + ")'>"
    + "<rect x='" + (-width / 2).toFixed(1) + "' y='-12' width='" + width.toFixed(1) + "' height='24' rx='5'></rect>"
    + "<text y='4' text-anchor='middle'>" + escapeHtml(relation) + '</text>'
    + '<title>' + escapeHtml(relation + ' · ' + direction) + '</title></g>';
}
function graphPositions(nodes, edges) {
  const width = 1000;
  const height = 680;
  const pad = 56;
  const sorted = [...nodes].sort((left, right) => left.id.localeCompare(right.id, 'en'));
  const positions = new Map();
  if (sorted.length === 0) return positions;
  if (sorted.length === 1) {
    positions.set(sorted[0].id, { x: width / 2, y: height / 2 });
    return positions;
  }

  const radius = Math.min(width, height) * 0.37;
  sorted.forEach((node, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / sorted.length;
    const seed = [...node.id].reduce((value, char) => (
      (value * 31 + char.charCodeAt(0)) >>> 0
    ), 7);
    const jitterX = ((seed % 97) / 97 - 0.5) * 54;
    const jitterY = (((seed >>> 7) % 97) / 97 - 0.5) * 54;
    positions.set(node.id, {
      x: width / 2 + Math.cos(angle) * radius + jitterX,
      y: height / 2 + Math.sin(angle) * radius + jitterY,
    });
  });

  const nodeIds = sorted.map((node) => node.id);
  const iterations = sorted.length > 220 ? 4 : sorted.length > 100 ? 6 : 10;
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const delta = new Map(nodeIds.map((id) => [id, { x: 0, y: 0 }]));
    const repel = sorted.length > 220 ? 1500 : 2600;
    for (let leftIndex = 0; leftIndex < nodeIds.length; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < nodeIds.length; rightIndex += 1) {
        const leftId = nodeIds[leftIndex];
        const rightId = nodeIds[rightIndex];
        const left = positions.get(leftId);
        const right = positions.get(rightId);
        let dx = left.x - right.x;
        let dy = left.y - right.y;
        let distanceSquared = dx * dx + dy * dy;
        if (distanceSquared < 25) {
          dx += (leftIndex % 3) - 1;
          dy += (rightIndex % 3) - 1;
          distanceSquared = Math.max(25, dx * dx + dy * dy);
        }
        const distance = Math.sqrt(distanceSquared);
        const force = Math.min(7, repel / distanceSquared);
        const ux = dx / distance;
        const uy = dy / distance;
        delta.get(leftId).x += ux * force;
        delta.get(leftId).y += uy * force;
        delta.get(rightId).x -= ux * force;
        delta.get(rightId).y -= uy * force;
      }
    }

    for (const edge of edges) {
      const from = positions.get(edge.from);
      const to = positions.get(edge.to);
      if (!from || !to) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const distance = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const desired = edge.origin === 'explicit' ? 128 : 158;
      const strength = edge.origin === 'explicit' ? 0.026 : 0.014;
      const force = Math.max(-5, Math.min(5, (distance - desired) * strength));
      const ux = dx / distance;
      const uy = dy / distance;
      delta.get(edge.from).x += ux * force;
      delta.get(edge.from).y += uy * force;
      delta.get(edge.to).x -= ux * force;
      delta.get(edge.to).y -= uy * force;
    }

    for (const id of nodeIds) {
      const point = positions.get(id);
      const move = delta.get(id);
      point.x = Math.max(pad, Math.min(width - pad, point.x + move.x));
      point.y = Math.max(pad, Math.min(height - pad, point.y + move.y));
    }
  }

  return positions;
}


/** Human-readable presentation labels never change the canonical authority. */
function graphAuthorityLabel(authority) {
  return ({
    user_direct: 'Direct user statement',
    agent_inference: 'Agent interpretation',
    repo_trusted: 'Repository-backed evidence',
    session: 'Session observation',
    tool: 'Tool observation',
    untrusted: 'Unverified source',
  })[authority] ?? String(authority ?? 'Unknown').replaceAll('_', ' ');
}

/** Git verification is independent of the memory source's authority. */
function graphFreshnessLabel(status) {
  return ({
    fresh: 'Git file verified',
    stale: 'Git file not verified',
    unchecked: 'Git check unavailable',
    not_repository: 'Not a Git record',
  })[status] ?? 'Verification unknown';
}

/** Explain why a Git check passed, failed or does not apply. */
function graphFreshnessHelp(status) {
  return ({
    fresh: 'The recorded file matches the selected checkout at this revision.',
    stale: 'The recorded Git blob could not be verified here. It may have changed, disappeared or become inaccessible.',
    unchecked: 'The file was not verified. Check the selected repository, branch and Git access.',
    not_repository: 'This memory is not based on a repository file. Git freshness does not apply.',
  })[status] ?? 'No verified Git freshness result is available.';
}

/** Summarize all scoped graph nodes, regardless of the active UI filters. */
function graphVerificationSummary(graph) {
  const statuses = { fresh: 0, stale: 0, unchecked: 0 };
  for (const node of graph?.nodes ?? []) {
    const status = node.freshness?.status;
    if (Object.hasOwn(statuses, status)) statuses[status] += 1;
  }
  const total = statuses.fresh + statuses.stale + statuses.unchecked;
  if (graph?.gitContext?.status !== 'verified') {
    if (total === 0) return {
      tone: 'neutral', label: 'MEMORY SCOPE',
      title: 'User memory scope',
      message: 'No repository-backed memories in this scope. Git freshness does not apply.',
      count: '0 Git-linked',
    };
    return {
      tone: 'caution', label: 'GIT CONTEXT',
      title: 'Repository verification unavailable',
      message: 'The selected checkout is not verified. Repository memories must not be treated as fresh.',
      count: total + ' Git-linked',
    };
  }
  if (statuses.stale > 0) return {
    tone: 'caution', label: 'EVIDENCE STATUS',
    title: statuses.stale + (statuses.stale === 1 ? ' Git-linked memory needs review' : ' Git-linked memories need review'),
    message: 'At least one recorded file could not be verified. Open a node to inspect its evidence.',
    count: statuses.fresh + ' / ' + total + ' verified',
  };
  if (statuses.unchecked > 0) return {
    tone: 'caution', label: 'EVIDENCE STATUS',
    title: 'Some Git-linked memories are unchecked',
    message: 'A verified checkout does not guarantee that each referenced file was checked.',
    count: statuses.fresh + ' / ' + total + ' verified',
  };
  if (total === 0 && graph?.stats?.truncated) return {
    tone: 'neutral', label: 'EVIDENCE STATUS',
    title: 'No Git-linked memories in the returned graph',
    message: 'The graph is limited. Omitted memories may include Git-linked evidence.',
    count: '0 Git-linked shown',
  };
  if (total === 0) return {
    tone: 'neutral', label: 'EVIDENCE STATUS',
    title: 'No repository-backed memories in this scope',
    message: 'The graph can show session or agent memories without any Git file evidence.',
    count: '0 Git-linked',
  };
  return {
    tone: 'verified', label: 'EVIDENCE STATUS',
    title: 'Repository evidence verified',
    message: 'All Git-linked nodes in this scoped graph match the selected checkout.',
    count: statuses.fresh + ' / ' + total + ' verified',
  };
}

/** Normalize origin terminology without changing underlying edge classes. */
function graphRelationOriginLabel(edge) {
  if (edge?.source === 'typed_relation') return 'Advisory';
  if (edge?.source === 'entity_projection') return 'Entity';
  if (edge?.origin === 'inferred') return 'Similarity';
  return 'Recorded';
}

/** Restore keyboard focus and text selection after graph controls rerender. */
function restoreGraphControlFocus(id, selection = null) {
  const target = document.getElementById(id);
  if (!target) return;
  target.focus({ preventScroll: true });
  if (selection && typeof target.setSelectionRange === 'function'
    && Number.isInteger(selection.start) && Number.isInteger(selection.end)) {
    target.setSelectionRange(selection.start, selection.end);
  }
}

/** Focus the re-rendered SVG node and reveal it only when outside the viewport. */
function focusSelectedGraphNode(nodeId) {
  const next = [...el.view.querySelectorAll('.graph-node[data-graph-node]')]
    .find((item) => item.dataset.graphNode === nodeId);
  if (!next) return;
  next.focus({ preventScroll: true });
  if (typeof next.getBoundingClientRect !== 'function') return;
  const box = next.getBoundingClientRect();
  const viewport = window.visualViewport;
  const viewportWidth = viewport?.width ?? window.innerWidth;
  const viewportHeight = viewport?.height ?? window.innerHeight;
  const viewportLeft = viewport?.offsetLeft ?? 0;
  const viewportTop = viewport?.offsetTop ?? 0;
  const canvas = next.closest?.('.graph-canvas-wrap')?.getBoundingClientRect();
  const outsideViewport = box.top < viewportTop || box.bottom > viewportTop + viewportHeight
    || box.left < viewportLeft || box.right > viewportLeft + viewportWidth;
  const outsideCanvas = canvas && (box.top < canvas.top || box.bottom > canvas.bottom
    || box.left < canvas.left || box.right > canvas.right);
  if ((outsideViewport || outsideCanvas) && typeof next.scrollIntoView === 'function') {
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

/** Format distinct canonical, typed and embedding-provenance descriptions. */
function graphEdgeProvenance(edge) {
  const provenance = edge?.provenance ?? {};
  if (edge?.source === 'typed_relation') {
    return [
      'Advisory',
      provenance.policyVersion,
      provenance.sourceEvidenceId ? compactTechnicalId(provenance.sourceEvidenceId) : null,
      provenance.targetEvidenceId ? compactTechnicalId(provenance.targetEvidenceId) : null,
      provenance.validatedAt ? dateTime(provenance.validatedAt) : null,
      provenance.reason ? String(provenance.reason).slice(0, 180) : null,
    ].filter(Boolean).join(' · ');
  }
  if (edge?.source === 'entity_projection') {
    return 'derived entity membership · source claim text';
  }
  if (edge?.origin === 'inferred') {
    const model = [provenance.modelId, provenance.modelRevision]
      .filter(Boolean)
      .join('@');
    const dimensions = Number.isFinite(Number(provenance.dimensions))
      ? `${Number(provenance.dimensions)}d`
      : null;
    return [model, dimensions].filter(Boolean).join(' · ') || 'embedding similarity';
  }
  if (edge?.relation === 'conflicts_with') {
    return provenance.state ? `conflict ${provenance.state}` : 'canonical conflict';
  }
  return [
    provenance.evidenceId ? compactTechnicalId(provenance.evidenceId) : null,
    provenance.createdAt ? dateTime(provenance.createdAt) : null,
  ].filter(Boolean).join(' · ') || 'canonical lifecycle';
}

/** Small-screen readable index of real visible edges; no relation inference. */
function graphConnectionIndex(nodes, edges) {
  if (!edges.length) return '';
  const byId = new Map(nodes.map(node => [node.id, node]));
  const rows = edges.slice(0, 12).map(edge => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) return '';
    return '<button class="graph-connection-row" type="button" data-graph-node="'
      + escapeHtml(to.id) + '"><span>' + escapeHtml(memoryDisplayTitle(from.value))
      + '</span><strong>' + escapeHtml(graphRelationLabel(edge)) + ' · '
      + escapeHtml(graphRelationOriginLabel(edge)) + '</strong><span>'
      + escapeHtml(memoryDisplayTitle(to.value)) + '</span></button>';
  }).join('');
  return '<details class="graph-connection-index"><summary>'
    + number(edges.length) + ' visible connections</summary><div class="graph-connection-rows">'
    + rows + '</div>' + (edges.length > 12
      ? '<p class="graph-connection-limit">Showing the first 12. Filter memories for more.</p>'
      : '') + '</details>';
}
function graphNeighbors(node, edges) {
  if (!node || !state.graph) return [];
  const byId = new Map(state.graph.nodes.map((item) => [item.id, item]));
  return edges
    .filter((edge) => edge.from === node.id || edge.to === node.id)
    .map((edge) => {
      const neighborId = edge.from === node.id ? edge.to : edge.from;
      return { edge, node: byId.get(neighborId) ?? null };
    })
    .filter((item) => item.node)
    .sort((left, right) => (
      (left.edge.origin === right.edge.origin ? 0 : left.edge.origin === 'explicit' ? -1 : 1)
      || Number(right.edge.weight ?? 0) - Number(left.edge.weight ?? 0)
      || left.node.ref.localeCompare(right.node.ref, 'en')
    ));
}

function graphInspector(node, visibleEdges) {
  if (!node) {
    return `
      <div class="inspector-empty">
        Select a graph node to inspect its memory metadata and connected relations.
      </div>
    `;
  }
  const neighbors = graphNeighbors(node, visibleEdges);
  const usage = node.usage ?? {};
  return `
    <div class="inspector-scroll">
      <div class="inspector-head">
        <div class="inspector-ref">${escapeHtml(node.ref)}</div>
        <h2>${escapeHtml(node.value)}</h2>
        <p class="graph-inspector-subtitle">What this memory records, where it came from and which connections are visible.</p>
      </div>
      <div class="graph-evidence-status ${escapeHtml(node.freshness?.status ?? 'unknown')}">
        <span class="graph-evidence-kicker">VERIFICATION CONTEXT</span>
        <strong>${escapeHtml(graphFreshnessLabel(node.freshness?.status))}</strong>
        <p>${escapeHtml(graphFreshnessHelp(node.freshness?.status))}</p>
      </div>
      <section class="inspect-section">
        <h3>Source & state</h3>
        ${definition([
          ['Evidence authority', graphAuthorityLabel(node.authority)],
          ['Record state', node.state, statusClass(node.state)],
          ['Lifecycle state', node.lifecycleStatus],
          ['Evidence group', node.groupLabel || graphAuthorityLabel(node.group)],
          ['Recorded', dateTime(node.createdAt)],
        ])}
        <details class="graph-technical">
          <summary>Technical metadata</summary>
          ${definition([
            ['Kind', node.kind],
            ['Subject', node.subject],
            ['Predicate', node.predicate],
            ['Raw authority', node.authority],
            ['Raw Git state', node.freshness?.status || 'unknown'],
            ['Git detail', node.freshness?.explanation],
            ['Semantic index', node.semanticIndexed ? 'indexed' : 'not indexed'],
          ])}
        </details>
        <div class="action-row graph-open-row">
          <button id="graph-open-memory" class="text-action" type="button">
            Open in Memories
          </button>
        </div>
      </section>
      <section class="inspect-section">
        <h3>Recall usage</h3>
        ${definition([
          ['Retrieved', number(usage.retrievalCount)],
          ['Budget retained', number(usage.retainedCount)],
          ['In context', number(usage.contextCount)],
          ['Last retained', dateTime(usage.lastRetainedAt)],
          ['Last context', dateTime(usage.lastContextAt)],
        ])}
      </section>
      <section class="inspect-section">
        <h3>Connected memories</h3>
        <p class="graph-section-intro">Recorded connections and advisory suggestions are different kinds of evidence. Select a neighbor to inspect it.</p>
        <div class="graph-neighbor-list">
          ${neighbors.length
            ? neighbors.map(({ edge, node: neighbor }) => `
                <button class="graph-neighbor" type="button" data-graph-node="${escapeHtml(neighbor.id)}">
                  <span class="graph-neighbor-top">
                    <span class="graph-neighbor-name">${escapeHtml(memoryDisplayTitle(neighbor.value))}</span>
                    <span class="graph-origin ${escapeHtml(edge.origin)}">${escapeHtml(graphRelationOriginLabel(edge))}</span>
                  </span>
                  <span class="graph-neighbor-relation">${edge.from === node.id ? 'Outgoing' : 'Incoming'} · ${escapeHtml(graphRelationLabel(edge))}</span>
                  <span class="graph-neighbor-meta">
                    <span class="graph-neighbor-ref">${escapeHtml(neighbor.ref)}</span> · ${edge.relation === 'semantic_similarity' ? `weight ${Number(edge.weight ?? 0).toFixed(3)} · ` : ''}${escapeHtml(graphEdgeProvenance(edge))}
                  </span>
                </button>
              `).join('')
            : '<div class="inline-empty">No visible relations for this node.</div>'}
        </div>
      </section>
    </div>
  `;
}

/** Edge details stay compact and never imply more authority than recorded. */
function graphEdgeInspector(edge, nodes) {
  const from = nodes.find((node) => node.id === edge.from) ?? null;
  const to = nodes.find((node) => node.id === edge.to) ?? null;
  return `
    <div class="graph-edge-inspector">
      <span class="graph-evidence-kicker">RELATION</span>
      <h2>${escapeHtml(graphRelationLabel(edge))}</h2>
      <p class="inline-empty">${escapeHtml(graphEdgeProvenance(edge))}</p>
      <dl class="detail-list">
        <div><dt>Origin</dt><dd>${escapeHtml(graphRelationOriginLabel(edge))}</dd></div>
        <div><dt>State</dt><dd>${edge.current === false ? 'historical' : 'current'}</dd></div>
        ${edge.relation === 'semantic_similarity' ? `<div><dt>Similarity</dt><dd>${Number(edge.weight ?? 0).toFixed(3)}</dd></div>` : ''}
        ${edge.modelId ? `<div><dt>Embedding</dt><dd>${escapeHtml(edge.modelId)}${edge.modelRevision ? ' · ' + escapeHtml(String(edge.modelRevision).slice(0, 12)) : ''}</dd></div>` : ''}
      </dl>
      <div class="graph-edge-endpoints">
        ${from ? `<button class="graph-neighbor" type="button" data-graph-node="${escapeHtml(from.id)}"><span class="graph-neighbor-name">${escapeHtml(memoryDisplayTitle(from.value))}</span><span class="graph-neighbor-ref">${escapeHtml(from.ref)}</span></button>` : ''}
        ${to ? `<button class="graph-neighbor" type="button" data-graph-node="${escapeHtml(to.id)}"><span class="graph-neighbor-name">${escapeHtml(memoryDisplayTitle(to.value))}</span><span class="graph-neighbor-ref">${escapeHtml(to.ref)}</span></button>` : ''}
      </div>
    </div>
  `;
}

/** Entity detail: derived node, never a Claim or support relation. */
function graphEntityInspector(node, nodes) {
  const claims = (node.claimIds ?? [])
    .map((claimId) => nodes.find((item) => item.id === claimId))
    .filter(Boolean);
  const branches = node.branches ?? (node.branch ? [node.branch] : []);
  return `
    <div class="graph-entity-inspector">
      <span class="graph-evidence-kicker">DERIVED ENTITY</span>
      <h2>${escapeHtml(node.label ?? node.value)}</h2>
      <p class="inline-empty">Derived from claim text. This is not a Claim, approval, or proof of support.</p>
      <dl class="detail-list">
        <div><dt>Entity kind</dt><dd>${escapeHtml(node.entityKind ?? 'concept')}</dd></div>
        <div><dt>Claims</dt><dd>${number(claims.length)}</dd></div>
        <div><dt>Branches</dt><dd>${escapeHtml(branches.join(', ') || '—')}</dd></div>
        <div><dt>Source</dt><dd>${escapeHtml(node.provenance?.sourceRef ?? 'entity projection')}</dd></div>
        <div><dt>Evidence refs</dt><dd>${number(node.provenance?.evidenceIds?.length ?? 0)}</dd></div>
      </dl>
      <div class="graph-entity-claims">
        ${claims.length ? claims.map((claim) => `
          <button class="graph-neighbor" type="button" data-graph-node="${escapeHtml(claim.id)}">
            <span class="graph-neighbor-top">
              <span class="graph-neighbor-name">${escapeHtml(memoryDisplayTitle(claim.value))}</span>
              <span class="graph-origin">${escapeHtml(claim.branch ?? '')}</span>
            </span>
            <span class="graph-neighbor-meta">${escapeHtml(claim.ref)} · ${escapeHtml(claim.state)}</span>
          </button>
        `).join('') : '<div class="inline-empty">No visible claims for this entity in the current filter.</div>'}
      </div>
    </div>
  `;
}

/** Render a bounded read-only graph without implying advisory authority. */
function renderGraph() {
  const renderStarted = perfNow();
  if (state.graphLoading && !state.graph) {
    loading();
    return;
  }
  if (state.graphError) {
    el.view.innerHTML = `<div class="error">${escapeHtml(state.graphError)}</div>`;
    return;
  }
  if (!state.graph) {
    el.view.innerHTML = '<div class="empty">Graph data has not been loaded for this scope.</div>';
    return;
  }

  const communities = graphCommunityData(state.graph.nodes, state.graph.edges);
  const visibleCommunities = communities.list.filter((item) => (
    state.graphShowIsolated || !item.isolated
  ));
  if (
    state.graphCommunity !== 'all'
    && !visibleCommunities.some((item) => item.id === state.graphCommunity)
  ) {
    state.graphCommunity = 'all';
  }
  const nodes = graphFilteredNodes(communities.byNode);
  const edges = graphFilteredEdges(nodes);
  const states = [...new Set(state.graph.nodes.map((node) => node.state))].sort();
  const groups = state.graph.groups ?? [];
  const positions = graphPositions(nodes, edges);
  for (const [nodeId, point] of Object.entries(state.graphPositionOverrides)) {
    if (positions.has(nodeId)) positions.set(nodeId, { ...point });
  }
  const graphWidth = 1000;
  const graphHeight = 680;
  const degrees = new Map(nodes.map((node) => [node.id, 0]));
  for (const edge of edges) {
    if (degrees.has(edge.from)) degrees.set(edge.from, degrees.get(edge.from) + 1);
    if (degrees.has(edge.to)) degrees.set(edge.to, degrees.get(edge.to) + 1);
  }
  const selectedEdge = state.selectedGraphEdgeId
    ? edges.find((edge) => edge.id === state.selectedGraphEdgeId) ?? null
    : null;
  const selected = nodes.find((node) => node.id === state.selectedGraphNodeId)
    ?? nodes.find((node) => node.state === 'active')
    ?? nodes[0]
    ?? null;
  if (selected && selected.id !== state.selectedGraphNodeId) {
    state.selectedGraphNodeId = selected.id;
  }
  const neighborIds = new Set(selected ? [selected.id] : []);
  if (selected) {
    for (const edge of edges) {
      if (edge.from === selected.id) neighborIds.add(edge.to);
      if (edge.to === selected.id) neighborIds.add(edge.from);
    }
  }
  const dimSelection = Boolean(selected && state.graphSelectionExplicit);

  const labelEveryNode = nodes.length <= 24;
  const labelDegreeFloor = nodes.length <= 40 ? 4 : nodes.length <= 200 ? 8 : 50;
  const stats = state.graph.stats ?? {};
  const gitContext = state.graph.gitContext ?? { status: 'unconfigured', revisionSha: null };
  const verification = graphVerificationSummary(state.graph);
  const previousCanvas = el.view.querySelector?.('.graph-canvas-wrap');
  const priorScroll = previousCanvas
    ? { left: previousCanvas.scrollLeft, top: previousCanvas.scrollTop }
    : null;
  el.view.innerHTML = `
    <div class="graph-layout ${state.graphInspectorOpen ? 'is-details-open' : ''}">
      <section class="graph-stage" aria-label="Memory connections">
        <div class="graph-context" data-verification-tone="${escapeHtml(verification.tone)}">
          <div class="graph-context-body">
            <span class="graph-context-kicker">${escapeHtml(verification.label)}</span>
            <strong>${escapeHtml(verification.title)}</strong>
            <p>${escapeHtml(verification.message)}</p>
          </div>
          <span class="graph-context-count">${escapeHtml(verification.count)}</span>
        </div>
        <div class="graph-toolbar">
          <label class="sr-only" for="graph-search">Search memories in this graph</label>
          <input
            id="graph-search"
            class="search"
            type="search"
            autocomplete="off"
            placeholder="Find a memory, source or topic…"
            value="${escapeHtml(state.graphSearch)}"
          >
          <select id="graph-scope-filter" class="filter" aria-label="Graph scope">
            <option value="branch" ${state.graphScope === 'branch' ? 'selected' : ''}>Branch graph</option>
            <option value="project" ${state.graphScope === 'project' ? 'selected' : ''}>Project graph</option>
          </select>
          <select id="graph-origin-filter" class="filter" aria-label="Relation type">
            <option value="all" ${state.graphOrigin === 'all' ? 'selected' : ''}>All relations</option>
            <option value="explicit" ${state.graphOrigin === 'explicit' ? 'selected' : ''}>Recorded only</option>
            <option value="inferred" ${state.graphOrigin === 'inferred' ? 'selected' : ''}>Similarity only</option>
            <option value="typed" ${state.graphOrigin === 'typed' ? 'selected' : ''}>Advisory only</option>
            <option value="entity" ${state.graphOrigin === 'entity' ? 'selected' : ''}>Entity links</option>
          </select>
          <select id="graph-group-filter" class="filter" aria-label="Filter graph by Evidence authority">
            <option value="all" ${state.graphGroup === 'all' ? 'selected' : ''}>All sources</option>
            ${groups.map((group) => `
              <option value="${escapeHtml(group.id)}" ${group.id === state.graphGroup ? 'selected' : ''}>
                ${escapeHtml(group.label)} (${number(group.count)})
              </option>
            `).join('') }
          </select>
          <select id="graph-state-filter" class="filter" aria-label="Filter graph by memory state">
            <option value="all">All states</option>
            ${states.map((value) => `
              <option value="${escapeHtml(value)}" ${value === state.graphNodeState ? 'selected' : ''}>
                ${escapeHtml(value)}
              </option>
            `).join('')}
          </select>
          <select id="graph-community-filter" class="filter" aria-label="Filter graph by community">
            <option value="all">All communities</option>
            ${visibleCommunities.map((community) => `
              <option value="${escapeHtml(community.id)}" ${community.id === state.graphCommunity ? 'selected' : ''}>
                ${escapeHtml(community.label)} (${number(community.count)})
              </option>
            `).join('')}
          </select>
          <select id="graph-node-type-filter" class="filter" aria-label="Filter graph by node type">
            <option value="all" ${state.graphNodeType === 'all' ? 'selected' : ''}>All nodes</option>
            <option value="claim" ${state.graphNodeType === 'claim' ? 'selected' : ''}>Claims</option>
            <option value="entity" ${state.graphNodeType === 'entity' ? 'selected' : ''}>Entities</option>
          </select>
          <label class="graph-toggle">
            <input type="checkbox" id="graph-show-isolated"${state.graphShowIsolated ? ' checked' : ''}>
            Isolated
          </label>
          ${state.graphScope === 'project' ? `
            <select id="graph-branch-filter" class="filter" aria-label="Filter graph by branch">
              <option value="all">All branches</option>
              ${(state.graph.branches ?? []).map((value) => `
                <option value="${escapeHtml(value)}" ${value === state.graphBranchFilter ? 'selected' : ''}>${escapeHtml(value)}</option>
              `).join('')}
            </select>
          ` : ''}
          <label class="graph-threshold" for="graph-threshold">
            Similarity
            <select id="graph-threshold" class="filter" aria-label="Semantic similarity threshold">
              ${[0.70, 0.75, 0.82, 0.88].map((value) => `
                <option value="${value}" ${value === state.graphSimilarityThreshold ? 'selected' : ''}>≥ ${value.toFixed(2)}</option>
              `).join('')}
            </select>
          </label>
          <div class="graph-zoom-controls" role="group" aria-label="Graph view controls">
            <button type="button" class="graph-control" id="graph-zoom-out" aria-label="Zoom out">−</button>
            <button type="button" class="graph-control" id="graph-zoom-in" aria-label="Zoom in">+</button>
            <button type="button" class="graph-control" id="graph-fit-view">Fit</button>
            <button type="button" class="graph-control" id="graph-reset-view">Reset</button>
            <button type="button" class="graph-control" id="graph-fullscreen" aria-label="Fullscreen graph">⛶</button>
          </div>
        </div>
        <div class="graph-meta">
          <div class="graph-legend graph-legend-desktop" aria-label="Graph relation legend">
            <span class="graph-legend-item"><span class="graph-legend-swatch explicit"></span>Explicit relation · recorded</span>
            <span class="graph-legend-item"><span class="graph-legend-swatch typed"></span>Advisory typed · not proof</span>
            <span class="graph-legend-item"><span class="graph-legend-swatch inferred"></span>Inferred similarity (optional)</span>
            <span class="graph-legend-item"><span class="graph-legend-swatch entity"></span>Entity membership · derived</span>
            <details class="graph-community-legend">
              <summary>${visibleCommunities.length} communities</summary>
              <div class="graph-legend">
                ${visibleCommunities.slice(0, 12).map((community) => `
                  <span class="graph-legend-item">
                    <span class="graph-community-dot community-${community.color}"></span>
                    ${escapeHtml(community.label)} (${number(community.count)})
                  </span>
                `).join('')}
              </div>
            </details>
          </div>
          <details class="graph-legend-mobile">
            <summary>Connection key</summary>
            <div class="graph-legend" aria-label="Connection types">
              <span class="graph-legend-item"><span class="graph-legend-swatch explicit"></span>Recorded</span>
              <span class="graph-legend-item"><span class="graph-legend-swatch typed"></span>Advisory, not proof</span>
              <span class="graph-legend-item"><span class="graph-legend-swatch inferred"></span>Similarity suggestion</span>
              <span class="graph-legend-item"><span class="graph-legend-swatch entity"></span>Entity link</span>
            </div>
          </details>
          <div class="graph-stats">
            <span>${number(nodes.length)} of ${number(stats.nodeCount)} nodes shown</span>
            <span>·</span>
            <span>${number(edges.length)} of ${number(stats.edgeCount)} links shown</span>
            <span>· ${number(stats.typedRelations)} typed</span>
            <span>· ${number(stats.inferredEdges)} semantic</span>
            <span>· ${number(stats.entityNodes)} entities</span>
            <span>· ${number(stats.entityEdges)} entity links</span>
            <span>· ${communities.list.filter((item) => item.isolated).length} isolated${state.graphShowIsolated ? '' : ' hidden'}</span>
            <span>· ${visibleCommunities.length} communities</span>
            <span>· Similarity ≥ ${Number(stats.semanticThreshold ?? state.graphSimilarityThreshold).toFixed(2)}</span>
            ${state.graphScope === 'project' ? '<span>· Project scope · branch provenance preserved</span>' : ''}
            <span id="graph-perf">API ${state.graphApiMs ?? '—'} ms · render ${state.graphRenderMs ?? '—'} ms</span>
            <span>· Checkout: ${gitContext.status === 'verified' ? 'verified' : 'not verified'}</span>
            ${stats.typedRelationsOmittedByBound > 0 ? `<span>· ${number(stats.typedRelationsOmittedByBound)} advisory links omitted</span>` : ''}
            ${stats.repositoryNodesUnchecked ? `<span>· ${number(stats.repositoryNodesUnchecked)} Git records unchecked</span>` : ''}
            ${stats.truncated ? `<span>· ${number(stats.omittedClaims)} omitted by bound</span>` : ''}
            ${stats.entityNodesOmitted > 0 ? `<span>· ${number(stats.entityNodesOmitted)} entities omitted</span>` : ''}
            ${stats.entityEdgesOmitted > 0 ? `<span>· ${number(stats.entityEdgesOmitted)} entity links omitted</span>` : ''}
          </div>
        </div>
        ${graphConnectionIndex(nodes, edges)}
        <div class="graph-canvas-wrap">
          ${nodes.length ? `
            <svg class="graph-canvas" data-graph-canvas viewBox="0 0 ${graphWidth} ${graphHeight}" role="group" aria-label="Interactive memory relation graph">
              <g class="graph-viewport" data-graph-viewport transform="translate(${Number(state.graphPanX).toFixed(2)} ${Number(state.graphPanY).toFixed(2)}) scale(${Number(state.graphZoom).toFixed(3)})">
              <g class="graph-edges">
                ${edges.map((edge) => {
                  const from = positions.get(edge.from);
                  const to = positions.get(edge.to);
                  if (!from || !to) return '';
                  const mx = (from.x + to.x) / 2 + (to.y - from.y) * 0.06;
                  const my = (from.y + to.y) / 2 + (from.x - to.x) * 0.06;
                  const edgeClass = [
                    'graph-edge',
                    edge.origin,
                    edge.source || '',
                    edge.current === false ? 'is-historical' : '',
                    dimSelection && edge.from !== selected.id && edge.to !== selected.id ? 'is-dimmed' : '',
                    selectedEdge?.id === edge.id ? 'is-selected' : '',
                  ].filter(Boolean).join(' ');
                  return `
                    <path
                      class="graph-edge-hit"
                      data-graph-edge="${escapeHtml(edge.id)}"
                      d="M ${from.x.toFixed(2)} ${from.y.toFixed(2)} Q ${mx.toFixed(2)} ${my.toFixed(2)} ${to.x.toFixed(2)} ${to.y.toFixed(2)}"
                      aria-hidden="true"
                    ></path>
                    <path
                      class="${edgeClass}"
                      data-graph-edge="${escapeHtml(edge.id)}"
                      d="M ${from.x.toFixed(2)} ${from.y.toFixed(2)} Q ${mx.toFixed(2)} ${my.toFixed(2)} ${to.x.toFixed(2)} ${to.y.toFixed(2)}"
                      tabindex="0"
                      role="button"
                      aria-label="${escapeHtml(graphRelationLabel(edge) + ' relation')}"
                    >
                      <title>${escapeHtml(edge.relation)} · ${escapeHtml(edge.origin)}${edge.relation === 'semantic_similarity' && Number.isFinite(edge.weight) ? ` · ${edge.weight.toFixed(3)}` : ''}</title>
                    </path>
                    ${selectedEdge?.id === edge.id
                      ? graphSelectedRelationNote(edge, from, to, { id: edge.from })
                      : dimSelection && !selectedEdge && edge.source !== 'entity_projection'
                        ? graphSelectedRelationNote(edge, from, to, selected)
                        : ''}
                  `;
                }).join('')}
              </g>
              <g class="graph-nodes">
                ${nodes.map((node) => {
                  const point = positions.get(node.id);
                  const selectedClass = node.id === selected?.id ? ' is-selected' : '';
                  const stateClass = ` state-${String(node.state ?? 'unknown').replace(/[^a-z0-9_-]/gi, '-')}`;
                  const groupClass = ` group-${String(node.group ?? 'unknown').replace(/[^a-z0-9_-]/gi, '-')}`;
                  const freshClass = ` freshness-${String(node.freshness?.status ?? 'unknown').replace(/[^a-z0-9_-]/gi, '-')}`;
                  const community = communities.byNode.get(node.id) ?? { color: 0 };
                  const entityClass = node.nodeType === 'entity' ? ' is-entity' : '';
                  const radius = 9 + Math.min(10, Math.sqrt(degrees.get(node.id) ?? 0) * 3.2)
                    + (node.id === selected?.id ? 3 : 0);
                  const dimmed = dimSelection && !neighborIds.has(node.id) ? ' is-dimmed' : '';
                  const labelVisible = labelEveryNode || node.id === selected?.id
                    || (degrees.get(node.id) ?? 0) >= labelDegreeFloor;
                  return `
                    <g
                      class="graph-node${selectedClass}${stateClass}${groupClass}${freshClass}${dimmed}${labelVisible ? ' is-labeled' : ''}${entityClass} community-${community.color}"
                      data-graph-node="${escapeHtml(node.id)}"
                      transform="translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})"
                      role="button"
                      tabindex="0"
                      aria-pressed="${node.id === selected?.id ? 'true' : 'false'}"
                      aria-label="${escapeHtml(`${memoryDisplayTitle(node.value)}; ${node.state}; ${graphAuthorityLabel(node.authority)}`)}"
                    >
                      ${graphNodeCircleSvg(node, { radius, community, labelVisible })}
                      <title>${escapeHtml(node.ref)} · ${escapeHtml(node.state)} · ${escapeHtml(node.value)}</title>
                    </g>
                  `;
                }).join('')}
              </g>
              </g>
            </svg>
          ` : '<div class="empty">No graph nodes match the current filters.</div>'}
        </div>
      </section>
      <aside class="graph-inspector" aria-label="Selected memory details">
        <div class="mobile-detail-heading"><strong>Memory details</strong><button class="text-action" id="graph-close-details" type="button">Close</button></div>
        ${selectedEdge
          ? graphEdgeInspector(selectedEdge, nodes)
          : (selected?.nodeType === 'entity'
            ? graphEntityInspector(selected, state.graph.nodes)
            : graphInspector(selected, edges))}
      </aside>
    </div>
  `;

  state.graphRenderMs = Math.round(perfNow() - renderStarted);
  const perfTarget = el.view.querySelector('#graph-perf');
  if (perfTarget) {
    perfTarget.textContent = 'API ' + (state.graphApiMs ?? '—')
      + ' ms · render ' + state.graphRenderMs + ' ms';
  }

  // Keep canvas navigation stable during search, selection and 10-second refresh.
  const activeCanvas = el.view.querySelector?.('.graph-canvas-wrap');
  if (activeCanvas && priorScroll) {
    activeCanvas.scrollLeft = priorScroll.left;
    activeCanvas.scrollTop = priorScroll.top;
  } else if (activeCanvas) {
    activeCanvas.scrollLeft = (activeCanvas.scrollWidth - activeCanvas.clientWidth) / 2;
    activeCanvas.scrollTop = (activeCanvas.scrollHeight - activeCanvas.clientHeight) / 2;
  }

  const search = document.querySelector('#graph-search');
  const origin = document.querySelector('#graph-origin-filter');
  const group = document.querySelector('#graph-group-filter');
  const nodeState = document.querySelector('#graph-state-filter');
  const community = document.querySelector('#graph-community-filter');
  const scope = document.querySelector('#graph-scope-filter');
  const nodeType = document.querySelector('#graph-node-type-filter');
  const showIsolated = document.querySelector('#graph-show-isolated');
  const branchFilter = document.querySelector('#graph-branch-filter');
  search?.addEventListener('input', () => {
    const selection = { start: search.selectionStart, end: search.selectionEnd };
    state.graphSearch = search.value;
    renderGraph();
    restoreGraphControlFocus('graph-search', selection);
  });
  origin?.addEventListener('change', () => {
    state.graphOrigin = origin.value;
    state.selectedGraphEdgeId = null;
    renderGraph();
    restoreGraphControlFocus('graph-origin-filter');
  });
  group?.addEventListener('change', () => {
    state.graphGroup = group.value;
    state.selectedGraphEdgeId = null;
    renderGraph();
    restoreGraphControlFocus('graph-group-filter');
  });
  nodeState?.addEventListener('change', () => {
    state.graphNodeState = nodeState.value;
    state.selectedGraphEdgeId = null;
    renderGraph();
    restoreGraphControlFocus('graph-state-filter');
  });
  community?.addEventListener('change', () => {
    state.graphCommunity = community.value;
    state.selectedGraphEdgeId = null;
    renderGraph();
    restoreGraphControlFocus('graph-community-filter');
  });
  scope?.addEventListener('change', async () => {
    state.graphScope = scope.value;
    state.graphBranchFilter = 'all';
    state.selectedGraphEdgeId = null;
    state.graphSelectionExplicit = false;
    await loadGraph({ render: true, preferredNodeId: null });
    restoreGraphControlFocus('graph-scope-filter');
  });
  nodeType?.addEventListener('change', () => {
    state.graphNodeType = nodeType.value;
    state.selectedGraphEdgeId = null;
    renderGraph();
    restoreGraphControlFocus('graph-node-type-filter');
  });
  showIsolated?.addEventListener('change', () => {
    state.graphShowIsolated = showIsolated.checked;
    state.selectedGraphEdgeId = null;
    renderGraph();
    restoreGraphControlFocus('graph-show-isolated');
  });
  branchFilter?.addEventListener('change', () => {
    state.graphBranchFilter = branchFilter.value;
    state.selectedGraphEdgeId = null;
    renderGraph();
    restoreGraphControlFocus('graph-branch-filter');
  });
  document.querySelector('#graph-threshold')?.addEventListener('change', async (event) => {
    state.graphSimilarityThreshold = Number(event.target.value);
    await loadGraph({ render: true, preferredNodeId: state.selectedGraphNodeId });
    restoreGraphControlFocus('graph-threshold');
  });

  const svg = el.view.querySelector('[data-graph-canvas]');
  const viewport = el.view.querySelector('[data-graph-viewport]');
  const applyViewport = () => {
    if (!viewport) return;
    const zoom = Math.max(0.4, Math.min(4, Number(state.graphZoom) || 1));
    state.graphZoom = zoom;
    viewport.setAttribute(
      'transform',
      'translate(' + Number(state.graphPanX).toFixed(2) + ' '
        + Number(state.graphPanY).toFixed(2) + ') scale(' + zoom.toFixed(3) + ')',
    );
  };
  const zoomAt = (factor, clientX = null, clientY = null) => {
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = clientX === null ? 500 : ((clientX - rect.left) / rect.width) * 1000;
    const py = clientY === null ? 340 : ((clientY - rect.top) / rect.height) * 680;
    const oldZoom = Number(state.graphZoom) || 1;
    const newZoom = Math.max(0.4, Math.min(4, oldZoom * factor));
    state.graphPanX = px - (px - Number(state.graphPanX || 0)) * (newZoom / oldZoom);
    state.graphPanY = py - (py - Number(state.graphPanY || 0)) * (newZoom / oldZoom);
    state.graphZoom = newZoom;
    applyViewport();
  };
  const fitView = () => {
    const points = [...positions.values()];
    if (points.length === 0) {
      state.graphZoom = 1;
      state.graphPanX = 0;
      state.graphPanY = 0;
      applyViewport();
      return;
    }
    const minX = Math.min(...points.map((point) => point.x));
    const maxX = Math.max(...points.map((point) => point.x));
    const minY = Math.min(...points.map((point) => point.y));
    const maxY = Math.max(...points.map((point) => point.y));
    const pad = 96;
    const zoom = Math.max(0.5, Math.min(2.4,
      Math.min((1000 - pad * 2) / Math.max(1, maxX - minX),
        (680 - pad * 2) / Math.max(1, maxY - minY))));
    state.graphZoom = zoom;
    state.graphPanX = 500 - ((minX + maxX) / 2) * zoom;
    state.graphPanY = 340 - ((minY + maxY) / 2) * zoom;
    applyViewport();
  };
  document.querySelector('#graph-zoom-in')?.addEventListener('click', () => zoomAt(1.25));
  document.querySelector('#graph-zoom-out')?.addEventListener('click', () => zoomAt(0.8));
  document.querySelector('#graph-fit-view')?.addEventListener('click', fitView);
  document.querySelector('#graph-reset-view')?.addEventListener('click', () => {
    state.graphZoom = 1;
    state.graphPanX = 0;
    state.graphPanY = 0;
    state.graphPositionOverrides = {};
    renderGraph();
  });
  document.querySelector('#graph-fullscreen')?.addEventListener('click', async () => {
    if (!activeCanvas) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await activeCanvas.requestFullscreen();
    } catch {
      // Fullscreen can be blocked by the host; the graph remains usable.
    }
  });

  if (svg) {
    svg.addEventListener('wheel', (event) => {
      event.preventDefault();
      zoomAt(event.deltaY < 0 ? 1.12 : 0.89, event.clientX, event.clientY);
    }, { passive: false });

    let pan = null;
    svg.addEventListener('pointerdown', (event) => {
      if (event.target.closest?.('[data-graph-node], [data-graph-edge], [data-edge-note]')) return;
      pan = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        panX: Number(state.graphPanX || 0),
        panY: Number(state.graphPanY || 0),
      };
      svg.setPointerCapture?.(event.pointerId);
      svg.classList.add('is-panning');
    });
    svg.addEventListener('pointermove', (event) => {
      if (!pan || pan.pointerId !== event.pointerId) return;
      const rect = svg.getBoundingClientRect();
      state.graphPanX = pan.panX + ((event.clientX - pan.clientX) / rect.width) * 1000;
      state.graphPanY = pan.panY + ((event.clientY - pan.clientY) / rect.height) * 680;
      applyViewport();
    });
    const endPan = (event) => {
      if (!pan || pan.pointerId !== event.pointerId) return;
      pan = null;
      svg.classList.remove('is-panning');
    };
    svg.addEventListener('pointerup', endPan);
    svg.addEventListener('pointercancel', endPan);
  }

  const selectGraphNode = (nodeId) => {
    if (!state.graph?.nodes.some((node) => node.id === nodeId)) return;
    state.selectedGraphNodeId = nodeId;
    state.selectedGraphEdgeId = null;
    state.graphSelectionExplicit = true;
    state.graphInspectorOpen = true;
    renderGraph();
    focusSelectedGraphNode(nodeId);
  };
  el.view.querySelectorAll('[data-graph-node]').forEach((target) => {
    target.addEventListener('click', (event) => {
      event.stopPropagation();
      selectGraphNode(target.dataset.graphNode);
    });
    target.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      selectGraphNode(target.dataset.graphNode);
    });
    target.addEventListener('pointerdown', (event) => {
      if (!svg || event.button !== 0) return;
      event.stopPropagation();
      const nodeId = target.dataset.graphNode;
      const start = positions.get(nodeId);
      if (!start) return;
      const rect = svg.getBoundingClientRect();
      const origin = {
        clientX: event.clientX,
        clientY: event.clientY,
        x: start.x,
        y: start.y,
        zoom: Number(state.graphZoom) || 1,
      };
      let moved = false;
      target.setPointerCapture?.(event.pointerId);
      const move = (moveEvent) => {
        moved = true;
        const dx = ((moveEvent.clientX - origin.clientX) / rect.width) * 1000 / origin.zoom;
        const dy = ((moveEvent.clientY - origin.clientY) / rect.height) * 680 / origin.zoom;
        const point = { x: origin.x + dx, y: origin.y + dy };
        state.graphPositionOverrides[nodeId] = point;
        positions.set(nodeId, point);
        const groupNode = el.view.querySelector(
          '[data-graph-node="' + CSS.escape(nodeId) + '"]',
        );
        groupNode?.setAttribute('transform', 'translate(' + point.x.toFixed(2) + ' ' + point.y.toFixed(2) + ')');
        for (const path of el.view.querySelectorAll('[data-graph-edge]')) {
          const edge = edges.find((item) => item.id === path.dataset.graphEdge);
          if (!edge || (edge.from !== nodeId && edge.to !== nodeId)) continue;
          const from = positions.get(edge.from);
          const to = positions.get(edge.to);
          if (!from || !to) continue;
          const mx = (from.x + to.x) / 2 + (to.y - from.y) * 0.06;
          const my = (from.y + to.y) / 2 + (from.x - to.x) * 0.06;
          path.setAttribute('d', 'M ' + from.x.toFixed(2) + ' ' + from.y.toFixed(2)
            + ' Q ' + mx.toFixed(2) + ' ' + my.toFixed(2)
            + ' ' + to.x.toFixed(2) + ' ' + to.y.toFixed(2));
        }
      };
      const up = () => {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerup', up);
        target.removeEventListener('pointercancel', up);
        if (moved) renderGraph();
      };
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerup', up);
      target.addEventListener('pointercancel', up);
    });
  });

  el.view.querySelectorAll('[data-graph-edge]').forEach((target) => {
    const select = (event) => {
      event.stopPropagation();
      state.selectedGraphEdgeId = target.dataset.graphEdge;
      state.graphInspectorOpen = true;
      renderGraph();
    };
    target.addEventListener('click', select);
    target.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      select(event);
    });
  });

  document.querySelector('#graph-close-details')?.addEventListener('click', () => {
    state.graphInspectorOpen = false;
    renderGraph();
    if (state.selectedGraphNodeId) focusSelectedGraphNode(state.selectedGraphNodeId);
  });

  document.querySelector('#graph-open-memory')?.addEventListener('click', async () => {
    if (!selected) return;
    state.view = 'memories';
    state.graphRequestSeq += 1;
    state.graphInspectorOpen = false;
    if (selected.branch && selected.branch !== state.branch) {
      state.branch = selected.branch;
      await loadScope({ preferredClaimId: selected.id });
      return;
    }
    resetActionState();
    resetMemoryFilters();
    renderView();
    await selectClaim(selected.id);
  });
}

async function loadGraph({
  render = true,
  preferredNodeId = state.selectedGraphNodeId,
} = {}) {
  if (!state.projectId || !state.branch) return;
  const requestSeq = ++state.graphRequestSeq;
  const loadStarted = perfNow();
  state.graphLoading = true;
  state.graphError = '';
  if (render) renderGraph();
  try {
    const graph = await fetchJson(api('/api/graph', {
      projectId: state.projectId,
      branch: state.branch,
      includeSimilarity: '1',
      semanticThreshold: String(state.graphSimilarityThreshold),
      maxSemanticNeighbors: '3',
      scope: state.graphScope,
    }));
    if (requestSeq !== state.graphRequestSeq) return;
    state.graph = graph;
    state.graphApiMs = Math.round(perfNow() - loadStarted);
    if (state.graphGroup !== 'all' && !(graph.groups ?? []).some((item) => item.id === state.graphGroup)) {
      state.graphGroup = 'all';
    }
    if (
      state.graphBranchFilter !== 'all'
      && graph.scope === 'project'
      && !(graph.branches ?? []).includes(state.graphBranchFilter)
    ) {
      state.graphBranchFilter = 'all';
    }
    const degree = new Map((graph.nodes ?? []).map((node) => [node.id, 0]));
    for (const edge of graph.edges ?? []) {
      if (degree.has(edge.from)) degree.set(edge.from, degree.get(edge.from) + 1);
      if (degree.has(edge.to)) degree.set(edge.to, degree.get(edge.to) + 1);
    }
    const highestDegree = [...(graph.nodes ?? [])].sort((left, right) => (
      (degree.get(right.id) ?? 0) - (degree.get(left.id) ?? 0)
      || (left.state === 'active' ? -1 : 1) - (right.state === 'active' ? -1 : 1)
      || left.id.localeCompare(right.id, 'en')
    ))[0]?.id ?? null;
    state.selectedGraphNodeId = (
      preferredNodeId
      && graph.nodes.some((node) => node.id === preferredNodeId)
    )
      ? preferredNodeId
      : highestDegree;
    if (state.selectedGraphNodeId !== preferredNodeId) state.graphSelectionExplicit = false;
  } catch (error) {
    if (requestSeq !== state.graphRequestSeq) return;
    state.graph = null;
    state.selectedGraphNodeId = null;
    state.graphError = error.message;
  } finally {
    if (requestSeq === state.graphRequestSeq) state.graphLoading = false;
  }
  if (render && state.view === 'graph' && requestSeq === state.graphRequestSeq) renderGraph();
}

function summaryStat(label, value) {
  return `
    <div class="summary-stat">
      <div class="summary-stat-label">${escapeHtml(label)}</div>
      <div class="summary-stat-value">${escapeHtml(value)}</div>
    </div>
  `;
}

function reviewableCandidates() {
  return (state.scope?.candidates ?? []).filter((candidate) => candidate.reviewable);
}

function reviewableEvidenceProposals() {
  return state.scope?.evidenceBoundReview?.items ?? [];
}

function evidenceReviewRow(proposal) {
  return `
    <button
      class="review-row evidence-review-row ${proposal.id === state.selectedEvidenceProposalId ? 'is-active' : ''}"
      data-evidence-proposal="${escapeHtml(proposal.id)}"
      type="button"
    >
      <span class="memory-row-top">
        <span class="ref">${escapeHtml(proposal.ref)}</span>
        <span class="authority">Evidence-bound · ${escapeHtml(proposal.kind)}</span>
      </span>
      <span class="memory-value">${escapeHtml(proposal.value)}</span>
      <span class="review-meta">
        <span class="status-warn">needs confirmation</span>
        ${proposal.reviewIntent ? '<span class="review-intent-state">Intent recorded · not approved</span>' : ''}
        <span>${number(proposal.sourceCount)} source(s)</span>
        <span>${escapeHtml(proposal.relation?.type || 'unclassified relation')}</span>
      </span>
    </button>
  `;
}

function renderEvidenceReviewInspector(proposal) {
  if (!proposal) return '<div class="inspector-empty">No review item selected.</div>';
  const matched = (state.scope?.memories ?? []).find(
    (item) => item.ref === proposal.relation?.targetRef,
  );
  const relation = proposal.relation ?? {};
  const preflight = state.evidencePreflightRef === proposal.ref
    ? state.evidencePreflight : null;
  const probeLink = state.overview?.webauthnProbe?.enabled
    ? `<a class="text-action" target="_blank" rel="noopener noreferrer"
          href="${escapeHtml('http://localhost:' + window.location.port
            + '/webauthn-probe.html?'
            + new URLSearchParams({
              projectId: state.projectId,
              branch: state.branch,
              proposalRef: proposal.ref,
            }).toString())}">
          Windows Hello mit diesem E~ testen (nur Prüflauf)
        </a>`
    : '';
  const preflightDetail = preflight
    ? definition([
        ['Status', preflight.status, 'status-warn'],
        ['Checkout', preflight.gitContext?.status || 'unavailable'],
        ['Revision', preflight.gitContext?.revisionSha || 'unavailable'],
        ['Active Claims', preflight.activeClaimsInScope ?? 'unchecked'],
        ['Exact duplicates', preflight.exactDuplicateCount ?? 'unchecked'],
        ['Blockers', (preflight.blockers ?? []).join(', ') || 'none reported'],
      ]) : '';
  return `
    <div class="inspector-scroll">
      <div class="inspector-head">
        <div class="inspector-ref">${escapeHtml(proposal.ref)} · Evidence-bound proposal</div>
        <h2>${escapeHtml(proposal.value)}</h2>
      </div>
      <section class="inspect-section">
        <h3>Proposed memory, not yet approved</h3>
        ${definition([
          ['Kind', proposal.kind],
          ['Status', proposal.status, 'status-warn'],
          ['Source authority', (proposal.authorities ?? []).join(', ') || 'unknown'],
          ['Source count', String(proposal.sourceCount)],
          ['Created', dateTime(proposal.createdAt)],
          ['Importance', proposal.importance?.decision || 'unknown'],
          ['Support', proposal.support?.decision || 'unknown'],
          ['Relation', relation.type || 'unknown'],
          ['Relation confidence', relation.confidence || 'unknown'],
          ['Related memory', relation.targetRef || 'none'],
        ])}
      </section>
      ${matched ? `
        <section class="inspect-section">
          <h3>Related existing memory</h3>
          <p class="inspect-value">${escapeHtml(matched.value)}</p>
          <p class="review-evidence-notice">A judge-suggested relation is not proof of equivalence or an authorized update.</p>
        </section>
      ` : ''}
      <section class="inspect-section">
        <h3>Why this needs review</h3>
        <p class="inspect-value">${escapeHtml(proposal.support?.reason || proposal.importance?.reason || relation.reason || 'The evidence-bound pipeline did not authorize automatic promotion.')}</p>
      </section>
      ${proposal.reviewIntent ? `
        <section class="inspect-section">
          <h3>Recorded review intent</h3>
          ${definition([
            ['Requested action', proposal.reviewIntent.decision],
            ['Recorded', dateTime(proposal.reviewIntent.recordedAt)],
            ['Status', 'Awaiting independent host authorization', 'status-warn'],
          ])}
          <p class="review-evidence-notice">
            This is an unauthorised, non-final review intent. It is not proof of human
            approval. The proposal still needs confirmation and no Claim was changed.
          </p>
        </section>
      ` : ''}
      <section class="inspect-section">
        <h3>Current checkout preflight</h3>
        <p class="review-evidence-notice">
          Inspects this proposal against the exact server-approved Git checkout
          and existing scoped Claims. This is NOT a human approval.
        </p>
        <button id="inspect-evidence-preflight" class="text-action" type="button"
          ${state.evidencePreflightBusy ? 'disabled' : ''}>
          ${state.evidencePreflightBusy ? 'Checking current evidence...' : 'Check evidence and conflicts'}
        </button>
        ${state.evidencePreflightError
          ? `<p class="action-message error">${escapeHtml(state.evidencePreflightError)}</p>` : ''}
        ${preflightDetail}
        ${preflight ? '<p class="review-evidence-notice">Snapshot is diagnostic only. No protected approval or Claim was created.</p>' : ''}
        ${probeLink}
        ${probeLink ? '<p class="review-evidence-notice">This is a real browser WebAuthn challenge, but only an ephemeral read-only hardware probe, never a protected E~ approval.</p>' : ''}
      </section>
      <section class="inspect-section">
        <h3>Approval boundary</h3>
        <p class="review-evidence-notice">
          Read-only for now. Candidate Confirm/Reject actions do not apply to evidence-bound proposals.
          No Claim or lifecycle change can be made from this inspector until an explicit,
          evidence-linked confirmation protocol is implemented.
        </p>
      </section>
    </div>
  `;
}

function reviewTargets(candidate) {
  const memories = (state.scope?.memories ?? []).filter(
    (memory) => memory.state === 'active',
  );
  if (candidate?.authority === 'user_direct') {
    return memories.filter((memory) => memory.authority === 'user_direct');
  }
  return memories.filter(
    (memory) => ['user_direct', 'agent_inference'].includes(memory.authority),
  );
}

function reviewCandidateRow(candidate) {
  const importance = candidate.importance ?? {};
  return `
    <button
      class="review-row ${candidate.id === state.selectedCandidateId ? 'is-active' : ''}"
      data-candidate="${escapeHtml(candidate.id)}"
      type="button"
    >
      <span class="memory-row-top">
        <span class="ref">${escapeHtml(candidate.ref)}</span>
        <span class="authority">${escapeHtml(candidate.authority.replaceAll('_', ' '))}</span>
      </span>
      <span class="memory-value">${escapeHtml(candidate.value)}</span>
      <span class="review-meta">
        <span class="${statusClass(candidate.status)}">${escapeHtml(candidate.status)}</span>
        <span>judge ${escapeHtml(importance.decision || 'unknown')}</span>
        <span>durability ${escapeHtml(importance.durability || 'unknown')}</span>
        <span>utility ${escapeHtml(importance.future_utility || 'unknown')}</span>
      </span>
    </button>
  `;
}

function renderReviewInspector(candidate) {
  if (!candidate) {
    return `
      <div class="inspector-empty">
        No reviewable candidate selected.
      </div>
    `;
  }

  const importance = candidate.importance ?? {};
  const targets = reviewTargets(candidate);
  if (
    state.reviewRelation !== 'unrelated'
    && !targets.some((memory) => memory.ref === state.reviewTargetRef)
  ) {
    state.reviewTargetRef = targets[0]?.ref ?? null;
  }

  const targetControl = state.reviewRelation === 'unrelated'
    ? ''
    : `
      <label class="action-label" for="review-target">Target memory</label>
      <select id="review-target" class="action-select">
        ${targets.length
          ? targets.map((memory) => `
              <option
                value="${escapeHtml(memory.ref)}"
                ${memory.ref === state.reviewTargetRef ? 'selected' : ''}
              >
                ${escapeHtml(memory.ref)} · ${escapeHtml(memory.authority)} · ${escapeHtml(memory.value)}
              </option>
            `).join('')
          : '<option value="">No eligible target</option>'}
      </select>
    `;

  const message = state.actionError
    ? `<div class="action-message error">${escapeHtml(state.actionError)}</div>`
    : state.actionMessage
      ? `<div class="action-message">${escapeHtml(state.actionMessage)}</div>`
      : '<div class="action-message"></div>';

  const rejectPanel = state.reviewRejectArmed
    ? `
      <div class="action-panel">
        <div class="action-message">
          Rejecting closes ${escapeHtml(candidate.ref)} as ignored.
          No durable Claim will be created.
        </div>
        <div class="action-row">
          <button id="confirm-reject-candidate" class="text-action danger" type="button">
            Confirm reject
          </button>
          <button id="cancel-reject-candidate" class="text-action" type="button">
            Cancel
          </button>
        </div>
      </div>
    `
    : '';

  return `
    <div class="inspector-scroll">
      <div class="inspector-head">
        <div class="inspector-ref">${escapeHtml(candidate.ref)}</div>
        <h2>${escapeHtml(candidate.value)}</h2>
      </div>

      <section class="inspect-section">
        <h3>Candidate</h3>
        ${definition([
          ['Authority', candidate.authority],
          ['Status', candidate.status, statusClass(candidate.status)],
          ['Created', dateTime(candidate.createdAt)],
          ['Evaluated', dateTime(candidate.evaluatedAt)],
          ['Importance', importance.decision || 'unknown'],
          ['Durability', importance.durability || 'unknown'],
          ['Utility', importance.future_utility || 'unknown'],
          ['Confidence', importance.confidence || 'unknown'],
        ])}
      </section>

      <section class="inspect-section">
        <h3>Decision</h3>
        <div class="action-panel">
          <label class="action-label" for="review-relation">Relation</label>
          <select id="review-relation" class="action-select">
            ${['unrelated', 'same', 'update', 'contradict'].map((relation) => `
              <option value="${relation}" ${relation === state.reviewRelation ? 'selected' : ''}>
                ${relation}
              </option>
            `).join('')}
          </select>
          ${targetControl}
          <div class="action-row">
            <button id="confirm-candidate" class="text-action" type="button">
              Confirm candidate
            </button>
            <button id="reject-candidate" class="text-action danger" type="button">
              Reject
            </button>
          </div>
          ${message}
          ${rejectPanel}
        </div>
      </section>

      <section class="inspect-section">
        <h3>Judge reason</h3>
        <p class="inspect-value">${escapeHtml(importance.reason || 'No judge reason recorded.')}</p>
      </section>
    </div>
  `;
}

function renderReview() {
  const candidates = reviewableCandidates();
  const evidence = reviewableEvidenceProposals();
  if (!candidates.some((item) => item.id === state.selectedCandidateId)) {
    state.selectedCandidateId = null;
  }
  if (!evidence.some((item) => item.id === state.selectedEvidenceProposalId)) {
    state.selectedEvidenceProposalId = null;
  }
  if (state.selectedCandidateId === null && state.selectedEvidenceProposalId === null) {
    state.selectedCandidateId = candidates[0]?.id ?? null;
    state.selectedEvidenceProposalId = state.selectedCandidateId === null
      ? evidence[0]?.id ?? null : null;
    state.reviewRelation = 'unrelated';
    state.reviewTargetRef = null;
    state.reviewRejectArmed = false;
  }
  if (state.selectedCandidateId !== null) state.selectedEvidenceProposalId = null;

  const selected = candidates.find(
    (candidate) => candidate.id === state.selectedCandidateId,
  ) ?? null;
  const selectedEvidence = evidence.find(
    (item) => item.id === state.selectedEvidenceProposalId,
  ) ?? null;
  const evidenceStatus = state.scope?.evidenceBoundReview?.status ?? 'not_configured';

  el.view.innerHTML = `
    <div class="review-layout">
      <section class="review-list">
        <div class="data-section-head">
          <h2>Candidate review</h2>
          <span>${number(candidates.length)} actionable</span>
        </div>
        ${candidates.length
          ? candidates.map(reviewCandidateRow).join('')
          : '<div class="empty">No candidates need explicit review.</div>'}
        <div class="data-section-head review-evidence-head">
          <h2>Evidence-bound review</h2>
          <span>${number(evidence.length)} awaiting review · read-only</span>
        </div>
        ${evidenceStatus === 'not_configured'
          ? '<div class="empty">Evidence-bound proposal ledger not available in this database.</div>'
          : evidence.length
            ? evidence.map(evidenceReviewRow).join('')
            : '<div class="empty">No evidence-bound proposals awaiting review.</div>'}
        ${state.scope?.evidenceBoundReview?.truncated
          ? '<p class="review-evidence-notice">Showing the 100 newest proposals. Additional proposals are not shown.</p>'
          : ''}
      </section>
      <aside class="review-inspector">
        ${selectedEvidence
          ? renderEvidenceReviewInspector(selectedEvidence)
          : renderReviewInspector(selected)}
      </aside>
    </div>
  `;

  el.view.querySelector('#inspect-evidence-preflight')?.addEventListener('click', async () => {
    if (!selectedEvidence || state.evidencePreflightBusy) return;
    const projectId = state.projectId;
    const branch = state.branch;
    const proposalId = selectedEvidence.id;
    const proposalRef = selectedEvidence.ref;
    state.evidencePreflightBusy = true;
    state.evidencePreflightRef = proposalRef;
    state.evidencePreflight = null;
    state.evidencePreflightError = '';
    renderReview();
    try {
      const result = await fetchJson(api('/api/review-preflight', {
        projectId, branch, proposalRef,
      }));
      if (state.projectId === projectId && state.branch === branch
        && state.selectedEvidenceProposalId === proposalId) {
        state.evidencePreflight = result;
      }
    } catch (error) {
      if (state.projectId === projectId && state.branch === branch
        && state.selectedEvidenceProposalId === proposalId) {
        state.evidencePreflightError = error.message || 'Review preflight unavailable.';
      }
    } finally {
      if (state.projectId === projectId && state.branch === branch) {
        state.evidencePreflightBusy = false;
        renderReview();
      }
    }
  });

  el.view.querySelectorAll('[data-evidence-proposal]').forEach((button) => {
    button.addEventListener('click', () => {
      state.selectedCandidateId = null;
      state.selectedEvidenceProposalId = button.dataset.evidenceProposal;
      state.reviewRejectArmed = false;
      state.actionError = '';
      state.actionMessage = '';
      updateUrl();
      renderReview();
    });
  });
  el.view.querySelectorAll('[data-candidate]').forEach((button) => {
    button.addEventListener('click', () => {
      state.selectedCandidateId = button.dataset.candidate;
      state.selectedEvidenceProposalId = null;
      state.reviewRelation = 'unrelated';
      state.reviewTargetRef = null;
      state.reviewRejectArmed = false;
      state.actionMessage = '';
      state.actionError = '';
      updateUrl();
      renderReview();
    });
  });

  document.querySelector('#review-relation')?.addEventListener('change', (event) => {
    state.reviewRelation = event.target.value;
    state.reviewTargetRef = null;
    state.reviewRejectArmed = false;
    state.actionError = '';
    renderReview();
  });
  document.querySelector('#review-target')?.addEventListener('change', (event) => {
    state.reviewTargetRef = event.target.value || null;
  });
  document.querySelector('#confirm-candidate')?.addEventListener('click', async () => {
    if (!selected) return;
    if (
      state.reviewRelation !== 'unrelated'
      && !state.reviewTargetRef
    ) {
      state.actionError = 'Select an eligible target memory.';
      renderReview();
      return;
    }
    await performConsoleAction('/api/actions/candidate-confirm', {
      projectId: state.projectId,
      branch: state.branch,
      candidateRef: selected.ref,
      relation: state.reviewRelation,
      targetRef: state.reviewTargetRef,
    });
  });
  document.querySelector('#reject-candidate')?.addEventListener('click', () => {
    state.reviewRejectArmed = true;
    state.actionError = '';
    renderReview();
  });
  document.querySelector('#cancel-reject-candidate')?.addEventListener('click', () => {
    state.reviewRejectArmed = false;
    renderReview();
  });
  document.querySelector('#confirm-reject-candidate')?.addEventListener('click', async () => {
    if (!selected) return;
    await performConsoleAction('/api/actions/candidate-reject', {
      projectId: state.projectId,
      branch: state.branch,
      candidateRef: selected.ref,
    });
  });
}

function renderPipeline() {
  const pipeline = state.scope?.pipeline ?? { runs: [], failures: [] };
  const candidates = state.scope?.candidates ?? [];
  const failedRuns = pipeline.runs.filter(
    (run) => ['failed', 'partial'].includes(run.status),
  ).length;
  const promoted = pipeline.runs.reduce(
    (sum, run) => sum + Number(run.promoted_count ?? 0),
    0,
  );
  const pending = candidates.filter((item) => item.status === 'pending').length;

  el.view.innerHTML = `
    <div class="wide-view">
      <div class="summary-strip">
        ${summaryStat('Recent runs', number(pipeline.runs.length))}
        ${summaryStat('Failed / partial', number(failedRuns))}
        ${summaryStat('Promoted', number(promoted))}
        ${summaryStat('Pending', number(pending))}
        ${summaryStat('Failures', number(pipeline.failures.length))}
      </div>

      <section class="data-section">
        <div class="data-section-head">
          <h2>Pipeline runs</h2>
          <span>latest 50</span>
        </div>
        <div class="data-row data-head pipeline-row">
          <span>Run</span><span>Trigger</span><span>Status</span><span>Duration</span><span>Promoted</span>
        </div>
        ${pipeline.runs.length
          ? pipeline.runs.map((run) => `
              <div class="data-row pipeline-row">
                <span class="ref">${escapeHtml(run.ref)}</span>
                <span class="mono">${escapeHtml(run.trigger)}</span>
                <span class="${statusClass(run.status)}">${escapeHtml(run.status)}</span>
                <span class="mono">${escapeHtml(duration(run.duration_ms))}</span>
                <span class="mono">${number(run.promoted_count)}</span>
              </div>
            `).join('')
          : '<div class="empty">No pipeline runs recorded for this scope.</div>'}
      </section>

      <section class="data-section">
        <div class="data-section-head">
          <h2>Failures</h2>
          <span>dead-letter visibility · no retry</span>
        </div>
        ${pipeline.failures.length
          ? pipeline.failures.map((failure) => `
              <div class="data-row failure-row">
                <span class="ref">${escapeHtml(failure.runRef)}</span>
                <span class="mono">${escapeHtml(failure.candidate_ref || '—')}</span>
                <span>${escapeHtml(failure.stage)}</span>
                <span class="status-danger">${escapeHtml(failure.error_class)}: ${escapeHtml(failure.error)}</span>
              </div>
            `).join('')
          : '<div class="empty">No recorded pipeline failures.</div>'}
      </section>
    </div>
  `;
}

function metric(label, value, className = '') {
  return `
    <div class="metric-line">
      <span class="metric-label">${escapeHtml(label)}</span>
      <span class="metric-value ${escapeHtml(className)}">${escapeHtml(value)}</span>
    </div>
  `;
}

function renderHealth() {
  const scopeHealth = state.scope?.health ?? {};
  const runtime = state.scope?.runtime ?? {};
  const database = runtime.database ?? {};
  const embedding = runtime.embedding ?? {};
  const codex = runtime.codex ?? {};

  el.view.innerHTML = `
    <div class="wide-view">
      <div class="summary-strip">
        ${summaryStat('Database', database.status || (scopeHealth.db_healthy ? 'healthy' : 'degraded'))}
        ${summaryStat('E5 worker', embedding.ready ? 'ready' : embedding.status || 'unknown')}
        ${summaryStat('Hooks', codex.status || 'unknown')}
        ${summaryStat('Semantic', percent(scopeHealth.semantic_coverage_percent))}
        ${summaryStat('Pending', number(scopeHealth.pending))}
      </div>

      <section class="data-section">
        <div class="data-section-head"><h2>Scope</h2><span>read-only snapshot</span></div>
        <div class="health-grid">
          ${metric('DB quick check', database.quickCheck || '—', statusClass(database.status))}
          ${metric('Journal mode', database.journalMode || '—')}
          ${metric('Semantic coverage', percent(scopeHealth.semantic_coverage_percent))}
          ${metric('Claims indexed', `${number(scopeHealth.embedded_claims)} / ${number(scopeHealth.claims)}`)}
          ${metric('Pending candidates', number(scopeHealth.pending))}
          ${metric('Review backlog', number(scopeHealth.needs_confirmation) + Number(scopeHealth.kept_for_review ?? 0))}
          ${metric('Failed candidates', number(scopeHealth.failed_candidates))}
          ${metric('Stale agent memories', number(scopeHealth.stale_agent_memories))}
          ${metric('Recent pipeline runs', number(scopeHealth.recent_runs))}
          ${metric('Failed / partial runs', number(scopeHealth.failed_runs))}
        </div>
      </section>

      <section class="data-section">
        <div class="data-section-head"><h2>Runtime</h2><span>host-level checks</span></div>
        <div class="health-grid">
          ${metric('Embedding status', embedding.status || 'unknown', statusClass(embedding.status))}
          ${metric('Embedding ready', embedding.ready ? 'yes' : 'no', embedding.ready ? 'status-ok' : 'status-warn')}
          ${metric('Query canary', embedding.queryCanary ? 'pass' : 'unknown', embedding.queryCanary ? 'status-ok' : '')}
          ${metric('Embedding model', embedding.modelId || '—')}
          ${metric('Codex integration', codex.status || 'unknown', statusClass(codex.status))}
          ${metric('UserPromptSubmit', codex.hook?.userPromptSubmit ? 'configured' : 'missing', codex.hook?.userPromptSubmit ? 'status-ok' : 'status-warn')}
          ${metric('Stop capture', codex.hook?.stopAgentDecisionCapture ? 'configured' : 'missing', codex.hook?.stopAgentDecisionCapture ? 'status-ok' : 'status-warn')}
          ${metric('SubagentStop', codex.hook?.subagentStopAgentDecisionCapture ? 'configured' : 'missing', codex.hook?.subagentStopAgentDecisionCapture ? 'status-ok' : 'status-warn')}
        </div>
      </section>
    </div>
  `;
}

function qualityLines(authority, bucket) {
  return `
    <div class="quality-block">
      <h3>${escapeHtml(authority.replaceAll('_', ' '))}</h3>
      ${metric('Candidates', number(bucket?.candidates))}
      ${metric('Importance · promote', number(bucket?.importance?.promote))}
      ${metric('Importance · ignore', number(bucket?.importance?.ignore))}
      ${metric('Importance · keep', number(bucket?.importance?.keep_candidate))}
      ${metric('Importance · confirm', number(bucket?.importance?.needs_confirmation))}
      ${metric('Relation · same', number(bucket?.relations?.same))}
      ${metric('Relation · update', number(bucket?.relations?.update))}
      ${metric('Relation · contradict', number(bucket?.relations?.contradict))}
      ${metric('Relation · unrelated', number(bucket?.relations?.unrelated))}
    </div>
  `;
}

function renderQuality() {
  const quality = state.scope?.quality ?? {};
  const recall = quality.recall ?? {};
  const authorities = quality.by_authority ?? {};
  const graphStats = state.graph?.stats ?? null;
  const graphCommunities = state.graph
    ? graphCommunityData(state.graph.nodes, state.graph.edges)
    : null;
  const isolatedClaims = state.graph
    ? state.graph.nodes.filter((node) => (
      (node.nodeType ?? 'claim') === 'claim'
      && !state.graph.edges.some((edge) => edge.from === node.id || edge.to === node.id)
    )).length
    : null;
  const scopeHealth = state.scope?.health ?? {};

  el.view.innerHTML = `
    <div class="wide-view">
      <div class="summary-strip">
        ${summaryStat('Recall runs', number(recall.runs))}
        ${summaryStat('Retrieved', number(recall.retrieved))}
        ${summaryStat('Retained', number(recall.retained))}
        ${summaryStat('Selected', number(recall.selected))}
        ${summaryStat('Advisory', number(recall.advisory))}
      </div>

      <section class="data-section">
        <div class="data-section-head"><h2>Judge distribution</h2><span>by authority</span></div>
        <div class="quality-grid">
          ${qualityLines('user_direct', authorities.user_direct)}
          ${qualityLines('agent_inference', authorities.agent_inference)}
        </div>
      </section>

      <section class="data-section">
        <div class="data-section-head"><h2>Graph projection</h2><span>derived, read-only</span></div>
        ${graphStats ? `
          <div class="health-grid">
            ${metric('Graph nodes', number(graphStats.nodeCount))}
            ${metric('Claims', number(graphStats.totalClaims))}
            ${metric('Entity nodes', number(graphStats.entityNodes))}
            ${metric('Entity links', number(graphStats.entityEdges))}
            ${metric('Claims with entities', number(graphStats.claimsWithEntities))}
            ${metric('Entity nodes omitted', number(graphStats.entityNodesOmitted))}
            ${metric('Entity links omitted', number(graphStats.entityEdgesOmitted))}
            ${metric('Recorded links', number(graphStats.explicitEdges))}
            ${metric('Typed advisory links', number(graphStats.typedRelations))}
            ${metric('Typed suppressed · freshness', number(graphStats.typedSuppressedFreshness))}
            ${metric('Typed suppressed · other', number(graphStats.typedSuppressedOther))}
            ${metric('Advisory links omitted', number(graphStats.typedRelationsOmittedByBound))}
            ${metric('Semantic links', number(graphStats.inferredEdges))}
            ${metric('Isolated claims', number(isolatedClaims))}
            ${metric('Communities', number(graphCommunities?.list.length))}
            ${metric('Topic nodes', '0 · entity/community projection only')}
            ${metric('Similarity threshold', Number(graphStats.semanticThreshold ?? state.graphSimilarityThreshold).toFixed(2))}
          </div>
        ` : '<p class="inline-empty">Open the Graph view to load current graph metrics.</p>'}
      </section>

      <section class="data-section">
        <div class="data-section-head"><h2>Recall funnel</h2><span>operational telemetry</span></div>
        <div class="health-grid">
          ${metric('Retrieved', number(recall.retrieved))}
          ${metric('Budget retained', number(recall.retained))}
          ${metric('Answer selected', number(recall.selected))}
          ${metric('Advisory included', number(recall.advisory))}
          ${metric('Blocked', number(recall.blocked))}
          ${metric('Near-duplicates closed', number(quality.deterministic_near_duplicates))}
          ${metric('Stale advisory memories', number(quality.stale_agent_memories))}
        </div>
        <p class="inline-empty">Semantic coverage measures embeddings, not memory accuracy. Human-validated quality remains provisional until a reviewed benchmark is attached.</p>
      </section>

      <section class="data-section">
        <div class="data-section-head"><h2>Quality validation</h2><span>not a score</span></div>
        <div class="health-grid">
          ${metric('Benchmark', 'memory-quality-baseline-2026-11-23')}
          ${metric('Human validation', 'NOT HUMAN-VALIDATED')}
          ${metric('Evidence class', 'synthetic + provisional')}
          ${metric('Embedding coverage', percent(scopeHealth.semantic_coverage_percent))}
        </div>
      </section>
    </div>
  `;
}

function renderStale() {
  const stale = state.scope?.stale ?? [];

  el.view.innerHTML = `
    <div class="wide-view">
      <section class="data-section">
        <div class="data-section-head">
          <h2>Stale advisory agent memories</h2>
          <span>90 days · advisory only · never auto-deleted</span>
        </div>
        <div class="data-row data-head stale-row">
          <span>Memory</span><span>Reason</span><span>Value</span><span>Context use</span>
        </div>
        ${stale.length
          ? stale.map((item) => `
              <div class="data-row stale-row">
                <span class="ref">${escapeHtml(item.ref)}</span>
                <span class="status-warn">${escapeHtml(item.reason)}</span>
                <span>${escapeHtml(item.value)}</span>
                <span class="mono">${number(item.context_count)}</span>
              </div>
            `).join('')
          : '<div class="empty">No stale advisory agent memories in this scope.</div>'}
      </section>
    </div>
  `;
}

function renderView() {
  renderProjects();
  renderScopeHeader();
  renderTabs();

  if (!state.scope) {
    loading();
    return;
  }

  if (state.view === 'graph') return renderGraph();
  if (state.view === 'review') return renderReview();
  if (state.view === 'pipeline') return renderPipeline();
  if (state.view === 'health') return renderHealth();
  if (state.view === 'quality') return renderQuality();
  if (state.view === 'stale') return renderStale();
  renderMemories();
}

async function selectClaim(claimId, { explicit = true } = {}) {
  const request = ++state.claimRequestSeq;
  state.refreshSeq += 1;
  state.selectedClaimId = claimId;
  if (explicit) state.memoryInspectorOpen = true;
  state.claim = null;
  updateUrl();
  renderMemoryDetails();

  const current = () => request === state.claimRequestSeq
    && state.view === 'memories' && state.selectedClaimId === claimId;
  try {
    const detail = await fetchJson(api('/api/claim', {
      projectId: state.projectId,
      branch: state.branch,
      claimId,
    }));
    if (!current()) return;
    state.claim = detail;
  } catch (error) {
    if (!current()) return;
    state.claim = { error: error.message };
  }
  renderMemoryDetails();
}

/** Clear scope-specific state before loading another project or branch. */
async function loadScope({
  preferredClaimId = null,
} = {}) {
  const request = ++state.scopeRequestSeq;
  state.refreshSeq += 1;
  state.claimRequestSeq += 1;

  state.scope = null;
  state.claim = null;
  state.selectedClaimId = null;
  state.selectedCandidateId = null;
  state.selectedEvidenceProposalId = null;
  state.evidencePreflight = null;
  state.evidencePreflightRef = null;
  state.evidencePreflightBusy = false;
  state.evidencePreflightError = '';
  state.memoryInspectorOpen = false;
  resetActionState();
  resetMemoryFilters();
  resetGraphState();
  updateUrl();
  renderProjects();
  renderScopeHeader();
  renderTabs();

  if (!state.projectId) {
    el.projectTitle.textContent = 'No memory projects';
    el.projectKicker.textContent = 'Project';
    el.scopeMeta.textContent = '';
    el.branchSelect.replaceChildren();
    el.view.innerHTML = '<div class="empty">The memory database has no registered projects.</div>';
    return;
  }

  if (!state.branch) {
    el.view.innerHTML = '<div class="empty">This project has no memory branches yet.</div>';
    return;
  }

  loading();

  try {
    const scope = await fetchJson(api('/api/scope', {
      projectId: state.projectId,
      branch: state.branch,
    }));
    if (request !== state.scopeRequestSeq) return;
    state.scope = scope;

    if (state.view === 'graph') {
      await loadGraph();
      return;
    }
    if (state.view === 'quality') {
      await loadGraph({ render: false });
      if (request !== state.scopeRequestSeq || state.view !== 'quality') return;
    }

    if (state.view === 'memories' && state.scope.memories.length > 0) {
      const preferred = state.scope.memories.find(
        (item) => item.claimId === preferredClaimId,
      );
      renderMemories();
      if (preferred) {
        await selectClaim(preferred.claimId);
      } else if (!window.matchMedia('(max-width: 980px)').matches) {
        const active = scope.memories.find((item) => item.state === 'active');
        await selectClaim((active ?? scope.memories[0]).claimId, { explicit: false });
      }
      return;
    }

    renderView();
  } catch (error) {
    if (request !== state.scopeRequestSeq) return;
    el.view.innerHTML = `<div class="error">${escapeHtml(error.message)}</div>`;
  }
}

async function bootstrap() {
  loading();
  try {
    state.overview = await fetchJson('/api/overview');
    state.actionToken = state.overview.actions?.token ?? null;
    const params = new URL(window.location.href).searchParams;
    const requestedProject = params.get('project');
    const requestedBranch = params.get('branch');
    const requestedView = params.get('view');
    const requestedClaim = params.get('claim');
    const requestedCandidate = params.get('candidate');

    const projects = state.overview.projects ?? [];
    const project = projects.find(
      (item) => item.projectId === requestedProject,
    ) ?? projects[0] ?? null;

    if (!project) {
      el.projectTitle.textContent = 'No memory projects';
      el.view.innerHTML = '<div class="empty">The memory database has no registered projects.</div>';
      renderProjects();
      return;
    }

    state.projectId = project.projectId;
    state.branch = project.branches.some(
      (item) => item.branch === requestedBranch,
    )
      ? requestedBranch
      : project.defaultBranch;
    if (['memories', 'graph', 'review', 'pipeline', 'health', 'quality', 'stale'].includes(requestedView)) {
      state.view = requestedView;
    }

    await loadScope({
      preferredClaimId: requestedClaim,
    });
    if (
      requestedCandidate
      && state.view === 'review'
      && state.scope?.candidates.some(
        (item) => item.id === requestedCandidate && item.reviewable,
      )
    ) {
      state.selectedCandidateId = requestedCandidate;
      updateUrl();
      renderReview();
    }
  } catch (error) {
    el.projectTitle.textContent = 'Memory Console unavailable';
    el.view.innerHTML = `<div class="error">${escapeHtml(error.message)}</div>`;
  }
}

el.branchSelect.addEventListener('change', () => {
  if (el.branchSelect.value === state.branch) return;
  state.branch = el.branchSelect.value;
  loadScope();
});

el.refreshButton?.addEventListener('click', async () => {
  if (state.busy || !state.overview) return;
  el.refreshButton.disabled = true;
  const prior = el.refreshButton.textContent;
  el.refreshButton.textContent = 'Refreshing…';
  try {
    if (state.scope) await reloadCurrentData();
    else if (state.projectId && state.branch) await loadScope();
    else await bootstrap();
  } catch (error) {
    state.actionError = error.message;
    renderView();
  } finally {
    el.refreshButton.disabled = false;
    el.refreshButton.textContent = prior;
  }
});

el.projectSearch?.addEventListener('input', () => {
  state.projectSearch = el.projectSearch.value;
  renderProjects();
});

el.projectShowEmpty?.addEventListener('change', () => {
  state.showEmptyProjects = el.projectShowEmpty.checked;
  renderProjects();
});

el.tabs.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-view]');
  if (!button || button.dataset.view === state.view) return;
  state.refreshSeq += 1;
  state.graphRequestSeq += 1;
  state.graphLoading = false;
  state.claimRequestSeq += 1;
  state.view = button.dataset.view;
  state.memoryInspectorOpen = false;
  state.graphInspectorOpen = false;
  state.selectedClaimId = null;
  state.selectedCandidateId = null;
  state.claim = null;
  resetActionState();
  updateUrl();
  renderTabs();
  if (!state.scope) return;
  if (state.view === 'graph') {
    await loadGraph();
    return;
  }
  if (state.view === 'quality') {
    await loadGraph({ render: false });
    if (state.view === 'quality' && state.scope) renderView();
    return;
  }
  renderView();
});

bootstrap();

function pauseAutoRefresh() {
  return document.visibilityState !== 'visible'
    || !state.scope
    || actionsAreOpen()
    || state.graphLoading
    || el.refreshButton.disabled
    || (state.selectedClaimId && !state.claim)
    || state.evidencePreflightBusy
    || document.activeElement?.matches('input, select, textarea, .graph-node, .inspector *, .graph-inspector *');
}

setInterval(async () => {
  if (pauseAutoRefresh()) return;
  try {
    await reloadCurrentData({ background: true });
  } catch {
    // Live refresh is best-effort; explicit Refresh remains available.
  }
}, 10_000);

// graph-quality-v2-ui

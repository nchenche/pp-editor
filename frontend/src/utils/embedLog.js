// Embedding log of a conformer job: pure helpers shared by useEmbedLog, the live progress area and
// EmbeddingLogDialog.
//
// GET /api/core/molecules/conformer_jobs/<id>/embed_log returns
//   { job_id, job_state, mode, rdkit, options, option_sources, options_fingerprint, started_at,
//     finished_at, outcome, summary, total_entries, truncated, entries: [{seq, ts, type, ...}] }
// `summary` is only written when the job ends; while it runs, counts come from the entries.

export const EMBED_LOG_POLL_INTERVAL_MS = 1000;

export const MODE_TITLES = {
    no_template: 'No template',
    global_restrained: 'Global restrained (B)',
    local_rebuild: 'Local rebuild (A)',
};

export const OUTCOME_COLORS = {
    success: 'success',
    partial: 'warning',
    failed: 'error',
    error: 'error',
    budget_exhausted: 'warning',
    canceled: 'default',
    running: 'info',
};

const NOTICE_LABELS = {
    timeout_resolved: 'Per-call timeout',
    timeout_unsupported: 'Timeout not supported by this RDKit',
    template_bounds: 'Template distance bounds',
    template_bounds_skipped: 'Template bounds skipped',
    budget_exhausted: 'Time budget exhausted',
    time_budget_exhausted: 'Fragment time budget exhausted',
    attempt_rejected: 'Conformer rejected',
    minimization_skipped: 'Minimisation skipped',
    restraint_mode_fallback: 'Restraint mode fallback',
    fallback_not_chained: 'Fallback not chained',
    fallback_skipped: 'Fallback skipped',
    local_rebuild_done: 'Local rebuild finished',
    ss_segments: 'Secondary-structure segments',
    ss_segment_dropped: 'Secondary-structure segment dropped',
    ss_no_segment_kept: 'No secondary-structure segment kept',
    ss_conformer_reflected: 'Mirror image corrected',
    protonation_failed: 'Protonation failed (neutral form used)',
};

const SS_DROP_REASONS = {
    conflict: 'cannot be held with the rest of the molecule (e.g. inside a short disulfide loop)',
    too_short: 'a single residue',
    ring: 'inside a ring',
};

function chainPrefix(chain) {
    return chain != null && Number(chain) > 0 ? `chain ${Number(chain) + 1} ` : '';
}

export function modeTitle(mode) {
    return MODE_TITLES[mode] || (mode ? String(mode) : '—');
}

export function noticeLabel(code) {
    return NOTICE_LABELS[code] || String(code || 'notice').replace(/_/g, ' ');
}

export function formatSeconds(value) {
    const n = Number(value);
    if (value == null || !Number.isFinite(n)) return '—';
    if (n < 10) return `${n.toFixed(2)} s`;
    if (n < 120) return `${n.toFixed(1)} s`;
    const m = Math.floor(n / 60);
    return `${m} min ${Math.round(n - m * 60)} s`;
}

export function maxSeq(entries) {
    let max = 0;
    for (const e of entries || []) {
        const s = Number(e?.seq);
        if (Number.isFinite(s) && s > max) max = s;
    }
    return max;
}

/**
 * Merges a server response into the log held so far. Entries are keyed by `seq` (a `since_seq`
 * poll only carries newer ones); every other field comes from the latest response.
 */
export function mergeEmbedLog(prev, data) {
    if (!data || typeof data !== 'object') return prev ?? null;
    const sameJob = prev && (!data.job_id || !prev.job_id || String(prev.job_id) === String(data.job_id));
    const base = sameJob ? prev : null;
    const bySeq = new Map();
    for (const e of base?.entries || []) bySeq.set(Number(e.seq), e);
    for (const e of Array.isArray(data.entries) ? data.entries : []) {
        if (e && e.seq != null) bySeq.set(Number(e.seq), e);
    }
    const entries = [...bySeq.values()].sort((a, b) => Number(a.seq) - Number(b.seq));
    return { ...(base || {}), ...data, entries };
}

function sortedCounts(counter) {
    return Object.fromEntries(Object.entries(counter).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

/** Counts over the `embed_call` entries (what the summary holds once the job ends). */
export function summarizeEmbedCalls(entries) {
    const failureTotals = {};
    const syntheticTotals = {};
    let calls = 0;
    let failedCalls = 0;
    let conformersObtained = 0;
    let embedS = 0;
    for (const e of entries || []) {
        if (e?.type !== 'embed_call') continue;
        calls += 1;
        if (e.outcome === 'failed') failedCalls += 1;
        conformersObtained += Number(e.conformers_obtained) || 0;
        embedS += Number(e.elapsed_s) || 0;
        for (const [k, v] of Object.entries(e.failure_counts || {})) failureTotals[k] = (failureTotals[k] || 0) + (Number(v) || 0);
        if (e.synthetic_cause && e.synthetic_cause !== 'NONE') {
            syntheticTotals[e.synthetic_cause] = (syntheticTotals[e.synthetic_cause] || 0) + 1;
        }
    }
    return {
        calls,
        failedCalls,
        conformersObtained,
        embedS: Math.round(embedS * 1000) / 1000,
        failureTotals: sortedCounts(failureTotals),
        syntheticTotals: sortedCounts(syntheticTotals),
    };
}

function aggregateOutcome(requested, obtained) {
    if (requested > 0 && obtained >= requested) return 'success';
    return obtained > 0 ? 'partial' : 'failed';
}

/**
 * `embed_call` entries grouped by iteration, then by fragment, in order of appearance:
 * `[{ iteration, totalIterations, rows: [{ key, fragmentId, residueRange, calls, requested, obtained,
 *    elapsedS, outcome, failureCounts, syntheticCauses, seqs }] }]`.
 */
export function groupEmbedCalls(entries) {
    const groups = [];
    const byIteration = new Map();
    for (const e of entries || []) {
        if (e?.type !== 'embed_call') continue;
        const iteration = e.iteration ?? null;
        const iterKey = iteration == null ? '-' : String(iteration);
        let group = byIteration.get(iterKey);
        if (!group) {
            group = { iteration, totalIterations: e.total_iterations ?? null, rows: [], byFragment: new Map() };
            byIteration.set(iterKey, group);
            groups.push(group);
        }
        if (e.total_iterations != null) group.totalIterations = e.total_iterations;
        const fragKey = e.fragment_id == null ? '-' : String(e.fragment_id);
        let row = group.byFragment.get(fragKey);
        if (!row) {
            row = {
                key: `${iterKey}:${fragKey}`,
                fragmentId: e.fragment_id ?? null,
                residueRange: Array.isArray(e.residue_range) ? e.residue_range : null,
                calls: 0,
                requested: 0,
                obtained: 0,
                elapsedS: 0,
                failureCounts: {},
                syntheticCauses: {},
                seqs: [],
                outcome: null,
            };
            group.byFragment.set(fragKey, row);
            group.rows.push(row);
        }
        row.calls += 1;
        row.requested += Number(e.conformers_requested) || 0;
        row.obtained += Number(e.conformers_obtained) || 0;
        row.elapsedS += Number(e.elapsed_s) || 0;
        row.seqs.push(e.seq);
        for (const [k, v] of Object.entries(e.failure_counts || {})) row.failureCounts[k] = (row.failureCounts[k] || 0) + (Number(v) || 0);
        if (e.synthetic_cause && e.synthetic_cause !== 'NONE') {
            row.syntheticCauses[e.synthetic_cause] = (row.syntheticCauses[e.synthetic_cause] || 0) + 1;
        }
        row.outcome = row.calls === 1 && e.outcome ? e.outcome : aggregateOutcome(row.requested, row.obtained);
    }
    return groups.map((g) => ({
        iteration: g.iteration,
        totalIterations: g.totalIterations,
        rows: g.rows.map((r) => ({ ...r, failureCounts: sortedCounts(r.failureCounts), elapsedS: Math.round(r.elapsedS * 1000) / 1000 })),
    }));
}

/** `{ CODE: {code, label, explanation, hint} }` from the schema's `failure_causes`. */
export function causeGlossary(failureCauses) {
    const out = {};
    for (const c of Array.isArray(failureCauses) ? failureCauses : []) {
        if (c?.code) out[c.code] = c;
    }
    return out;
}

export function entriesOfType(entries, type) {
    return (entries || []).filter((e) => e?.type === type);
}

export function lastOfType(entries, type) {
    const list = entriesOfType(entries, type);
    return list.length ? list[list.length - 1] : null;
}

/** Synthetic caps from the rebuild plan and caps placed on fragments, deduplicated. */
export function capNotices(entries) {
    const seen = new Set();
    const out = [];
    const push = (fragmentId, cap) => {
        if (!cap || typeof cap !== 'object') return;
        const key = `${fragmentId}|${cap.residue}|${cap.side}|${cap.cap}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ fragmentId, cap: cap.cap ?? null, side: cap.side ?? null, residue: cap.residue ?? null, reason: cap.reason ?? null });
    };
    for (const e of entries || []) {
        if (e?.type === 'fragment_result') (e.caps || []).forEach((c) => push(e.fragment_id, c));
        if (e?.type === 'cap_fallback') push(e.fragment_id, e);
        if (e?.type === 'rebuild_plan') {
            for (const f of e.fragments || []) (f.synthetic_caps || []).forEach((c) => push(f.fragment_id, typeof c === 'object' ? c : { residue: c }));
        }
    }
    return out;
}

/** Crosslinks handled while rebuilding (dedicated entries, or listed on rebuild-plan fragments). */
export function crosslinkNotices(entries) {
    const out = [];
    for (const e of entries || []) {
        if (e?.type === 'crosslink') out.push({ fragmentId: e.fragment_id ?? null, kind: e.kind, handling: e.handling, partner: e.partner });
        if (e?.type === 'rebuild_plan') {
            for (const f of e.fragments || []) {
                for (const x of f.crosslinks || []) out.push({ fragmentId: f.fragment_id, kind: x.kind, handling: x.handling, partner: x.partner });
            }
        }
    }
    return out;
}

/** Scalar details of a notice as short `key: value` strings (nested objects are left out). */
export function noticeDetails(details) {
    const out = [];
    for (const [k, v] of Object.entries(details || {})) {
        if (v == null) continue;
        if (Array.isArray(v)) {
            if (v.length && v.every((x) => x == null || typeof x !== 'object')) out.push(`${k}: ${v.join(', ')}`);
            continue;
        }
        if (typeof v === 'object') continue;
        out.push(`${k}: ${typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(3)) : v}`);
    }
    return out;
}

/**
 * Detail strings of a notice: readable text for the secondary-structure notices, else
 * `noticeDetails`.
 */
export function noticeText(notice) {
    const d = notice?.details || {};
    switch (notice?.code) {
        case 'ss_segment_dropped':
            return [`${chainPrefix(d.chain)}${d.residues ?? '?'}: ${SS_DROP_REASONS[d.reason] || String(d.reason ?? 'dropped').replace(/_/g, ' ')}`];
        case 'ss_segments': {
            const kept = (Array.isArray(d.kept) ? d.kept : []).map((k) => `${chainPrefix(k.chain)}${k.residues}`);
            const out = [kept.length ? `kept: ${kept.join(', ')}` : 'none kept'];
            if (d.coord_map?.residues) out.push(`held exactly: ${chainPrefix(d.coord_map.chain)}${d.coord_map.residues}`);
            if (d.dropped) out.push(`${d.dropped} dropped`);
            if (d.tolerance != null) out.push(`tolerance ${d.tolerance} Å`);
            return out;
        }
        case 'ss_no_segment_kept':
            return ['embedded without secondary-structure constraints'];
        case 'ss_conformer_reflected':
            return [`conformer reflected so that ${d.stereocentres != null ? `its ${d.stereocentres}` : 'its'} stereocentres match the input`];
        default:
            return noticeDetails(d);
    }
}

// Plan §5 thresholds (ss-constraints): helix H-bonds intact and φ/ψ close to their targets.
export const SS_HELIX_FRACTION_OK = 0.9;
export const SS_PHI_PSI_MAE_OK = 5;

/**
 * Lines for an `ss_quality` log entry: `[{ name, label, status: 'pass'|'warn'|'fail'|'info', text }]`.
 */
export function ssQualityChecks(q) {
    if (!q || typeof q !== 'object') return [];
    const out = [];
    const segs = (Array.isArray(q.segments) ? q.segments : []).map((s) => `${chainPrefix(s.chain)}${s.residues}`);
    const dropped = (Array.isArray(q.dropped) ? q.dropped : []).map((s) => `${chainPrefix(s.chain)}${s.residues} (${String(s.reason || '').replace(/_/g, ' ')})`);
    out.push({
        name: 'segments', label: 'segments', status: dropped.length ? 'warn' : 'info',
        text: `${segs.length ? segs.join(', ') : 'none'}${dropped.length ? ` · dropped: ${dropped.join(', ')}` : ''}`,
    });
    const hb = q.helix_hbonds || {};
    if (hb.n) {
        out.push({
            name: 'helix_hbonds', label: 'helix H-bonds',
            status: hb.fraction_ok >= SS_HELIX_FRACTION_OK ? 'pass' : 'warn',
            text: `${hb.ok}/${hb.n} intact (O···N 2.7–3.3 Å)${hb.mean != null ? `, mean ${hb.mean} Å` : ''}`,
        });
    }
    const pp = q.phi_psi || {};
    if (pp.n) {
        out.push({
            name: 'phi_psi', label: 'φ/ψ',
            status: pp.mae <= SS_PHI_PSI_MAE_OK ? 'pass' : 'warn',
            text: `mean error ${pp.mae}°, max ${pp.max}° (${pp.n} angles)`,
        });
    }
    if (q.stereo_inverted != null) {
        out.push({
            name: 'stereo', label: 'stereo', status: q.stereo_inverted ? 'fail' : 'pass',
            text: q.stereo_inverted ? `${q.stereo_inverted} inverted stereocentre(s)` : 'no inverted stereocentre',
        });
    }
    if (q.heavy_clashes != null) {
        out.push({ name: 'clashes', label: 'clashes', status: 'info', text: `${q.heavy_clashes} heavy-atom pair(s) < 2.5 Å` });
    }
    return out;
}

/**
 * What the toolbar should flag about a job's `ss_quality` (`result_ref.ss_quality`), or null when every
 * requested segment was held and every check passed:
 * `{ label, severity: 'warning'|'error', lines: [string] }`.
 */
export function ssQualityAlert(q) {
    if (!q || typeof q !== 'object') return null;
    const dropped = Array.isArray(q.dropped) ? q.dropped : [];
    const checks = ssQualityChecks(q).filter((c) => c.name !== 'segments');
    const bad = checks.filter((c) => c.status === 'warn' || c.status === 'fail');
    if (!dropped.length && !bad.length) return null;
    const lines = [];
    for (const d of dropped) {
        lines.push(`${chainPrefix(d.chain)}${d.residues} dropped: ${SS_DROP_REASONS[d.reason] || String(d.reason ?? '').replace(/_/g, ' ')}`);
    }
    for (const c of bad) lines.push(`${c.label}: ${c.text}`);
    return {
        label: dropped.length
            ? `SS: ${dropped.length} segment${dropped.length === 1 ? '' : 's'} dropped`
            : 'SS: check geometry',
        severity: bad.some((c) => c.status === 'fail') ? 'error' : 'warning',
        lines,
    };
}

/** Short text for a validation check (the most telling detail, when known). */
export function validationCheckDetail(check) {
    const d = check?.details || {};
    switch (check?.name) {
        case 'template_rmsd':
            return d.rmsd != null ? `RMSD ${d.rmsd} Å (limit ${d.limit ?? '—'}), max ${d.max_displacement ?? '—'} Å` : '';
        case 'clashes':
            return `${d.n_clashes ?? 0} clash(es), ${d.n_severe ?? 0} severe`;
        case 'omega':
            return `${d.n_errors ?? 0} error(s), ${d.n_warnings ?? 0} warning(s) on ${d.measured ?? '—'} bonds`;
        case 'stereo': {
            const n = (d.centres || []).length + (d.double_bonds || []).length;
            return n ? `${n} mismatch(es)` : 'no mismatch';
        }
        default:
            return noticeDetails(d).slice(0, 3).join(', ');
    }
}

/**
 * Live view of the embedding from `progress.raw` (ticker and per-call events). Per-call keys such as
 * `failure_counts_last` only come with "finished" events, so they are kept from `prev`.
 */
export function readLiveEmbedding(raw, prev = null) {
    if (!raw || typeof raw !== 'object') return prev;
    const hasEmbedding = raw.pipeline_mode != null || raw.fragment_id != null || raw.failure_counts_last != null;
    if (!hasEmbedding) return prev;
    const keep = (key, value) => (value !== undefined ? value : prev?.[key] ?? null);
    return {
        pipelineMode: keep('pipelineMode', raw.pipeline_mode),
        fragmentId: raw.fragment_id !== undefined ? raw.fragment_id : prev?.fragmentId ?? null,
        iteration: keep('iteration', raw.iteration),
        totalIterations: keep('totalIterations', raw.total_attempts ?? raw.total),
        callSeq: keep('callSeq', raw.call_seq),
        lastOutcome: keep('lastOutcome', raw.outcome),
        syntheticCause: raw.failure_counts_last !== undefined ? raw.synthetic_cause ?? null : prev?.syntheticCause ?? null,
        failureCountsLast: keep('failureCountsLast', raw.failure_counts_last),
    };
}

/** One line for the live progress area, e.g. "Local rebuild (A) · fragment F1 · attempt 2/3". */
export function formatLiveEmbedding(live) {
    if (!live) return '';
    const parts = [];
    if (live.pipelineMode) parts.push(modeTitle(live.pipelineMode));
    if (live.fragmentId) parts.push(`fragment ${live.fragmentId}`);
    if (live.iteration != null) {
        parts.push(`attempt ${live.iteration}${live.totalIterations != null && !live.fragmentId ? `/${live.totalIterations}` : ''}`);
    }
    return parts.join(' · ');
}

/** "5 calls (3 failed) · 4 conformers · EXCEEDED_TIMEOUT ×6, …" from live counts. */
export function formatLiveCounts(counts, { maxCauses = 3 } = {}) {
    if (!counts || !counts.calls) return '';
    const parts = [`${counts.calls} call${counts.calls === 1 ? '' : 's'}${counts.failedCalls ? ` (${counts.failedCalls} failed)` : ''}`];
    parts.push(`${counts.conformersObtained} conformer${counts.conformersObtained === 1 ? '' : 's'}`);
    const causes = Object.entries({ ...counts.failureTotals, ...counts.syntheticTotals });
    if (causes.length) {
        const shown = causes.slice(0, maxCauses).map(([k, v]) => `${k} ×${v}`).join(', ');
        parts.push(causes.length > maxCauses ? `${shown}, …` : shown);
    }
    return parts.join(' · ');
}

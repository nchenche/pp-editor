import { describe, it, expect } from 'vitest';

import localLog from '../../../test/fixtures/embedLogLocalRebuild.json';
import noTemplateLog from '../../../test/fixtures/embedLogNoTemplateTimeouts.json';
import ssLog from '../../../test/fixtures/embedLogSSIdeal.json';
import {
    capNotices,
    formatLiveCounts,
    formatLiveEmbedding,
    groupEmbedCalls,
    maxSeq,
    mergeEmbedLog,
    lastOfType,
    noticeDetails,
    noticeLabel,
    noticeText,
    readLiveEmbedding,
    ssQualityAlert,
    ssQualityChecks,
    summarizeEmbedCalls,
} from '../embedLog';

describe('embedLog helpers', () => {
    it('merges since_seq polls by seq and keeps the latest header/summary', () => {
        const first = { ...noTemplateLog, summary: null, outcome: null, entries: noTemplateLog.entries.slice(0, 3) };
        const poll = { ...noTemplateLog, entries: noTemplateLog.entries.slice(2) };
        const merged = mergeEmbedLog(mergeEmbedLog(null, first), poll);
        expect(merged.entries.map((e) => e.seq)).toEqual(noTemplateLog.entries.map((e) => e.seq));
        expect(merged.summary).toEqual(noTemplateLog.summary);
        expect(maxSeq(merged.entries)).toBe(17);
        // A poll for another job replaces the log instead of mixing entries.
        const other = mergeEmbedLog(merged, { job_id: 'other', entries: [{ seq: 1, type: 'notice', code: 'x' }] });
        expect(other.entries).toHaveLength(1);
    });

    it('recomputes the server summary totals from the entries (both fixtures)', () => {
        for (const log of [localLog, noTemplateLog]) {
            const counts = summarizeEmbedCalls(log.entries);
            expect(counts.calls).toBe(log.summary.embed_calls);
            expect(counts.failedCalls).toBe(log.summary.failed_calls);
            expect(counts.conformersObtained).toBe(log.summary.conformers_obtained);
            expect(counts.failureTotals).toEqual(log.summary.failure_totals);
        }
    });

    it('groups embedding calls by iteration, then fragment', () => {
        const local = groupEmbedCalls(localLog.entries);
        expect(local).toHaveLength(1);
        expect(local[0]).toMatchObject({ iteration: 1, totalIterations: 3 });
        expect(local[0].rows[0]).toMatchObject({
            fragmentId: 'F1', residueRange: ['M8', 'H14'], requested: 10, obtained: 10, outcome: 'success', calls: 1,
        });

        const noTpl = groupEmbedCalls(noTemplateLog.entries);
        expect(noTpl).toHaveLength(16);
        expect(noTpl[0]).toMatchObject({ iteration: 1, totalIterations: 90 });
        expect(noTpl[0].rows[0]).toMatchObject({ fragmentId: null, obtained: 0, requested: 1, outcome: 'failed' });
        expect(noTpl[0].rows[0].failureCounts).toEqual({ EXCEEDED_TIMEOUT: 2, MINIMIZE_FOURTH_DIMENSION: 1 });
    });

    it('aggregates several calls of one fragment in one iteration', () => {
        const call = (seq, obtained) => ({
            type: 'embed_call', seq, iteration: 2, fragment_id: 'F2', conformers_requested: 5, conformers_obtained: obtained,
            elapsed_s: 1, outcome: obtained ? 'partial' : 'failed', failure_counts: { INITIAL_COORDS: 1 },
        });
        const [group] = groupEmbedCalls([call(1, 0), call(2, 3)]);
        expect(group.rows).toHaveLength(1);
        expect(group.rows[0]).toMatchObject({ calls: 2, obtained: 3, requested: 10, outcome: 'partial', elapsedS: 2 });
        expect(group.rows[0].failureCounts).toEqual({ INITIAL_COORDS: 2 });
    });

    it('collects caps from fragment results and the rebuild plan', () => {
        const entries = [
            { type: 'rebuild_plan', seq: 1, fragments: [{ fragment_id: 'F1', synthetic_caps: [{ cap: 'NMe', side: 'C', residue: 'A:K5', reason: 'no_mappable_atom' }] }] },
            { type: 'fragment_result', seq: 2, fragment_id: 'F1', caps: [{ cap: 'NMe', side: 'C', residue: 'A:K5', reason: 'no_mappable_atom' }] },
        ];
        expect(capNotices(entries)).toEqual([{ fragmentId: 'F1', cap: 'NMe', side: 'C', residue: 'A:K5', reason: 'no_mappable_atom' }]);
    });

    it('keeps scalar notice details only', () => {
        const done = localLog.entries.find((e) => e.code === 'local_rebuild_done');
        const details = noticeDetails(done.details);
        expect(details).toContain('grafted_atoms: 16');
        expect(details.some((d) => d.startsWith('fragments'))).toBe(false);
    });

    it('reads live progress and keeps the last call counts across ticker events', () => {
        const finished = {
            stage: 'embedding', state: 'finished', pipeline_mode: 'no_template', iteration: 4, total_attempts: 90,
            fragment_id: null, call_seq: 5, outcome: 'failed', failure_counts_last: { EXCEEDED_TIMEOUT: 2 },
        };
        const ticker = { stage: 'embedding', state: 'running', pipeline_mode: 'no_template', iteration: 5, total_attempts: 90, fragment_id: null };
        let live = readLiveEmbedding(finished, null);
        live = readLiveEmbedding(ticker, live);
        expect(live).toMatchObject({ pipelineMode: 'no_template', iteration: 5, totalIterations: 90, failureCountsLast: { EXCEEDED_TIMEOUT: 2 }, callSeq: 5 });
        expect(readLiveEmbedding({ stage: 'protonation' }, live)).toBe(live);
        expect(formatLiveEmbedding(live)).toBe('No template · attempt 5/90');
        expect(formatLiveCounts(summarizeEmbedCalls(noTemplateLog.entries)))
            .toBe('16 calls (16 failed) · 0 conformers · EXCEEDED_TIMEOUT ×32, MINIMIZE_FOURTH_DIMENSION ×16');
    });
});

describe('secondary-structure log entries (ss-constraints)', () => {
    const notice = (code) => ssLog.entries.find((e) => e.type === 'notice' && e.code === code);

    it('labels and explains the SS notices', () => {
        expect(noticeLabel('ss_segment_dropped')).toBe('Secondary-structure segment dropped');
        expect(noticeText(notice('ss_segment_dropped'))).toEqual([
            'H2-6: cannot be held with the rest of the molecule (e.g. inside a short disulfide loop)',
        ]);
        // `kept` is a list of objects, which the generic formatter would drop.
        expect(noticeDetails(notice('ss_segments').details).join(' ')).not.toContain('H7-9');
        expect(noticeText(notice('ss_segments'))).toEqual(['kept: H7-9', 'held exactly: H7-9', '1 dropped', 'tolerance 0.25 Å']);
        expect(noticeText({ code: 'ss_segment_dropped', details: { chain: 1, ss: 'E', residues: 'E3-3', reason: 'too_short' } }))
            .toEqual(['chain 2 E3-3: a single residue']);
        expect(noticeText({ code: 'ss_no_segment_kept', details: { dropped: 2 } })).toEqual(['embedded without secondary-structure constraints']);
        expect(noticeText({ code: 'ss_conformer_reflected', details: { conf_id: 0, stereocentres: 10 } }))
            .toEqual(['conformer reflected so that its 10 stereocentres match the input']);
        // Other notices keep the generic details.
        expect(noticeText({ code: 'timeout_resolved', details: { timeout_s: 30 } })).toEqual(['timeout_s: 30']);
    });

    it('turns the ss_quality entry into checks', () => {
        const checks = ssQualityChecks(lastOfType(ssLog.entries, 'ss_quality'));
        const byName = Object.fromEntries(checks.map((c) => [c.name, c]));
        expect(byName.segments).toMatchObject({ status: 'warn', text: 'H7-9 · dropped: H2-6 (conflict)' });
        expect(byName.phi_psi.status).toBe('pass');
        expect(byName.stereo).toMatchObject({ status: 'pass', text: 'no inverted stereocentre' });
        expect(byName.clashes.status).toBe('info');
        // A 3-residue helix has no i→i+4 H-bond to measure.
        expect(byName.helix_hbonds).toBeUndefined();
    });

    it('flags broken helices, φ/ψ drift and inverted stereocentres', () => {
        const checks = ssQualityChecks({
            method: 'legacy', segments: [{ chain: 0, residues: 'H1-10' }], dropped: [],
            helix_hbonds: { n: 6, ok: 1, fraction_ok: 0.167, mean: 3.9 },
            phi_psi: { n: 18, mae: 22.5, max: 140 }, heavy_clashes: 7, stereo_inverted: 2,
        });
        const status = Object.fromEntries(checks.map((c) => [c.name, c.status]));
        expect(status).toEqual({ segments: 'info', helix_hbonds: 'warn', phi_psi: 'warn', stereo: 'fail', clashes: 'info' });
        expect(checks.find((c) => c.name === 'helix_hbonds').text).toBe('1/6 intact (O···N 2.7–3.3 Å), mean 3.9 Å');
        expect(ssQualityChecks(null)).toEqual([]);
    });
});

describe('ssQualityAlert (toolbar button)', () => {
    const clean = {
        method: 'ideal_segments', segments: [{ chain: 0, residues: 'H1-10' }], dropped: [],
        helix_hbonds: { n: 6, ok: 6, fraction_ok: 1, mean: 3.05 }, phi_psi: { n: 18, mae: 0, max: 0 },
        heavy_clashes: 1, stereo_inverted: 0,
    };

    it('stays quiet when every segment was held and every check passed', () => {
        expect(ssQualityAlert(clean)).toBeNull();
        expect(ssQualityAlert(null)).toBeNull();
        // Clashes are informative only.
        expect(ssQualityAlert({ ...clean, heavy_clashes: 12 })).toBeNull();
    });

    it('reports dropped segments (fixture: in-loop helix)', () => {
        const alert = ssQualityAlert(lastOfType(ssLog.entries, 'ss_quality'));
        expect(alert.label).toBe('SS: 1 segment dropped');
        expect(alert.severity).toBe('warning');
        expect(alert.lines).toEqual([
            'H2-6 dropped: cannot be held with the rest of the molecule (e.g. inside a short disulfide loop)',
        ]);
    });

    it('reports failed checks, as an error for inverted stereocentres', () => {
        const drift = ssQualityAlert({ ...clean, helix_hbonds: { n: 6, ok: 2, fraction_ok: 0.333, mean: 3.6 } });
        expect(drift).toMatchObject({ label: 'SS: check geometry', severity: 'warning' });
        expect(drift.lines).toEqual(['helix H-bonds: 2/6 intact (O···N 2.7–3.3 Å), mean 3.6 Å']);

        const mirrored = ssQualityAlert({
            ...clean, stereo_inverted: 3,
            dropped: [{ chain: 1, residues: 'E1-1', reason: 'too_short' }, { chain: 0, residues: 'H2-6', reason: 'conflict' }],
        });
        expect(mirrored.label).toBe('SS: 2 segments dropped');
        expect(mirrored.severity).toBe('error');
        expect(mirrored.lines).toContain('chain 2 E1-1 dropped: a single residue');
        expect(mirrored.lines).toContain('stereo: 3 inverted stereocentre(s)');
    });
});

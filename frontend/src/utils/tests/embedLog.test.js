import { describe, it, expect } from 'vitest';

import localLog from '../../../test/fixtures/embedLogLocalRebuild.json';
import noTemplateLog from '../../../test/fixtures/embedLogNoTemplateTimeouts.json';
import {
    capNotices,
    formatLiveCounts,
    formatLiveEmbedding,
    groupEmbedCalls,
    maxSeq,
    mergeEmbedLog,
    noticeDetails,
    readLiveEmbedding,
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

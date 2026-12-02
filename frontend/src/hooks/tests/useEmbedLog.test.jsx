import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

import noTemplateLog from '../../../test/fixtures/embedLogNoTemplateTimeouts.json';
import { useEmbedLog } from '../useEmbedLog';
import { useConformerJob } from '../useConformerJob';

function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/**
 * Fake API: the embed_log endpoint serves the first `server.visible` fixture entries, filtered by
 * since_seq as the real endpoint does; the summary only appears once every entry is visible.
 */
function makeServer({ jobState = 'running' } = {}) {
    const server = { visible: 3, jobState, logCalls: [], statusCalls: 0 };
    const log = { ...noTemplateLog, job_id: 'job-1' };
    server.fetch = vi.fn(async (url, init) => {
        const u = new URL(String(url), 'http://localhost');
        if (init?.method === 'POST') {
            return jsonResponse({ status: 'success', data: { job_id: 'job-1' } }, 202);
        }
        if (u.pathname.endsWith('/embed_log')) {
            server.logCalls.push(u);
            const since = Number(u.searchParams.get('since_seq') || 0);
            const done = server.visible >= log.entries.length;
            const entries = log.entries.slice(0, server.visible).filter((e) => e.seq > since);
            return jsonResponse({
                status: 'success',
                data: { ...log, entries, summary: done ? log.summary : null, outcome: done ? log.outcome : null, job_state: server.jobState },
            });
        }
        server.statusCalls += 1;
        const last = log.entries.slice(0, server.visible).filter((e) => e.type === 'embed_call').pop();
        return jsonResponse({
            status: 'success',
            data: {
                job_id: 'job-1',
                state: server.jobState,
                progress: {
                    stage: 'embedding',
                    message: 'Embedding',
                    raw: {
                        stage: 'embedding', state: 'finished', pipeline_mode: 'no_template', iteration: last?.iteration ?? 1,
                        total_attempts: 90, fragment_id: null, call_seq: last?.seq, outcome: 'failed',
                        failure_counts_last: last?.failure_counts ?? {},
                    },
                },
            },
        });
    });
    return server;
}

async function advance(ms) {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
    });
}

describe('useEmbedLog', () => {
    let server;
    beforeEach(() => {
        vi.useFakeTimers();
        server = makeServer();
        vi.stubGlobal('fetch', server.fetch);
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('fetches the whole log, then polls since_seq every second while live, then fetches once more', async () => {
        const { result, rerender } = renderHook((props) => useEmbedLog(props), {
            initialProps: { jobId: 'job-1', live: true, sessionId: 's1', baseUrlOverride: 'http://api' },
        });
        await advance(0);
        expect(server.logCalls).toHaveLength(1);
        expect(server.logCalls[0].searchParams.has('since_seq')).toBe(false);
        expect(server.logCalls[0].searchParams.get('session_id')).toBe('s1');
        expect(result.current.log.entries.map((e) => e.seq)).toEqual([1, 2, 3]);

        server.visible = 6;
        await advance(1000);
        expect(server.logCalls).toHaveLength(2);
        expect(server.logCalls[1].searchParams.get('since_seq')).toBe('3');
        expect(result.current.log.entries.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5, 6]);
        expect(result.current.log.summary).toBeNull();

        // Job ended: one last fetch picks up the flushed entries and the summary, then polling stops.
        server.visible = noTemplateLog.entries.length;
        rerender({ jobId: 'job-1', live: false, sessionId: 's1', baseUrlOverride: 'http://api' });
        await advance(0);
        expect(server.logCalls).toHaveLength(3);
        expect(server.logCalls[2].searchParams.get('since_seq')).toBe('6');
        expect(result.current.log.entries).toHaveLength(noTemplateLog.entries.length);
        expect(result.current.log.summary).toEqual(noTemplateLog.summary);

        await advance(5000);
        expect(server.logCalls).toHaveLength(3);
    });

    it('delays the first live fetch by initialDelayMs', async () => {
        renderHook(() => useEmbedLog({ jobId: 'job-1', live: true, initialDelayMs: 1000, baseUrlOverride: 'http://api' }));
        await advance(900);
        expect(server.logCalls).toHaveLength(0);
        await advance(100);
        expect(server.logCalls).toHaveLength(1);
        await advance(1000);
        expect(server.logCalls).toHaveLength(2);
    });

    it('does nothing while disabled and resets on job change', async () => {
        const { result, rerender } = renderHook((props) => useEmbedLog(props), {
            initialProps: { jobId: 'job-1', enabled: false, baseUrlOverride: 'http://api' },
        });
        await advance(3000);
        expect(server.logCalls).toHaveLength(0);

        rerender({ jobId: 'job-1', enabled: true, baseUrlOverride: 'http://api' });
        await advance(0);
        expect(result.current.log.entries).toHaveLength(3);
        await advance(3000);
        expect(server.logCalls).toHaveLength(1);

        rerender({ jobId: null, enabled: true, baseUrlOverride: 'http://api' });
        await advance(0);
        expect(result.current.log).toBeNull();
    });

    it('surfaces API errors', async () => {
        server.fetch.mockImplementation(async () => jsonResponse({ status: 'error', message: 'Job not found' }, 404));
        const { result } = renderHook(() => useEmbedLog({ jobId: 'job-x', baseUrlOverride: 'http://api' }));
        await advance(0);
        expect(result.current.error).toBe('Job not found');
        expect(result.current.log).toBeNull();
    });
});

describe('useConformerJob embedding log', () => {
    let server;
    beforeEach(() => {
        vi.useFakeTimers();
        server = makeServer();
        vi.stubGlobal('fetch', server.fetch);
        window.localStorage.clear();
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('polls the log while the job runs and exposes live counts and progress details', async () => {
        const { result } = renderHook(() => useConformerJob({ dbName: 'pepedit', sessionId: 's1', baseUrlOverride: 'http://api' }));
        await act(async () => {
            await result.current.start({ biln: 'A-G' });
        });
        await advance(300);
        expect(result.current.state).toBe('running');
        expect(result.current.liveEmbedding).toMatchObject({ pipelineMode: 'no_template', totalIterations: 90 });
        expect(result.current.liveEmbedding.failureCountsLast).toEqual({ EXCEEDED_TIMEOUT: 2, MINIMIZE_FOURTH_DIMENSION: 1 });
        // The first live fetch waits one poll interval.
        expect(server.logCalls).toHaveLength(0);
        await advance(1000);
        expect(server.logCalls[0].searchParams.has('since_seq')).toBe(false);
        expect(result.current.embedLogCounts).toMatchObject({ calls: 2, failedCalls: 2 });

        server.visible = 8;
        await advance(1000);
        expect(server.logCalls.some((u) => u.searchParams.get('since_seq') === '3')).toBe(true);
        expect(result.current.embedLogCounts.calls).toBe(7);

        server.visible = noTemplateLog.entries.length;
        server.jobState = 'failed';
        await advance(1000);
        expect(result.current.state).toBe('failed');
        expect(result.current.embedLog.summary).toEqual(noTemplateLog.summary);
        expect(result.current.embedLogCounts.calls).toBe(16);

        const n = server.logCalls.length;
        await advance(5000);
        expect(server.logCalls).toHaveLength(n);
    });

    it('fetches the log once when a job ends before the first live poll', async () => {
        const { result } = renderHook(() => useConformerJob({ dbName: 'pepedit', sessionId: 's1', baseUrlOverride: 'http://api' }));
        await act(async () => {
            await result.current.start({ biln: 'A-G' });
        });
        await advance(300);
        expect(result.current.state).toBe('running');
        server.visible = noTemplateLog.entries.length;
        server.jobState = 'failed';
        await advance(300);
        expect(result.current.state).toBe('failed');
        await advance(3000);
        expect(server.logCalls).toHaveLength(1);
        expect(result.current.embedLogCounts.calls).toBe(16);
    });

    it('does not fetch the log for a job that never runs in this session', async () => {
        server.jobState = 'queued';
        const { result } = renderHook(() => useConformerJob({ dbName: 'pepedit', sessionId: 's1', baseUrlOverride: 'http://api' }));
        await act(async () => {
            await result.current.start({ biln: 'A-G' });
        });
        await advance(2000);
        expect(result.current.state).toBe('queued');
        expect(server.logCalls).toHaveLength(0);
        expect(result.current.embedLog).toBeNull();
    });
});

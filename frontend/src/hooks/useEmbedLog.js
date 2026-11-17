import { useCallback, useEffect, useRef, useState } from 'react';
import { DB_NAME } from '../config';
import { getConformerJobEmbedLog } from '../utils/conformerJobsApi';
import { EMBED_LOG_POLL_INTERVAL_MS, maxSeq, mergeEmbedLog } from '../utils/embedLog';

/**
 * Embedding log of a conformer job (GET …/conformer_jobs/<id>/embed_log).
 *
 * Fetches the whole log once `enabled`; while `live`, polls `?since_seq=<last seq>` every `intervalMs`
 * and appends the new entries. When `live` turns off (the job ended), one last fetch picks up the
 * entries and the summary flushed at the end of the run. With `initialDelayMs`, the first live fetch
 * waits that long (a job that ends sooner only costs the final fetch).
 *
 * @returns {{ log: object|null, loading: boolean, error: string|null, refresh: () => Promise<void> }}
 */
export function useEmbedLog({
    jobId,
    enabled = true,
    live = false,
    dbName = DB_NAME,
    sessionId,
    baseUrlOverride,
    intervalMs = EMBED_LOG_POLL_INTERVAL_MS,
    initialDelayMs = 0,
} = {}) {
    const [log, setLog] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const logRef = useRef(null);
    const jobRef = useRef(jobId);

    useEffect(() => {
        jobRef.current = jobId;
        logRef.current = null;
        setLog(null);
        setError(null);
    }, [jobId]);

    const fetchOnce = useCallback(async (id, signal) => {
        if (!id) return;
        const sinceSeq = logRef.current ? maxSeq(logRef.current.entries) : 0;
        if (!logRef.current) setLoading(true);
        try {
            const res = await getConformerJobEmbedLog({
                jobId: id,
                sinceSeq: sinceSeq || undefined,
                sessionId,
                dbName,
                baseUrlOverride,
                signal,
            });
            if (!res) return;
            let json = null;
            try {
                json = await res.json();
            } catch {
                // ignore
            }
            if (jobRef.current !== id) return;
            if (!res.ok) {
                setError(json?.message || json?.error || `Embedding log request failed (${res.status})`);
                return;
            }
            const next = mergeEmbedLog(logRef.current, json?.data);
            logRef.current = next;
            setLog(next);
            setError(null);
        } catch (e) {
            if (e?.name === 'AbortError') return;
            if (jobRef.current === id) setError(e?.message || 'Embedding log unavailable');
        } finally {
            if (jobRef.current === id) setLoading(false);
        }
    }, [baseUrlOverride, dbName, sessionId]);

    useEffect(() => {
        if (!enabled || !jobId) return undefined;
        const controller = new AbortController();
        let timer = null;
        let stopped = false;

        const tick = async () => {
            await fetchOnce(jobId, controller.signal);
            if (!stopped && live) timer = setTimeout(tick, intervalMs);
        };
        if (live && initialDelayMs > 0 && !logRef.current) {
            timer = setTimeout(tick, initialDelayMs);
        } else {
            tick();
        }

        return () => {
            stopped = true;
            if (timer) clearTimeout(timer);
            controller.abort();
        };
    }, [enabled, fetchOnce, initialDelayMs, intervalMs, jobId, live]);

    const refresh = useCallback(() => fetchOnce(jobRef.current), [fetchOnce]);

    return { log, loading, error, refresh };
}

import { useEffect, useState } from 'react';
import { fetchEmbeddingOptionsSchema } from '../utils/embeddingOptionsApi';

export const EMBEDDING_OPTIONS_SCHEMA_STORAGE_KEY = 'pp-editor:embedding-options-schema:v1';

// One fetch per page load, shared by every component using the hook.
let memoryEntry = null;
let inflight = null;

function readStored() {
    try {
        const raw = window?.sessionStorage?.getItem(EMBEDDING_OPTIONS_SCHEMA_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed?.data ? parsed : null;
    } catch {
        return null;
    }
}

function writeStored(entry) {
    try {
        window?.sessionStorage?.setItem(EMBEDDING_OPTIONS_SCHEMA_STORAGE_KEY, JSON.stringify(entry));
    } catch {
        // ignore (quota, private mode)
    }
}

/** Fetches (or revalidates the sessionStorage copy by ETag) once; resolves to `{ etag, data }`. */
export function loadEmbeddingOptionsSchema() {
    if (memoryEntry) return Promise.resolve(memoryEntry);
    if (inflight) return inflight;
    const stored = readStored();
    inflight = fetchEmbeddingOptionsSchema({ etag: stored?.etag || undefined })
        .then((res) => {
            const entry = res.notModified && stored ? stored : { etag: res.etag, data: res.data };
            if (!entry.data) throw new Error('Options schema unavailable');
            if (!res.notModified) writeStored(entry);
            memoryEntry = entry;
            return entry;
        })
        .finally(() => {
            inflight = null;
        });
    return inflight;
}

/** Test helper: forget the in-memory copy. */
export function resetEmbeddingOptionsSchemaCache() {
    memoryEntry = null;
    inflight = null;
}

/**
 * Options schema of GET /api/core/molecules/embedding_options/schema, cached in memory and in
 * sessionStorage keyed by ETag. A stored copy is used immediately and revalidated once per page load.
 * @returns {{ schema: object|null, loading: boolean, error: string|null }}
 */
export function useEmbeddingOptionsSchema() {
    const [state, setState] = useState(() => {
        if (memoryEntry) return { schema: memoryEntry.data, loading: false, error: null };
        const stored = readStored();
        return { schema: stored?.data ?? null, loading: true, error: null };
    });

    useEffect(() => {
        if (memoryEntry) return undefined;
        let cancelled = false;
        loadEmbeddingOptionsSchema()
            .then((entry) => {
                if (!cancelled) setState({ schema: entry.data, loading: false, error: null });
            })
            .catch((e) => {
                if (cancelled) return;
                setState((prev) => ({ schema: prev.schema, loading: false, error: e?.message || 'Options schema unavailable' }));
            });
        return () => {
            cancelled = true;
        };
    }, []);

    return state;
}

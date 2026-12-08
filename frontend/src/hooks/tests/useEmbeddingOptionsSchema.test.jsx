import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, cleanup } from '@testing-library/react';

import schema from '../../../test/fixtures/embeddingOptionsSchema.json';
import {
    EMBEDDING_OPTIONS_SCHEMA_STORAGE_KEY,
    resetEmbeddingOptionsSchemaCache,
    useEmbeddingOptionsSchema,
} from '../useEmbeddingOptionsSchema';

function schemaResponse(etag = '"v1"') {
    return new Response(JSON.stringify({ status: 'success', data: schema }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: etag },
    });
}

describe('useEmbeddingOptionsSchema', () => {
    beforeEach(() => {
        resetEmbeddingOptionsSchemaCache();
        window.sessionStorage.clear();
        vi.stubGlobal('fetch', vi.fn());
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it('fetches the schema once and stores it with its ETag', async () => {
        fetch.mockResolvedValue(schemaResponse('"abc"'));
        const first = renderHook(() => useEmbeddingOptionsSchema());
        const second = renderHook(() => useEmbeddingOptionsSchema());
        await waitFor(() => expect(first.result.current.schema).toEqual(schema));
        await waitFor(() => expect(second.result.current.schema).toEqual(schema));

        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toContain('/api/core/molecules/embedding_options/schema');
        expect(JSON.parse(window.sessionStorage.getItem(EMBEDDING_OPTIONS_SCHEMA_STORAGE_KEY))).toEqual({ etag: '"abc"', data: schema });

        // A later mount reuses the in-memory copy.
        const third = renderHook(() => useEmbeddingOptionsSchema());
        expect(third.result.current).toEqual({ schema, loading: false, error: null });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('revalidates a stored copy with If-None-Match and keeps it on 304', async () => {
        window.sessionStorage.setItem(EMBEDDING_OPTIONS_SCHEMA_STORAGE_KEY, JSON.stringify({ etag: '"abc"', data: schema }));
        fetch.mockResolvedValue(new Response(null, { status: 304 }));

        const { result } = renderHook(() => useEmbeddingOptionsSchema());
        // The stored copy is usable immediately.
        expect(result.current.schema).toEqual(schema);
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(fetch.mock.calls[0][1].headers).toEqual({ 'If-None-Match': '"abc"' });
        expect(result.current).toEqual({ schema, loading: false, error: null });
    });

    it('surfaces an error when the endpoint is missing', async () => {
        fetch.mockResolvedValue(new Response('not found', { status: 404 }));
        const { result } = renderHook(() => useEmbeddingOptionsSchema());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.schema).toBeNull();
        expect(result.current.error).toMatch(/404/);
    });
});

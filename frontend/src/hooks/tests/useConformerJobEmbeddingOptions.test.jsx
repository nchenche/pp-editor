import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

import { useConformerJob } from '../useConformerJob';

function startedResponse() {
    return new Response(JSON.stringify({ status: 'success', data: { job_id: 'job-1' } }), {
        status: 202,
        headers: { 'Content-Type': 'application/json' },
    });
}

function startBodies() {
    return fetch.mock.calls
        .filter(([url, init]) => init?.method === 'POST' && String(url).includes('/api/core/molecules/generate'))
        .map(([url, init]) => ({ url: String(url), body: JSON.parse(init.body) }));
}

describe('useConformerJob embedding_options', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url, init) => (
            init?.method === 'POST'
                ? startedResponse()
                : new Response(JSON.stringify({ status: 'success', data: { job_id: 'job-1', state: 'queued' } }), { status: 200 })
        )));
        window.localStorage.clear();
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it('sends embedding_options to both job endpoints and omits it when undefined', async () => {
        const { result, unmount } = renderHook(() => useConformerJob({ dbName: 'pepedit', baseUrlOverride: '' }));
        const options = { template: { template_mode: 'local_rebuild', fallback_to_local_rebuild: true } };

        await act(async () => {
            await result.current.start({
                biln: 'A-G',
                endpoint: '/api/core/molecules/generate_3d_from_template',
                extraBody: { biln: 'A-G', template_id: 't1', scaffold_mappings: [] },
                embeddingOptions: options,
            });
        });
        await act(async () => {
            await result.current.start({ biln: 'A-G', embeddingOptions: { embedding: { timeout_s: 60 } } });
        });
        await act(async () => {
            await result.current.start({ biln: 'A-G' });
        });
        unmount();

        const [template, conformer, plain] = startBodies();
        expect(template.url).toContain('/generate_3d_from_template');
        expect(template.body.embedding_options).toEqual(options);
        expect(conformer.url).toContain('/generate_conformer');
        expect(conformer.body.embedding_options).toEqual({ embedding: { timeout_s: 60 } });
        expect(plain.body).not.toHaveProperty('embedding_options');
    });
});

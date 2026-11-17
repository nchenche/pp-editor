import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../sessionApi', () => ({ getSessionId: () => 'sess-1' }));

import { getConformerJobEmbedLog, getConformerJobEmbedLogUrl, startConformerJob } from '../conformerJobsApi';

describe('startConformerJob', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 202 })));
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('sends embedding_options when given', async () => {
        const options = { preset: 'fast', embedding: { timeout_s: 60 } };
        await startConformerJob({ biln: 'A-G', embeddingOptions: options, baseUrlOverride: 'http://api' });
        const [url, init] = fetch.mock.calls[0];
        expect(url).toContain('/api/core/molecules/generate_conformer');
        expect(JSON.parse(init.body)).toMatchObject({ biln: 'A-G', embedding_options: options, session_id: 'sess-1' });
    });

    it('omits embedding_options when every option is at its default', async () => {
        await startConformerJob({ biln: 'A-G', embeddingOptions: undefined, baseUrlOverride: 'http://api' });
        expect(JSON.parse(fetch.mock.calls[0][1].body)).not.toHaveProperty('embedding_options');
    });
});

describe('embedding log URLs', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('builds the download URL with the job query (db_name, session_id, download=1)', () => {
        const url = new URL(getConformerJobEmbedLogUrl({ jobId: 'job 1', download: true, dbName: 'pepedit', baseUrlOverride: 'http://api' }));
        expect(url.pathname).toBe('/api/core/molecules/conformer_jobs/job%201/embed_log');
        expect(Object.fromEntries(url.searchParams)).toEqual({ db_name: 'pepedit', session_id: 'sess-1', download: '1' });
    });

    it('polls with since_seq only once entries are known', async () => {
        await getConformerJobEmbedLog({ jobId: 'job-1', baseUrlOverride: 'http://api' });
        await getConformerJobEmbedLog({ jobId: 'job-1', sinceSeq: 7, sessionId: 'sess-2', baseUrlOverride: 'http://api' });
        const [first, second] = fetch.mock.calls.map(([u]) => new URL(u));
        expect(first.searchParams.has('since_seq')).toBe(false);
        expect(second.searchParams.get('since_seq')).toBe('7');
        expect(second.searchParams.get('session_id')).toBe('sess-2');
        expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'GET' });
    });
});

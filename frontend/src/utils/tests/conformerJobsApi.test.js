import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../sessionApi', () => ({ getSessionId: () => 'sess-1' }));

import { startConformerJob } from '../conformerJobsApi';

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

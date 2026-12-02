import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup, waitFor } from '@testing-library/react';

import schema from '../../../../test/fixtures/embeddingOptionsSchema.json';
import localLog from '../../../../test/fixtures/embedLogLocalRebuild.json';
import noTemplateLog from '../../../../test/fixtures/embedLogNoTemplateTimeouts.json';
import ssLog from '../../../../test/fixtures/embedLogSSIdeal.json';
import fitJob from '../../../../test/fixtures/templateFit1YCR.json';
import { causeGlossary } from '../../../utils/embedLog';
import EmbeddingLogView from './EmbeddingLogView';
import EmbeddingLogDialog from './EmbeddingLogDialog';

vi.mock('../../../utils/sessionApi', () => ({ getSessionId: () => 'sess-1' }));

const glossary = causeGlossary(schema.failure_causes);

function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('EmbeddingLogView', () => {
    afterEach(() => cleanup());

    it('renders the template fit section of a template job (1YCR)', () => {
        render(<EmbeddingLogView log={fitJob.embed_log} glossary={glossary} />);
        const block = screen.getByTestId('embed-log-template-fit');
        expect(block).toHaveTextContent('Backbone RMSD 0.20 Å (max 0.30 Å, 12 atoms) · side chain 0.64 Å (max 1.25 Å, 15 atoms)');
        expect(within(block).getByTestId('embed-log-fit-bin-fair')).toHaveTextContent('0.5–1.5 Å: 1');
        const rows = within(block).getAllByTestId('embed-log-fit-residue');
        expect(rows[0]).toHaveTextContent('F3');
        expect(rows[0]).toHaveTextContent('CZ 1.25 Å');
        expect(rows[0]).toHaveTextContent('rebuild_sidechain');
    });

    it('has no template fit section without a fit entry', () => {
        render(<EmbeddingLogView log={ssLog} glossary={glossary} />);
        expect(screen.queryByTestId('embed-log-template-fit')).toBeNull();
    });

    it('renders a local-rebuild log: summary, hint, calls, fragments, validation and notices', () => {
        render(<EmbeddingLogView log={localLog} glossary={glossary} />);

        const summary = screen.getByTestId('embed-log-summary');
        expect(within(summary).getByText('Local rebuild (A)')).toBeInTheDocument();
        expect(within(summary).getByText('success')).toBeInTheDocument();
        expect(within(summary).getByText('13.1 s')).toBeInTheDocument();
        expect(screen.getByTestId('embed-log-hint-stereo_mismatch')).toHaveTextContent('chirality checks');
        // Totals: chips with glossary labels and counts.
        expect(within(summary).getByTestId('cause-chip-FINAL_CHIRAL_BOUNDS')).toHaveTextContent(`${glossary.FINAL_CHIRAL_BOUNDS.label} ×18`);

        const rows = within(screen.getByTestId('embed-log-calls')).getAllByTestId('embed-log-call-row');
        expect(rows).toHaveLength(1);
        expect(rows[0]).toHaveTextContent('1/3');
        expect(rows[0]).toHaveTextContent('F1');
        expect(rows[0]).toHaveTextContent('M8–H14');
        expect(rows[0]).toHaveTextContent('10/10');
        expect(within(rows[0]).getByTestId('cause-chip-CHECK_CHIRAL_CENTERS2')).toHaveTextContent('×7');

        expect(screen.getByTestId('embed-log-rebuild-plan')).toHaveTextContent('2 target residue(s) of 14 in 1 fragment(s)');
        expect(screen.getByTestId('embed-log-preflight')).toHaveTextContent('A:SER3:O – A:LEU7:N');
        expect(screen.getByTestId('embed-log-fragments')).toHaveTextContent('meN10, H14');
        expect(screen.getByTestId('embed-log-minimization')).toHaveTextContent('MMFF94 · converged after 200 steps');

        for (const name of ['stereo', 'omega', 'clashes', 'template_rmsd']) {
            expect(screen.getByTestId(`validation-check-${name}`)).toHaveAttribute('data-status', 'pass');
        }
        expect(screen.getByTestId('validation-check-template_rmsd')).toHaveTextContent('RMSD 0.2473 Å');
        expect(screen.getByTestId('embed-log-notice-template_bounds')).toHaveTextContent('Template distance bounds');
    });

    it('renders a failed no-template log grouped by attempt, with the timeout hint', () => {
        render(<EmbeddingLogView log={noTemplateLog} glossary={glossary} />);
        const rows = within(screen.getByTestId('embed-log-calls')).getAllByTestId('embed-log-call-row');
        expect(rows).toHaveLength(16);
        expect(rows[0]).toHaveTextContent('1/90');
        expect(rows[0]).toHaveTextContent('whole molecule');
        expect(rows[0]).toHaveTextContent('0/1');
        expect(screen.getByTestId('embed-log-hint-timeouts')).toBeInTheDocument();
        expect(within(screen.getByTestId('embed-log-summary')).getByText('16 (16 failed)')).toBeInTheDocument();
        expect(within(screen.getByTestId('embed-log-summary')).getByTestId('cause-chip-EXCEEDED_TIMEOUT')).toHaveTextContent('×32');
        expect(screen.queryByTestId('embed-log-template')).not.toBeInTheDocument();
        expect(screen.getByTestId('embed-log-notice-timeout_resolved')).toHaveTextContent('timeout_s: 3');
    });

    it('renders the secondary-structure quality and the dropped-segment notice', () => {
        render(<EmbeddingLogView log={ssLog} glossary={glossary} />);
        const block = screen.getByTestId('embed-log-ss-quality');
        expect(block).toHaveTextContent('Method: ideal segments');
        expect(screen.getByTestId('ss-quality-segments')).toHaveAttribute('data-status', 'warn');
        expect(screen.getByTestId('ss-quality-segments')).toHaveTextContent('H7-9 · dropped: H2-6 (conflict)');
        expect(screen.getByTestId('ss-quality-stereo')).toHaveAttribute('data-status', 'pass');
        expect(screen.getByTestId('embed-log-notice-ss_segment_dropped')).toHaveTextContent(
            'Secondary-structure segment dropped — H2-6: cannot be held with the rest of the molecule',
        );
        expect(screen.getByTestId('embed-log-notice-ss_segments')).toHaveTextContent('kept: H7-9');
    });

    it('has no secondary-structure section without an ss_quality entry', () => {
        render(<EmbeddingLogView log={noTemplateLog} glossary={glossary} />);
        expect(screen.queryByTestId('embed-log-ss')).toBeNull();
    });

    it('shows live counts from the entries while the summary is not written yet', () => {
        const running = { ...noTemplateLog, summary: null, outcome: null, entries: noTemplateLog.entries.slice(0, 4) };
        render(<EmbeddingLogView log={running} live glossary={glossary} />);
        const summary = screen.getByTestId('embed-log-summary');
        expect(within(summary).getByText('running')).toBeInTheDocument();
        expect(within(summary).getByText('3 (3 failed)')).toBeInTheDocument();
        expect(within(summary).getByText('running…')).toBeInTheDocument();
    });

    it('notes a canceled job whose summary is not written yet', () => {
        const canceled = { ...noTemplateLog, summary: null, outcome: null, job_state: 'canceled', entries: noTemplateLog.entries.slice(0, 4) };
        render(<EmbeddingLogView log={canceled} glossary={glossary} />);
        expect(within(screen.getByTestId('embed-log-summary')).getByText('canceled')).toBeInTheDocument();
        expect(screen.getByTestId('embed-log-no-summary')).toBeInTheDocument();
    });

    it('explains a cause in the chip tooltip', async () => {
        render(<EmbeddingLogView log={noTemplateLog} glossary={glossary} />);
        fireEvent.mouseOver(within(screen.getByTestId('embed-log-summary')).getByTestId('cause-chip-EXCEEDED_TIMEOUT'));
        expect(await screen.findByText(glossary.EXCEEDED_TIMEOUT.explanation)).toBeInTheDocument();
        expect(screen.getByText(new RegExp(glossary.EXCEEDED_TIMEOUT.hint.slice(0, 20)))).toBeInTheDocument();
    });
});

describe('EmbeddingLogDialog', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn(async (url) => {
            const u = new URL(String(url), 'http://localhost');
            if (u.pathname.endsWith('/embed_log')) return jsonResponse({ status: 'success', data: localLog });
            return jsonResponse({ status: 'error', message: 'unexpected' }, 500);
        }));
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it('fetches the log of a finished job when opened and links the JSON download', async () => {
        render(
            <EmbeddingLogDialog
                open
                onClose={() => {}}
                jobId={localLog.job_id}
                jobName="meN variant"
                failureCauses={schema.failure_causes}
                dbName="pepedit"
                baseUrlOverride="http://api"
            />,
        );
        expect(await screen.findByTestId('embed-log-summary')).toBeInTheDocument();
        expect(screen.getByText('Embedding log — meN variant')).toBeInTheDocument();

        const logCalls = fetch.mock.calls.map(([u]) => new URL(String(u), 'http://localhost')).filter((u) => u.pathname.endsWith('/embed_log'));
        expect(logCalls).toHaveLength(1);
        expect(logCalls[0].searchParams.get('session_id')).toBe('sess-1');

        const link = screen.getByTestId('embed-log-download');
        const href = new URL(link.getAttribute('href'));
        expect(href.origin + href.pathname).toBe(`http://api/api/core/molecules/conformer_jobs/${localLog.job_id}/embed_log`);
        expect(Object.fromEntries(href.searchParams)).toEqual({ db_name: 'pepedit', session_id: 'sess-1', download: '1' });
        expect(link).toHaveAttribute('download', `pepedit-embed-log-${localLog.job_id}.json`);
    });

    it('uses the log polled by the caller without fetching it again', async () => {
        render(
            <EmbeddingLogDialog
                open
                onClose={() => {}}
                jobId="job-1"
                log={{ ...noTemplateLog, job_id: 'job-1' }}
                live
                failureCauses={schema.failure_causes}
                baseUrlOverride="http://api"
            />,
        );
        expect(screen.getAllByTestId('embed-log-call-row')).toHaveLength(16);
        await waitFor(() => expect(screen.getByText(/job-1 · live/)).toBeInTheDocument());
        const logCalls = fetch.mock.calls.filter(([u]) => String(u).includes('/embed_log'));
        expect(logCalls).toHaveLength(0);
    });

    it('explains an empty log', async () => {
        fetch.mockImplementation(async () => jsonResponse({
            status: 'success',
            data: { job_id: 'old', outcome: null, summary: null, total_entries: 0, truncated: false, entries: [], job_state: 'success' },
        }));
        render(<EmbeddingLogDialog open onClose={() => {}} jobId="old" failureCauses={[]} baseUrlOverride="http://api" />);
        expect(await screen.findByText(/no embedding log/)).toBeInTheDocument();
    });
});

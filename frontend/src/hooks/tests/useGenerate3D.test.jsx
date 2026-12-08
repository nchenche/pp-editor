import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, renderHook, act } from '@testing-library/react';

// Mutable mock job state that our mocked hook will read.
let mockJob;

vi.mock('../useSessionId', () => ({
  useSessionId: () => null,
}));

vi.mock('../useConformerJob', () => ({
  useConformerJob: () => mockJob,
}));

import { useGenerate3D } from '../useGenerate3D';

function TestComponent() {
  const gen = useGenerate3D('');
  const pdb = gen?.result?.pdb || gen?.result?.PDB || '';
  const loading = !!gen?.loading;
  return (
    <>
      <div data-testid="pdb">{pdb}</div>
      <div data-testid="loading">{loading ? '1' : '0'}</div>
    </>
  );
}

describe('useGenerate3D', () => {
  afterEach(() => {
    cleanup();
  });

  it('preserves last successful result when job is canceled', () => {
    mockJob = {
      jobId: 'job-1',
      state: 'success',
      progress: null,
      progressMessage: null,
      mappingMessage: null,
      mappingRaw: null,
      progressLog: null,
      resultRef: { properties: { PDB: 'PDBDATA' } },
      error: null,
      errorType: '',
      isActive: false,
      isStarting: false,
      isCanceling: false,
      start: vi.fn(),
      cancel: vi.fn(),
      retry: vi.fn(),
      clear: vi.fn(),
    };

    const { getByTestId, rerender } = render(<TestComponent />);
    expect(getByTestId('pdb').textContent).toBe('PDBDATA');

    // Simulate cancel after a previous success.
    mockJob = { ...mockJob, state: 'canceled' };
    rerender(<TestComponent />);

    // Should keep showing the last success PDB.
    expect(getByTestId('pdb').textContent).toBe('PDBDATA');
  });

  it('does not report loading when queued but jobId is missing', () => {
    // Simulate a failed start: state was set to queued, but no jobId exists.
    mockJob = {
      jobId: null,
      state: 'queued',
      progress: null,
      progressMessage: null,
      mappingMessage: null,
      mappingRaw: null,
      progressLog: null,
      resultRef: null,
      error: 'Start failed',
      errorType: 'network',
      isActive: false,
      isStarting: false,
      isCanceling: false,
      start: vi.fn(),
      cancel: vi.fn(),
      retry: vi.fn(),
      clear: vi.fn(),
    };

    const { getByTestId } = render(<TestComponent />);
    expect(getByTestId('loading').textContent).toBe('0');
  });

  it('forwards embedding_options to the job start for both endpoints', async () => {
    const start = vi.fn().mockResolvedValue('job-2');
    mockJob = {
      jobId: null, state: null, progress: null, progressMessage: null, mappingMessage: null, mappingRaw: null,
      progressLog: null, resultRef: null, error: null, errorType: '', isActive: false, isStarting: false,
      isCanceling: false, start, cancel: vi.fn(), retry: vi.fn(), clear: vi.fn(),
    };
    const { result } = renderHook(() => useGenerate3D(''));
    const options = { template: { template_mode: 'local_rebuild' } };

    await act(async () => {
      await result.current.generate3D('A-G', null, {
        endpoint: '/api/core/molecules/generate_3d_from_template',
        extraBody: { biln: 'A-G', template_id: 't1', scaffold_mappings: [] },
        embeddingOptions: options,
      });
    });
    expect(start.mock.calls[0][0].embeddingOptions).toEqual(options);

    await act(async () => {
      await result.current.generate3D('A-G', null, { embeddingOptions: undefined });
    });
    expect(start.mock.calls[1][0].endpoint).toBe('/api/core/molecules/generate_conformer');
    expect(start.mock.calls[1][0].embeddingOptions).toBeUndefined();
  });

  it('keeps the reports of the displayed conformer until a new structure replaces it', () => {
    const quality = { method: 'ideal_segments', dropped: [{ chain: 0, residues: 'H2-6', reason: 'conflict' }] };
    const fit = { residues: [{ label: 'F3', deviation: 0.2 }] };
    const base = {
      jobId: 'job-ss', progress: null, progressMessage: null, mappingMessage: null, mappingRaw: null,
      progressLog: null, error: null, errorType: '', isActive: false, isStarting: false, isCanceling: false,
      start: vi.fn(), cancel: vi.fn(), retry: vi.fn(), clear: vi.fn(),
    };
    mockJob = { ...base, state: 'success', resultRef: { properties: { PDB: 'P' }, ss_quality: quality, template_fit: fit } };
    const { result, rerender } = renderHook(() => useGenerate3D(''));
    expect(result.current.ssQuality).toEqual(quality);
    expect(result.current.templateFit).toEqual(fit);

    // A re-run: the previous conformer is still displayed, and so are its reports.
    mockJob = { ...base, jobId: 'job-2', state: 'running', resultRef: null };
    rerender();
    expect(result.current.result.pdb).toBe('P');
    expect(result.current.ssQuality).toEqual(quality);
    expect(result.current.templateFit).toEqual(fit);

    // Its success replaces structure and reports together.
    mockJob = { ...base, jobId: 'job-2', state: 'success', resultRef: { properties: { PDB: 'Q' } } };
    rerender();
    expect(result.current.result.pdb).toBe('Q');
    expect(result.current.ssQuality).toBeNull();
    expect(result.current.templateFit).toBeNull();

    // A failure clears the structure and its reports.
    mockJob = { ...base, jobId: 'job-3', state: 'failed', resultRef: null, error: 'boom' };
    rerender();
    expect(result.current.ssQuality).toBeNull();
    expect(result.current.templateWarnings).toEqual([]);
  });
});

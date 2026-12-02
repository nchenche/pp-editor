import { describe, it, expect } from 'vitest';

import fixture from '../../../test/fixtures/templateFit1YCR.json';
import {
    FIT_BIN_COLORS,
    fitColorEntries,
    fitEmphasisResidues,
    fitHoverLine,
    fitResidueKey,
    fitResidueIndex,
    fitSummary,
    formatAngstrom,
    readTemplateFit,
} from '../templateFit';

const fit = fixture.result_ref.template_fit;

describe('readTemplateFit', () => {
    it('accepts a fit with residues and rejects anything else', () => {
        expect(readTemplateFit({ template_fit: fit })).toBe(fit);
        expect(readTemplateFit({})).toBe(null);
        expect(readTemplateFit({ template_fit: { residues: 'x' } })).toBe(null);
        expect(readTemplateFit(null)).toBe(null);
    });
});

describe('fitResidueKey / fitResidueIndex', () => {
    it('keys residues by PDB chain, number and insertion code', () => {
        expect(fitResidueKey('A', 3, '')).toBe('A:3');
        expect(fitResidueKey('B', 19, 'A')).toBe('B:19A');
        expect(fitResidueKey(' A ', '3', null)).toBe('A:3');
    });

    it('indexes the measured residues of the 1YCR job', () => {
        const index = fitResidueIndex(fit);
        expect([...index.keys()]).toEqual(['A:1', 'A:2', 'A:3']);
        expect(index.get('A:3').label).toBe('F3');
    });
});

describe('fitColorEntries', () => {
    it('gives each measured residue its bin colour', () => {
        const entries = fitColorEntries(fit);
        expect(entries).toEqual([
            ['A:1', FIT_BIN_COLORS.good],
            ['A:2', FIT_BIN_COLORS.good],
            ['A:3', FIT_BIN_COLORS.fair],
        ]);
    });

    it('skips residues without a PDB address or a bin', () => {
        const entries = fitColorEntries({ residues: [{ pdb: null, bin: 'good' }, { pdb: { chain: 'A', resnum: 1 }, bin: null }] });
        expect(entries).toEqual([]);
    });
});

describe('fitEmphasisResidues', () => {
    it('lists the rebuilt or edited residues', () => {
        expect(fitEmphasisResidues(fit).map((r) => r.key)).toEqual(['A:1', 'A:2', 'A:3']);
        expect(fitEmphasisResidues({ residues: [{ pdb: { chain: 'A', resnum: 1 }, rebuilt: false, edited: false }] })).toEqual([]);
    });
});

describe('fitSummary', () => {
    it('gives global numbers and the rebuilt/edited residues, worst first', () => {
        const s = fitSummary(fit);
        expect(s.backbone).toBe('0.20 Å');
        expect(s.sideChain).toBe('0.64 Å');
        expect(s.bins).toEqual({ good: 2, fair: 1, poor: 0 });
        expect(s.focus.map((r) => r.label)).toEqual(['F3', 'T2', 'E1']);
        expect(s.focus[0]).toMatchObject({ bin: 'fair', deviation: '0.90 Å', pdb: { chain: 'A', resnum: 3 } });
        expect(s.pipelineMode).toBe('local_rebuild');
    });
});

describe('fitHoverLine', () => {
    it('describes one residue', () => {
        const f3 = fitResidueIndex(fit).get('A:3');
        expect(fitHoverLine(f3)).toBe('F3 on B:PHE19 · backbone 0.22 Å · side chain 0.90 Å (worst CZ 1.25 Å) · rebuilt');
    });

    it('handles edited and unmeasured residues', () => {
        expect(fitHoverLine({ label: 'F6', template: 'A:ALA6', backbone: { rmsd: 0.3 }, side_chain: null, edited: true, rebuilt: true }))
            .toBe('F6 on A:ALA6 · backbone 0.30 Å · side chain not compared (edited) · edited, rebuilt');
        expect(fitHoverLine({ label: 'X1', action: 'unmapped' })).toBe('X1 · not on the template');
        expect(fitHoverLine(null)).toBe('');
    });
});

describe('formatAngstrom', () => {
    it('formats distances', () => {
        expect(formatAngstrom(0.2016)).toBe('0.20 Å');
        expect(formatAngstrom(null)).toBe('–');
    });
});

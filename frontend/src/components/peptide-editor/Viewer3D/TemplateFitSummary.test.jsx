import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';

import fixture from '../../../../test/fixtures/templateFit1YCR.json';
import TemplateFitSummary from './TemplateFitSummary';

const fit = fixture.result_ref.template_fit;

describe('TemplateFitSummary', () => {
    afterEach(() => cleanup());

    it('says when the job has no fit', () => {
        render(<TemplateFitSummary fit={null} />);
        expect(screen.getByTestId('template-fit-unavailable')).toHaveTextContent('Fit not available for this job');
    });

    it('shows the global RMSDs of the 1YCR job', () => {
        render(<TemplateFitSummary fit={fit} />);
        expect(screen.getByTestId('template-fit-summary')).toHaveTextContent('Fit: backbone 0.20 Å · side chain 0.64 Å');
    });

    it('lists rebuilt/edited residues worst first and focuses one on click', () => {
        const onFocusResidue = vi.fn();
        render(<TemplateFitSummary fit={fit} onFocusResidue={onFocusResidue} />);
        fireEvent.click(screen.getByTestId('template-fit-summary'));
        const popover = screen.getByTestId('template-fit-popover');
        const rows = within(popover).getAllByTestId('template-fit-residue');
        expect(rows.map((r) => r.textContent)).toEqual([
            'F3 on B:PHE190.90 Å',
            'T2 on B:THR180.27 Å',
            'E1 on B:GLU170.20 Å',
        ]);
        expect(within(popover).getByTestId('template-fit-bin-fair')).toHaveTextContent('0.5–1.5 Å: 1');
        fireEvent.click(rows[0]);
        expect(onFocusResidue).toHaveBeenCalledWith({ chain: 'A', resnum: 3, icode: '', resname: 'PHE' });
    });
});

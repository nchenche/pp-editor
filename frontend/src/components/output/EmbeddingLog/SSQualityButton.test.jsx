import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

import ssLog from '../../../../test/fixtures/embedLogSSIdeal.json';
import { lastOfType } from '../../../utils/embedLog';
import SSQualityButton from './SSQualityButton';

describe('SSQualityButton', () => {
    afterEach(() => cleanup());

    it('shows dropped segments and opens the log on click', () => {
        const onClick = vi.fn();
        render(<SSQualityButton quality={lastOfType(ssLog.entries, 'ss_quality')} onClick={onClick} />);
        const button = screen.getByTestId('ss-quality-button');
        expect(button).toHaveTextContent('SS: 1 segment dropped');
        expect(button).toHaveAttribute('data-severity', 'warning');
        fireEvent.click(button);
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('renders nothing without a report or when everything was held', () => {
        const { container, rerender } = render(<SSQualityButton quality={null} onClick={vi.fn()} />);
        expect(container).toBeEmptyDOMElement();
        rerender(
            <SSQualityButton
                quality={{
                    segments: [{ chain: 0, residues: 'H1-10' }], dropped: [],
                    helix_hbonds: { n: 6, ok: 6, fraction_ok: 1 }, phi_psi: { n: 18, mae: 0, max: 0 },
                    heavy_clashes: 0, stereo_inverted: 0,
                }}
                onClick={vi.fn()}
            />,
        );
        expect(container).toBeEmptyDOMElement();
    });
});

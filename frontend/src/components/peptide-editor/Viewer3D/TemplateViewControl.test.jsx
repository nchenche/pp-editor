import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

import TemplateViewControl from './TemplateViewControl';

const ALL = ['peptide', 'both', 'template'];

describe('TemplateViewControl', () => {
    afterEach(() => cleanup());

    it('renders nothing without a template', () => {
        render(<TemplateViewControl mode="peptide" available={[]} onModeChange={vi.fn()} onOpacityChange={vi.fn()} />);
        expect(screen.queryByTestId('template-view-control')).toBeNull();
    });

    it('offers the three modes and reports a change', () => {
        const onModeChange = vi.fn();
        render(<TemplateViewControl mode="both" available={ALL} onModeChange={onModeChange} opacityPct={25} onOpacityChange={vi.fn()} />);
        expect(screen.getByTestId('template-view-both')).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(screen.getByTestId('template-view-template'));
        expect(onModeChange).toHaveBeenCalledWith('template');
    });

    it('does not report a click on the current mode (no empty selection)', () => {
        const onModeChange = vi.fn();
        render(<TemplateViewControl mode="both" available={ALL} onModeChange={onModeChange} onOpacityChange={vi.fn()} />);
        fireEvent.click(screen.getByTestId('template-view-both'));
        expect(onModeChange).not.toHaveBeenCalled();
    });

    it('offers only Template before any conformer', () => {
        render(<TemplateViewControl mode="template" available={['template']} onModeChange={vi.fn()} onOpacityChange={vi.fn()} />);
        expect(screen.getByTestId('template-view-template')).toBeInTheDocument();
        expect(screen.queryByTestId('template-view-peptide')).toBeNull();
        expect(screen.queryByTestId('template-view-both')).toBeNull();
    });

    it('opens the opacity slider (5-100%) and disables it in Peptide mode', () => {
        const { rerender } = render(
            <TemplateViewControl mode="both" available={ALL} onModeChange={vi.fn()} opacityPct={40} onOpacityChange={vi.fn()} />,
        );
        fireEvent.click(screen.getByTestId('template-opacity-button'));
        const slider = screen.getByRole('slider', { name: 'template opacity slider' });
        expect(slider).toHaveAttribute('aria-valuenow', '40');
        expect(slider).toHaveAttribute('aria-valuemax', '100');
        expect(slider).toHaveAttribute('aria-valuemin', '5');

        rerender(<TemplateViewControl mode="peptide" available={ALL} onModeChange={vi.fn()} opacityPct={40} onOpacityChange={vi.fn()} />);
        expect(screen.getByTestId('template-opacity-button')).toBeDisabled();
    });

    it('locks and unlocks the camera', () => {
        const onCameraLockedChange = vi.fn();
        const { rerender } = render(
            <TemplateViewControl mode="both" available={ALL} onModeChange={vi.fn()} onOpacityChange={vi.fn()}
                cameraLocked={false} onCameraLockedChange={onCameraLockedChange} />,
        );
        const button = screen.getByTestId('camera-lock-button');
        expect(button).toHaveAttribute('aria-pressed', 'false');
        fireEvent.click(button);
        expect(onCameraLockedChange).toHaveBeenCalledWith(true);

        rerender(
            <TemplateViewControl mode="both" available={ALL} onModeChange={vi.fn()} onOpacityChange={vi.fn()}
                cameraLocked onCameraLockedChange={onCameraLockedChange} />,
        );
        expect(screen.getByTestId('camera-lock-button')).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(screen.getByTestId('camera-lock-button'));
        expect(onCameraLockedChange).toHaveBeenLastCalledWith(false);
    });

    it('has no lock button without a handler', () => {
        render(<TemplateViewControl mode="both" available={ALL} onModeChange={vi.fn()} onOpacityChange={vi.fn()} />);
        expect(screen.queryByTestId('camera-lock-button')).toBeNull();
    });

    it('offers the peptide opacity (10-100%) in Both only', () => {
        const onPeptideOpacityChange = vi.fn();
        const props = { available: ALL, onModeChange: vi.fn(), opacityPct: 25, onOpacityChange: vi.fn(), onPeptideOpacityChange };
        const { rerender } = render(<TemplateViewControl mode="both" peptideOpacityPct={60} {...props} />);
        fireEvent.click(screen.getByTestId('template-opacity-button'));
        const slider = screen.getByRole('slider', { name: 'peptide opacity slider' });
        expect(slider).toHaveAttribute('aria-valuenow', '60');
        expect(slider).toHaveAttribute('aria-valuemin', '10');
        fireEvent.change(slider, { target: { value: 35 } });
        expect(onPeptideOpacityChange).toHaveBeenCalledWith(35);

        rerender(<TemplateViewControl mode="template" peptideOpacityPct={60} {...props} />);
        expect(screen.queryByRole('slider', { name: 'peptide opacity slider' })).toBeNull();
        expect(screen.getByRole('slider', { name: 'template opacity slider' })).toBeInTheDocument();
    });
});

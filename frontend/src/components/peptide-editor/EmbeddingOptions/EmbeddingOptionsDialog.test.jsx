import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';

import schema from '../../../../test/fixtures/embeddingOptionsSchema.json';
import EmbeddingOptionsDialog from './EmbeddingOptionsDialog';

function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderDialog(props = {}) {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(
        <EmbeddingOptionsDialog
            open
            onClose={onClose}
            onSave={onSave}
            schema={schema}
            settings={{}}
            templateEnabled={false}
            {...props}
        />,
    );
    return { onSave, onClose };
}

// Role queries with accessible names are slow on this large MUI form; select by id instead.
const SELECT_IDS = { preset: 'emb-opt-preset', templateMode: 'emb-opt-template-template-mode' };

function input(path) {
    return document.getElementById(`emb-opt-${path.replace(/[^a-z0-9]+/gi, '-')}`);
}

function button(text) {
    return screen.getByText(text, { selector: 'button' });
}

function select(key) {
    return document.getElementById(SELECT_IDS[key]);
}

function chooseOption(key, optionName) {
    fireEvent.mouseDown(select(key));
    fireEvent.click(within(screen.getByRole('listbox')).getByText(optionName));
}

describe('EmbeddingOptionsDialog', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it('renders the no-template form from the schema', () => {
        renderDialog();
        expect(select('preset')).toBeInTheDocument();
        expect(screen.getByTestId('emb-section-embedding')).toBeInTheDocument();
        expect(screen.getByTestId('emb-section-logging')).toBeInTheDocument();
        // Template and minimisation fields are used by no no-template mode.
        expect(screen.queryByTestId('emb-section-template')).toBeNull();
        expect(screen.queryByTestId('emb-section-minimization')).toBeNull();

        const timeout = screen.getByLabelText('Timeout');
        expect(timeout).toHaveAttribute('type', 'number');
        expect(timeout).toHaveAttribute('max', '600');
        expect(timeout).toHaveValue(null);
        expect(timeout).toHaveAttribute('placeholder', 'auto');
        expect(screen.queryByText('custom')).toBeNull();

        // Secondary-structure method: a basic field of the no-template form, default ideal segments.
        const ssMethod = document.getElementById('emb-opt-embedding-ss-method');
        expect(ssMethod).toHaveTextContent('Ideal segments');
        expect(screen.getByText('Secondary-structure method')).toBeInTheDocument();
    });

    it('hides the secondary-structure method for template jobs', () => {
        renderDialog({ templateEnabled: true });
        expect(document.getElementById('emb-opt-embedding-ss-method')).toBeNull();
    });

    it('shows template fields for the selected template mode', () => {
        renderDialog({ templateEnabled: true });
        const mode = select('templateMode');
        expect(mode).toHaveTextContent('Global restrained (B)');
        // flank_size only matters for local rebuild.
        expect(input('template.flank_size')).toBeNull();
        expect(screen.queryByText('Flank size')).toBeNull();

        chooseOption('templateMode', 'Local rebuild (A)');
        expect(input('template.flank_size')).toHaveValue(2);
        expect(input('template.n_fragment_conformers')).toHaveValue(10);
        expect(screen.getByText('custom')).toBeInTheDocument();
    });

    it('applies preset values and keeps user changes when switching preset', () => {
        renderDialog({ templateEnabled: true, settings: { template: { template_mode: 'local_rebuild' } } });
        expect(input('template.flank_size')).toHaveValue(2);

        chooseOption('preset', 'Thorough');
        expect(input('template.flank_size')).toHaveValue(3);
        expect(input('template.n_fragment_conformers')).toHaveValue(30);
        expect(select('templateMode')).toHaveTextContent('Local rebuild (A)');

        fireEvent.click(button('Reset to preset'));
        expect(select('templateMode')).toHaveTextContent('Global restrained (B)');
    });

    it('validates on the server, then saves only the changed values', async () => {
        fetch.mockResolvedValue(jsonResponse({ status: 'success', data: { mode: 'global_restrained' } }));
        const { onSave, onClose } = renderDialog({ templateEnabled: true });

        chooseOption('templateMode', 'Local rebuild (A)');
        fireEvent.change(input('template.flank_size'), { target: { value: '4' } });
        fireEvent.click(button('Save'));

        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
        expect(onSave).toHaveBeenCalledWith({ preset: 'default', template: { template_mode: 'local_rebuild', flank_size: 4 } });
        expect(onClose).toHaveBeenCalled();

        const [url, init] = fetch.mock.calls[0];
        expect(url).toContain('/api/core/molecules/embedding_options/validate');
        expect(JSON.parse(init.body)).toEqual({
            endpoint: 'generate_3d_from_template',
            embedding_options: { template: { template_mode: 'local_rebuild', flank_size: 4 } },
        });
    });

    it('blocks saving on client-side range errors', async () => {
        const { onSave } = renderDialog({ templateEnabled: true, settings: { template: { template_mode: 'local_rebuild' } } });
        fireEvent.change(input('template.flank_size'), { target: { value: '9' } });
        fireEvent.click(button('Save'));

        expect(await screen.findByText('Must be ≤ 6')).toBeInTheDocument();
        expect(fetch).not.toHaveBeenCalled();
        expect(onSave).not.toHaveBeenCalled();
    });

    it('maps server validation errors onto the fields', async () => {
        fetch.mockResolvedValue(jsonResponse({
            status: 'error',
            message: 'Invalid embedding options: template.severe_clash_factor: must be lower than template.clash_factor',
            data: { errors: [{ path: 'template.severe_clash_factor', message: 'must be lower than template.clash_factor' }] },
        }, 400));
        const { onSave } = renderDialog({ templateEnabled: true, settings: { template: { template_mode: 'local_rebuild' } } });
        fireEvent.click(button('Save'));

        await waitFor(() => expect(screen.getAllByText(/must be lower than template.clash_factor/).length).toBeGreaterThan(1));
        // The field error opened the Advanced accordion that holds it.
        expect(input('template.severe_clash_factor')).toBeVisible();
        expect(onSave).not.toHaveBeenCalled();
    });

    it('edits the attempt schedule as rows', async () => {
        fetch.mockResolvedValue(jsonResponse({ status: 'success', data: {} }));
        const { onSave } = renderDialog();
        fireEvent.click(screen.getByText('Advanced', { selector: 'p' }));
        fireEvent.click(button('Customize'));
        expect(screen.getByLabelText('Row 4 attempts')).toHaveValue(50);

        fireEvent.click(screen.getByLabelText('Remove row 4'));
        fireEvent.change(screen.getByLabelText('Row 1 attempts'), { target: { value: '5' } });
        fireEvent.click(button('Save'));

        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
        expect(onSave.mock.calls[0][0].embedding.attempt_schedule).toEqual([[1, 5], [0.9, 10], [0.8, 20]]);
    });

    it('explains when the schema is unavailable', () => {
        renderDialog({ schema: null, schemaError: 'Options schema request failed (status 404)' });
        expect(screen.getByText(/Options are unavailable/)).toBeInTheDocument();
        expect(button('Save')).toBeDisabled();
    });
});

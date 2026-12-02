import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';

import TemplateMappingSummary from './TemplateMappingSummary';
import TemplateSequence from './TemplateSequence';
import TemplateNotesDialog from '../TemplateNotesDialog';
import localFixture from '../../../../test/fixtures/mappingReportLocalRebuild.json';
import globalFixture from '../../../../test/fixtures/mappingReportGlobalRestrained.json';

const baseReport = {
    chain_id: 'A',
    anchors: 12,
    summary: { constrained: 3, unresolved: 1 },
    positions: [
        { index: 0, resid: 10, icode: '', resname: 'ALA', status: 'constrained', issues: [] },
        { index: 1, resid: 11, icode: '', resname: 'GLY', status: 'unresolved', issues: [{ code: 'unresolved', severity: 'info', message: 'free' }] },
    ],
};

describe('TemplateMappingSummary', () => {
    afterEach(() => cleanup());

    it('shows an OK marker when there is nothing to fix', () => {
        render(<TemplateMappingSummary report={baseReport} />);
        expect(screen.queryByLabelText('template mapping issues')).toBeNull();
        expect(screen.getByTestId('CheckCircleOutlineIcon')).toBeInTheDocument();
    });

    it('lists issues and masks a position on request', () => {
        const report = {
            ...baseReport,
            positions: [
                ...baseReport.positions,
                {
                    index: 2, resid: 12, icode: 'A', resname: 'HIS', status: 'constrained',
                    issues: [{ code: 'chirality_mismatch', severity: 'warning', message: 'Template HIS12A is L but the designed residue is D' }],
                },
            ],
        };
        const onMask = vi.fn();
        render(<TemplateMappingSummary report={report} onMaskPosition={onMask} />);

        const button = screen.getByLabelText('template mapping issues');
        expect(button).toHaveTextContent('1');
        fireEvent.click(button);

        expect(screen.getByText(/designed residue is D/)).toBeInTheDocument();
        expect(screen.queryByText('free')).toBeNull(); // info-level notes are not listed as issues
        fireEvent.click(screen.getByRole('button', { name: 'Mask HIS12A' }));
        expect(onMask).toHaveBeenCalledWith(2);
    });

    it('reports loading and unavailable checks', () => {
        const { rerender } = render(<TemplateMappingSummary report={null} loading />);
        expect(screen.getByRole('progressbar')).toBeInTheDocument();
        rerender(<TemplateMappingSummary report={null} error="boom" />);
        expect(screen.getByTestId('HelpOutlineIcon')).toBeInTheDocument();
    });
});

// Recorded from the local API: template 218b5179-… chain P (PTH), BILN S-V-S-E-I-Q-L-M-H-meN-L-G-dK-H.
const local = localFixture.data;
const global = globalFixture.data;

describe('TemplateMappingSummary with the rebuild plan and pre-flight (PR 12)', () => {
    afterEach(() => cleanup());

    it('local rebuild: the only position warning counts, the plan and pre-flight are listed', () => {
        render(<TemplateMappingSummary report={local.chains[0]} plan={local.rebuild_plan} preflight={local.preflight} />);
        // The chirality warning on LYS13 only; the geometry conflict is informational in mode A (Q24).
        const button = screen.getByLabelText('template mapping issues');
        expect(button).toHaveTextContent('1');
        fireEvent.click(button);

        const plan = screen.getByTestId('mapping-plan');
        expect(plan).toHaveTextContent('3D generation: local rebuild (A)');
        expect(plan).toHaveTextContent('keep 11 · rebuild side chain 1 · rebuild 2 · unmapped 0 (21% rebuilt)');
        expect(plan).toHaveTextContent('Fragment F1: M8–H14, rebuilds meN10, dK13, H14');

        const pre = screen.getByTestId('mapping-preflight');
        expect(pre).toHaveTextContent('A:VAL2:CA – A:SER3:N: 2.424 Å');
        expect(pre).toHaveTextContent('9 H-bond and 13 bond length conflict(s)');
        expect(screen.queryByText(/A:SER3:O – A:LEU7:N/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Show' }));
        expect(screen.getByText(/A:SER3:O – A:LEU7:N/)).toBeInTheDocument();
    });

    it('global restrained: geometry conflicts warn and the plan says what local rebuild would do', () => {
        render(<TemplateMappingSummary report={global.chains[0]} plan={global.rebuild_plan} preflight={global.preflight} />);
        const button = screen.getByLabelText('template mapping issues');
        expect(button).toHaveTextContent('2'); // chirality warning + 1 geometry conflict
        fireEvent.click(button);
        expect(screen.getByTestId('mapping-plan')).toHaveTextContent('global restrained (B) (requested in the 3D options)');
        expect(screen.getByTestId('mapping-plan')).toHaveTextContent('Local rebuild would: keep 11');
        expect(screen.queryByText(/Fragment F1/)).toBeNull();
    });

    it('opens the plan from the OK marker, and counts blocking plan errors', () => {
        const clean = { ...local.chains[0], positions: local.chains[0].positions.map((p) => ({ ...p, issues: [] })) };
        const { rerender } = render(<TemplateMappingSummary report={clean} plan={local.rebuild_plan} preflight={local.preflight} />);
        expect(screen.queryByLabelText('template mapping issues')).toBeNull();
        fireEvent.click(screen.getByLabelText('template mapping details'));
        expect(screen.getByTestId('mapping-plan')).toBeInTheDocument();

        const blocked = {
            ...local.rebuild_plan,
            blocking: true,
            errors: [{ code: 'crosslink_incompatible_with_template', severity: 'error', message: 'Crosslink is not in the template' }],
        };
        rerender(<TemplateMappingSummary report={clean} plan={blocked} preflight={local.preflight} />);
        const issues = screen.getByLabelText('template mapping issues');
        expect(issues).toHaveTextContent('1');
        expect(within(issues).getByTestId('ErrorOutlineIcon')).toBeInTheDocument();
    });
});

describe('TemplateSequence rebuild plan markers (PR 12)', () => {
    afterEach(() => cleanup());

    const residues = local.chains[0].positions.map((p) => ({ code: p.resname, resid: p.resid, icode: p.icode, observed: true }));
    const mapping = (data) => ({
        enabled: true, chainId: 'P', start: 1, end: 14, offset: 0, manualMasks: [],
        templateResidues: residues, report: data.chains[0], rebuildPlan: data.rebuild_plan, preflight: data.preflight,
    });

    it('marks the residues local rebuild changes', async () => {
        render(<TemplateSequence mapping={mapping(local)} hasScaffoldTemplate maxResidueCount={14} sequenceIndex={0} />);
        const markers = screen.getAllByTestId('plan-action-marker');
        expect(markers.map((m) => m.getAttribute('data-action'))).toEqual(['rebuild_full', 'rebuild_full', 'rebuild_sidechain']);
        expect(markers.map((m) => m.getAttribute('aria-label'))).toEqual(['rebuild', 'rebuild', 'rebuild side chain']);

        // The cell tooltip carries the action and its reasons.
        fireEvent.mouseOver(markers[1].previousElementSibling);
        expect(await screen.findByText(/Local rebuild: dK13 fully rebuilt \(D\/L change\)/, {}, { timeout: 2000 })).toBeInTheDocument();
    });

    it('shows no marker when the job runs global restrained', () => {
        render(<TemplateSequence mapping={mapping(global)} hasScaffoldTemplate maxResidueCount={14} sequenceIndex={0} />);
        expect(screen.queryAllByTestId('plan-action-marker')).toHaveLength(0);
    });
});

describe('TemplateNotesDialog', () => {
    afterEach(() => cleanup());

    it('renders string and structured notes with custom actions', () => {
        render(
            <TemplateNotesDialog
                open
                title="Template report"
                items={['Chain A: 2 unresolved residue(s)', { severity: 'info', message: 'Converted from mmCIF' }]}
                actions={<button type="button">Mask and generate</button>}
            />,
        );
        expect(screen.getByText('Template report')).toBeInTheDocument();
        expect(screen.getByText('Chain A: 2 unresolved residue(s)')).toBeInTheDocument();
        expect(screen.getByText('Converted from mmCIF')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Mask and generate' })).toBeInTheDocument();
    });
});

import { describe, it, expect } from 'vitest';

import localFixture from '../../../test/fixtures/mappingReportLocalRebuild.json';
import globalFixture from '../../../test/fixtures/mappingReportGlobalRestrained.json';
import {
    planIsLocalRebuild,
    planResiduesByIndex,
    planSummary,
    preflightSummary,
    residueActionText,
} from '../rebuildPlan';

// Recorded from the local API: template 218b5179-… chain P (PTH), BILN S-V-S-E-I-Q-L-M-H-meN-L-G-dK-H.
const localPlan = localFixture.data.rebuild_plan;
const globalPlan = globalFixture.data.rebuild_plan;
const preflight = localFixture.data.preflight;

describe('rebuild plan helpers', () => {
    it('indexes the plan residues of a chain by designed position', () => {
        const byIndex = planResiduesByIndex(localPlan, 0);
        expect(byIndex.size).toBe(14);
        expect(byIndex.get(9)).toMatchObject({ label: 'meN10', action: 'rebuild_full', reasons: ['n_methylation_change'] });
        expect(byIndex.get(12)).toMatchObject({ label: 'dK13', action: 'rebuild_full' });
        expect(byIndex.get(13)).toMatchObject({ label: 'H14', action: 'rebuild_sidechain' });
        expect(planResiduesByIndex(localPlan, 1).size).toBe(0);
        expect(planResiduesByIndex(null, 0).size).toBe(0);
    });

    it('describes a residue action with its reasons and details', () => {
        const byIndex = planResiduesByIndex(localPlan, 0);
        expect(residueActionText(byIndex.get(12))).toBe('Local rebuild: dK13 fully rebuilt (D/L change).');
        expect(residueActionText(byIndex.get(13)))
            .toBe('Local rebuild: H14 side chain rebuilt (backbone kept) (atoms missing in the template). No template coordinates for OXT.');
        expect(residueActionText(byIndex.get(0))).toBe('Local rebuild: S1 kept from the template.');
        expect(residueActionText({
            label: 'F3', action: 'rebuild_sidechain', reasons: ['stereo_changed'],
            details: { geometry_issues: [{ code: 'stereo_mismatch', atom: 'CB' }] },
        })).toBe('Local rebuild: F3 side chain rebuilt (backbone kept) (stereocentre differs from the template). Geometry: CB stereo.');
    });

    it('summarises a local rebuild plan', () => {
        expect(planIsLocalRebuild(localPlan)).toBe(true);
        const info = planSummary(localPlan);
        expect(info.modeLine).toBe('3D generation: local rebuild (A)');
        expect(info.countsLine).toBe('keep 11 · rebuild side chain 1 · rebuild 2 · unmapped 0');
        expect(info.rebuildPercent).toBe(21);
        expect(info.fragments).toEqual([{ id: 'F1', range: 'M8–H14', targets: ['meN10', 'dK13', 'H14'], caps: 0 }]);
        expect(info.errors).toBe(0);
    });

    it('summarises a plan routed to global restrained, and blocking errors', () => {
        expect(planIsLocalRebuild(globalPlan)).toBe(false);
        const info = planSummary(globalPlan);
        expect(info.modeLine).toBe('3D generation: global restrained (B) (requested in the 3D options)');
        expect(info.countsLine).toMatch(/^Local rebuild would: keep 11/);
        expect(info.fragments).toEqual([]);

        const routed = planSummary({ ...localPlan, mode: 'global_restrained', route_reasons: ['rebuild_fraction_above_max'] });
        expect(routed.modeLine).toBe('3D generation: global restrained (B) instead of local rebuild (A) (too many residues to rebuild)');

        const blocked = planSummary({
            ...localPlan,
            blocking: true,
            errors: [{ code: 'crosslink_incompatible_with_template', severity: 'error', message: 'Crosslink C2:SG–C9:SG is not in the template' }],
        });
        expect(blocked.errors).toBe(1);
        expect(blocked.notes).toEqual([{ severity: 'error', message: 'Crosslink C2:SG–C9:SG is not in the template' }]);
        expect(planSummary(null)).toBeNull();
    });

    it('keeps only geometry conflicts and forced-trans cis bonds as mode B warnings (Q24)', () => {
        const b = preflightSummary(preflight, { modeB: true });
        expect(b.counts).toEqual({ geometry: 1, hbond: 9, bond_length: 13 });
        expect(b.total).toBe(23);
        expect(b.warnings).toBe(1);
        expect(b.notes[0].message).toBe(
            "Template distance outside the molecule's limits: A:VAL2:CA – A:SER3:N: 2.424 Å, allowed 2.479–2.559 Å (off by 0.054 Å).",
        );
        expect(b.expectedLine).toBe('9 H-bond and 13 bond length conflict(s): expected with an experimental template, handled by the template bounds.');
        expect(b.expectedConflicts).toHaveLength(22);

        // Local rebuild: listed for information only.
        const a = preflightSummary(preflight, { modeB: false });
        expect(a.warnings).toBe(0);
        expect(a.notes.map((n) => n.severity)).toEqual(['info']);

        const cis = preflightSummary({
            conflicts: [], cis_bonds: [{ residue: 'A:PRO7', omega_deg: 3.2 }],
            force_trans_amides: true, cis_template_vs_forced_trans: true,
        });
        expect(cis.warnings).toBe(1);
        expect(cis.notes[0].message).toBe('Cis peptide bond(s) in the template, but trans amides are forced: A:PRO7 (ω 3.2°).');
        const kept = preflightSummary({ conflicts: [], cis_bonds: [{ residue: 'A:PRO7', omega_deg: 3.2 }], force_trans_amides: false });
        expect(kept.warnings).toBe(0);
        expect(preflightSummary(null)).toBeNull();
    });
});

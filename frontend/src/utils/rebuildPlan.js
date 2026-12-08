// Rebuild plan and pre-flight of the template mapping report: pure helpers for the mapping summary
// and the template sequence cells.
//
// POST /api/core/molecules/template_mapping_report returns, next to the per-chain positions:
//   rebuild_plan: { mode, requested_mode, route_reasons, blocking, errors, warnings, counts, fragments,
//                   residues: [{chain, index, label, action, reasons, details, slot_status, template}] }
//   preflight:    { conflicts: [{label_i, label_j, distance, lower, upper, violation, kind}], cis_bonds,
//                   force_trans_amides, cis_template_vs_forced_trans, n_*_conflicts, ... }
// The plan's residue `chain` is the BILN chain index (seq_idx) and `index` the position in that chain,
// i.e. the template cell index (template slot = index - offset).

import { MODE_LABELS } from './embeddingOptions';

export const ACTION_LABELS = {
    keep: 'kept from the template',
    rebuild_sidechain: 'side chain rebuilt (backbone kept)',
    rebuild_full: 'fully rebuilt',
    unmapped: 'not mapped (rebuilt freely)',
};

export const ACTION_SHORT_LABELS = {
    keep: 'keep',
    rebuild_sidechain: 'rebuild side chain',
    rebuild_full: 'rebuild',
    unmapped: 'unmapped',
};

// Theme palette key of each action marker (keep has no marker).
export const ACTION_COLORS = {
    rebuild_sidechain: 'info',
    rebuild_full: 'secondary',
    unmapped: 'grey',
};

export const REASON_LABELS = {
    missing_atoms: 'atoms missing in the template',
    extra_template_atoms: 'the template residue has extra atoms',
    sidechain_changed: 'different side chain',
    stereo_changed: 'stereocentre differs from the template',
    geometry_changed: 'template geometry does not fit (planarity/hybridisation)',
    backbone_type_change: 'different backbone type',
    chirality_change: 'D/L change',
    proline_change: 'proline ↔ non-proline change',
    n_methylation_change: 'N-methylation change',
    not_amino_acid: 'non-amino-acid monomer',
    partial_backbone: 'template backbone incomplete',
    masked: 'masked',
    unresolved: 'unresolved in the template',
    unconstrained: 'no usable template coordinates',
    outside_mapping: 'outside the mapped range',
    no_chain_mapping: 'chain not mapped',
};

export const ROUTE_REASON_LABELS = {
    requested: 'requested in the 3D options',
    rebuild_fraction_above_max: 'too many residues to rebuild',
    unmapped_chain: 'a chain has no template residue',
};

export const CONFLICT_KIND_LABELS = {
    geometry: 'geometry',
    hbond: 'H-bond',
    bond_length: 'bond length',
};

export function reasonLabel(code) {
    return REASON_LABELS[code] || String(code).replace(/_/g, ' ');
}

export function routeReasonLabel(code) {
    return ROUTE_REASON_LABELS[code] || String(code).replace(/_/g, ' ');
}

/** True when the job will follow the plan's residue actions (local rebuild, mode A). */
export function planIsLocalRebuild(plan) {
    return plan?.mode === 'local_rebuild';
}

/** Plan residues of one designed chain, keyed by their index in the chain. */
export function planResiduesByIndex(plan, seqIdx) {
    const out = new Map();
    for (const r of (Array.isArray(plan?.residues) ? plan.residues : [])) {
        if (Number(r?.chain) === Number(seqIdx)) out.set(Number(r.index), r);
    }
    return out;
}

/** One-line tooltip text of a residue's action, with its reasons and details. */
export function residueActionText(res) {
    if (!res?.action) return '';
    const parts = [`Local rebuild: ${res.label ? `${res.label} ` : ''}${ACTION_LABELS[res.action] || res.action}`];
    const reasons = (res.reasons || []).map(reasonLabel);
    if (reasons.length) parts[0] += ` (${reasons.join(', ')})`;
    const missing = res.details?.atoms_without_template;
    if (Array.isArray(missing) && missing.length) parts.push(`No template coordinates for ${missing.join(', ')}.`);
    const issues = res.details?.geometry_issues;
    if (Array.isArray(issues) && issues.length) {
        const kind = { stereo_mismatch: 'stereo', hybridization_mismatch: 'hybridisation' };
        parts.push(`Geometry: ${issues.map((i) => [i.atom, kind[i.code] || i.code].filter(Boolean).join(' ')).join(', ')}.`);
    }
    return `${parts[0]}.${parts.length > 1 ? ` ${parts.slice(1).join(' ')}` : ''}`;
}

function fragmentRange(f) {
    const res = Array.isArray(f?.residues) ? f.residues : [];
    if (!res.length) return '';
    return res.length > 1 ? `${res[0]}–${res[res.length - 1]}` : res[0];
}

/**
 * Display model of the plan: mode line, counts, fragments and notes.
 * `notes` use the TemplateNotesList shape ({severity, message}); blocking errors keep severity "error".
 */
export function planSummary(plan) {
    if (!plan) return null;
    const local = planIsLocalRebuild(plan);
    const c = plan.counts || {};
    const routeReasons = (plan.route_reasons || []).map(routeReasonLabel);
    const modeLabel = MODE_LABELS[plan.mode] || plan.mode;
    let modeLine = `3D generation: ${modeLabel}`;
    if (!local && plan.requested_mode === 'local_rebuild') {
        modeLine += ` instead of ${MODE_LABELS.local_rebuild}`;
    }
    if (routeReasons.length) modeLine += ` (${routeReasons.join('; ')})`;

    const countsLine = [
        `keep ${c.keep ?? 0}`,
        `rebuild side chain ${c.rebuild_sidechain ?? 0}`,
        `rebuild ${c.rebuild_full ?? 0}`,
        `unmapped ${c.unmapped ?? 0}`,
    ].join(' · ');
    const fragments = (Array.isArray(plan.fragments) ? plan.fragments : []).map((f) => ({
        id: f.fragment_id,
        range: fragmentRange(f),
        targets: Array.isArray(f.targets) ? f.targets : [],
        caps: Array.isArray(f.synthetic_caps) ? f.synthetic_caps.length : 0,
    }));
    const notes = [
        ...(plan.errors || []).map((e) => ({ severity: 'error', message: e.message || e.code })),
        ...(plan.warnings || []).map((w) => ({ severity: w.severity === 'info' ? 'info' : 'warning', message: w.message || w.code })),
    ];
    const fraction = Number(plan.rebuild_fraction);
    return {
        local,
        modeLine,
        countsLine: local ? countsLine : `Local rebuild would: ${countsLine}`,
        rebuildPercent: Number.isFinite(fraction) ? Math.round(fraction * 100) : null,
        fragments: local ? fragments : [],
        notes,
        errors: local ? notes.filter((n) => n.severity === 'error').length : 0,
    };
}

function formatUpper(upper) {
    return Number(upper) >= 1000 ? '∞' : upper;
}

export function conflictText(c) {
    return `${c.label_i ?? c.i} – ${c.label_j ?? c.j}: ${c.distance} Å, allowed ${c.lower}–${formatUpper(c.upper)} Å`
        + `${c.violation != null ? ` (off by ${c.violation} Å)` : ''}`;
}

/**
 * Display model of the pre-flight check (decision Q24): only `geometry` conflicts and cis bonds that
 * will be forced trans are warnings, and only when the job runs global restrained (mode B).
 * `bond_length` and `hbond` conflicts are expected with experimental templates and stay informational.
 */
export function preflightSummary(preflight, { modeB = true } = {}) {
    if (!preflight) return null;
    const conflicts = Array.isArray(preflight.conflicts) ? preflight.conflicts : [];
    const byKind = { geometry: [], hbond: [], bond_length: [] };
    for (const c of conflicts) (byKind[c.kind] || (byKind[c.kind] = [])).push(c);
    const count = (kind, key) => (preflight[key] ?? byKind[kind]?.length ?? 0);
    const counts = {
        geometry: count('geometry', 'n_geometry_conflicts'),
        hbond: count('hbond', 'n_hbond_conflicts'),
        bond_length: count('bond_length', 'n_bond_length_conflicts'),
    };
    const cis = Array.isArray(preflight.cis_bonds) ? preflight.cis_bonds : [];
    const forcedTrans = !!preflight.cis_template_vs_forced_trans;
    const severity = modeB ? 'warning' : 'info';

    const notes = [];
    for (const c of byKind.geometry) {
        notes.push({ severity, message: `Template distance outside the molecule's limits: ${conflictText(c)}.` });
    }
    if (cis.length) {
        const list = cis.map((b) => `${b.residue}${b.omega_deg != null ? ` (ω ${b.omega_deg}°)` : ''}`).join(', ');
        notes.push({
            severity: forcedTrans ? severity : 'info',
            message: forcedTrans
                ? `Cis peptide bond(s) in the template, but trans amides are forced: ${list}.`
                : `Cis peptide bond(s) in the template, kept: ${list}.`,
        });
    }
    const expected = [
        counts.hbond ? `${counts.hbond} H-bond` : null,
        counts.bond_length ? `${counts.bond_length} bond length` : null,
    ].filter(Boolean);
    return {
        counts,
        total: preflight.n_conflicts ?? conflicts.length,
        notes,
        warnings: notes.filter((n) => n.severity === 'warning').length,
        expectedLine: expected.length
            ? `${expected.join(' and ')} conflict(s): expected with an experimental template, handled by the template bounds.`
            : '',
        expectedConflicts: [...byKind.hbond, ...byKind.bond_length],
        forceTransAmides: preflight.force_trans_amides,
    };
}

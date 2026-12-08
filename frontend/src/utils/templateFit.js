/**
 * Per-residue fit of the conformer on its template (`result_ref.template_fit`, pypept-api
 * `app/lib/embedding/template_fit.py`): helpers for the 3D colouring, the summary and the hover line.
 *
 * Residues are addressed by their position in the delivered PDB (`residues[].pdb`: chain,
 * resnum, icode), i.e. Mol* `auth_asym_id` / `auth_seq_id` / `pdbx_PDB_ins_code`.
 */

// Decision Q5: green < 0.5 Å, yellow < 1.5 Å, red otherwise.
export const FIT_BIN_COLORS = { good: 0x2e9d4f, fair: 0xe6b400, poor: 0xd64541 };
export const FIT_UNMEASURED_COLOR = 0xb0b0b0;
export const FIT_TEMPLATE_COLOR = 0x9a9a9a;
export const FIT_BIN_LABELS = { good: '< 0.5 Å', fair: '0.5–1.5 Å', poor: '≥ 1.5 Å' };

// Comparison drawing (view Both with a fit): the mapped template residues as opaque dark-slate
// sticks, the conformer as thin licorice so the template stays visible where the two overlap.
// sizeAspectRatio 1 makes atoms and bonds the same radius (licorice).
export const FIT_TEMPLATE_STICK_COLOR = 0x37474f;
export const FIT_TEMPLATE_STICKS = { sizeFactor: 0.05, sizeAspectRatio: 1 };
export const FIT_PEPTIDE_STICKS = { sizeFactor: 0.07, sizeAspectRatio: 1 };
export const FIT_EMPHASIS_STICKS = { sizeFactor: 0.09, sizeAspectRatio: 1 };

function unitAlpha(value, fallback = 1) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

/**
 * Representation parameters of the conformer in the comparison.
 *
 * - `alphaByRep`: for every representation in `reps`, the user's alpha (opaque by default)
 *   multiplied by `peptideOpacity` (view Both);
 * - `typeParamsByRep`: thin licorice for ball-and-stick when the fit is shown, else null.
 */
export function fitPeptideRepParams({ reps = [], alphaByRep = {}, peptideOpacity = 1, showFit = false } = {}) {
    const scale = unitAlpha(peptideOpacity);
    const alpha = { ...(alphaByRep || {}) };
    for (const rep of reps || []) alpha[rep] = unitAlpha(alpha[rep]) * scale;
    return { alphaByRep: alpha, typeParamsByRep: showFit ? { 'ball-and-stick': FIT_PEPTIDE_STICKS } : null };
}

export function readTemplateFit(resultRef) {
    const fit = resultRef?.template_fit;
    return fit && typeof fit === 'object' && Array.isArray(fit.residues) ? fit : null;
}

export function fitResidueKey(chain, resnum, icode) {
    return `${String(chain ?? '').trim()}:${Number(resnum)}${String(icode ?? '').trim()}`;
}

function keyOf(residue) {
    const pdb = residue?.pdb;
    if (!pdb || pdb.resnum == null) return null;
    return fitResidueKey(pdb.chain, pdb.resnum, pdb.icode);
}

/** Map residue key -> residue entry (residues without a PDB address are left out). */
export function fitResidueIndex(fit) {
    const index = new Map();
    for (const r of fit?.residues || []) {
        const key = keyOf(r);
        if (key) index.set(key, r);
    }
    return index;
}

/** `[key, colour]` for every measured residue (input of the Mol* fit colour theme). */
export function fitColorEntries(fit) {
    const out = [];
    for (const r of fit?.residues || []) {
        const key = keyOf(r);
        const color = FIT_BIN_COLORS[r?.bin];
        if (key && color != null) out.push([key, color]);
    }
    return out;
}

/** Rebuilt or edited residues, emphasised in the viewer: `{ key, chain, resnum, icode, label }`. */
export function fitEmphasisResidues(fit) {
    const out = [];
    for (const r of fit?.residues || []) {
        const key = keyOf(r);
        if (!key || !(r.rebuilt || r.edited)) continue;
        out.push({ key, chain: r.pdb.chain, resnum: r.pdb.resnum, icode: r.pdb.icode || '', label: r.label });
    }
    return out;
}

export function formatAngstrom(value) {
    const n = Number(value);
    if (value == null || !Number.isFinite(n)) return '–';
    return `${n.toFixed(2)} Å`;
}

/**
 * Global numbers and the rebuilt/edited residues (worst first) for the toolbar summary.
 */
export function fitSummary(fit) {
    const residues = fit?.residues || [];
    const bins = { good: 0, fair: 0, poor: 0 };
    for (const r of residues) if (r?.bin in bins) bins[r.bin] += 1;
    const focus = residues
        .filter((r) => (r.rebuilt || r.edited) && r.deviation != null)
        .sort((a, b) => b.deviation - a.deviation)
        .map((r) => ({
            label: r.label,
            template: r.template,
            bin: r.bin,
            deviation: formatAngstrom(r.deviation),
            edited: !!r.edited,
            rebuilt: !!r.rebuilt,
            pdb: r.pdb,
        }));
    return {
        pipelineMode: fit?.pipeline_mode ?? null,
        backbone: formatAngstrom(fit?.backbone?.rmsd),
        sideChain: formatAngstrom(fit?.side_chain?.rmsd),
        bins,
        focus,
    };
}

/** One line for the residue under the mouse. */
export function fitHoverLine(residue) {
    if (!residue) return '';
    const head = residue.template ? `${residue.label} on ${residue.template}` : residue.label;
    if (residue.action === 'unmapped' || (!residue.backbone && !residue.side_chain)) {
        return `${residue.label} · not on the template`;
    }
    const parts = [head, `backbone ${formatAngstrom(residue.backbone?.rmsd)}`];
    if (residue.side_chain) {
        const worst = residue.worst_atom
            ? ` (worst ${residue.worst_atom.name} ${formatAngstrom(residue.worst_atom.distance)})`
            : '';
        parts.push(`side chain ${formatAngstrom(residue.side_chain.rmsd)}${worst}`);
    } else if (residue.edited) {
        parts.push('side chain not compared (edited)');
    }
    const flags = [residue.edited && 'edited', residue.rebuilt && 'rebuilt'].filter(Boolean);
    if (flags.length) parts.push(flags.join(', '));
    return parts.join(' · ');
}

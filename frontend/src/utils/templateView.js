/**
 * Template view of the 3D viewer (Peptide / Both / Template, decision Q3).
 */

export const TEMPLATE_VIEW_MODES = ['peptide', 'both', 'template'];
export const TEMPLATE_VIEW_STORAGE_KEY = 'pp-editor:molstar-template-view:v1';
// Old "Template overlay" switch (true/false); off becomes Peptide.
export const LEGACY_TEMPLATE_OVERLAY_STORAGE_KEY = 'pp-editor:molstar-template-overlay:v1';

export const TEMPLATE_OPACITY_MIN = 5;
export const TEMPLATE_OPACITY_MAX = 100;
export const TEMPLATE_OPACITY_DEFAULT = 25;

// Conformer opacity in the Both view (on top of the per-representation opacity).
export const PEPTIDE_OPACITY_STORAGE_KEY = 'pp-editor:molstar-peptide-opacity-both:v2';
export const PEPTIDE_OPACITY_MIN = 10;
export const PEPTIDE_OPACITY_MAX = 100;
export const PEPTIDE_OPACITY_DEFAULT = 50;

export function clampPeptideOpacityPct(value) {
    const n = Number(value);
    if (value == null || value === '' || !Number.isFinite(n)) return PEPTIDE_OPACITY_DEFAULT;
    return Math.min(PEPTIDE_OPACITY_MAX, Math.max(PEPTIDE_OPACITY_MIN, Math.round(n)));
}

/**
 * Saved mode, or null for automatic (Both once a conformer exists).
 * Falls back to the old overlay switch: 'false' -> 'peptide'.
 */
export function readStoredTemplateView(storage) {
    try {
        const raw = storage?.getItem?.(TEMPLATE_VIEW_STORAGE_KEY);
        if (raw != null) {
            const v = String(raw).trim().toLowerCase();
            return TEMPLATE_VIEW_MODES.includes(v) ? v : null;
        }
        const legacy = storage?.getItem?.(LEGACY_TEMPLATE_OVERLAY_STORAGE_KEY);
        if (legacy != null && String(legacy).trim().toLowerCase() === 'false') return 'peptide';
        return null;
    } catch {
        return null;
    }
}

export function clampTemplateOpacityPct(value) {
    const n = Number(value);
    if (value == null || value === '' || !Number.isFinite(n)) return TEMPLATE_OPACITY_DEFAULT;
    return Math.min(TEMPLATE_OPACITY_MAX, Math.max(TEMPLATE_OPACITY_MIN, Math.round(n)));
}

/**
 * What the viewer draws for a requested mode.
 *
 * - No template (or not in template mode): peptide only, no control (`available` empty).
 * - Template but no conformer yet: Template only.
 * - Otherwise the requested mode, Both by default.
 *
 * @returns {{ mode: string, available: string[], showTemplate: boolean, showPeptide: boolean }}
 */
export function resolveTemplateView({ mode = null, hasTemplate = false, isTemplateMode = false, hasConformer = false } = {}) {
    if (!hasTemplate || !isTemplateMode) {
        return { mode: 'peptide', available: [], showTemplate: false, showPeptide: true };
    }
    if (!hasConformer) {
        return { mode: 'template', available: ['template'], showTemplate: true, showPeptide: false };
    }
    const effective = TEMPLATE_VIEW_MODES.includes(mode) ? mode : 'both';
    return {
        mode: effective,
        available: [...TEMPLATE_VIEW_MODES],
        showTemplate: effective !== 'peptide',
        showPeptide: effective !== 'template',
    };
}

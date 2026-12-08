/**
 * Protonation and hydrogen settings of the editor: request parameters, the signature used by
 * the "3D is stale" check, and restoring them from a resumed job.
 *
 * - Protonation (`is_protonated`, at `ph_value`) is global: 2D depiction, 1D exports and 3D.
 * - Hydrogens (`no_hydrogens = !hydrogens`) only changes the 3D output; the backend always adds
 *   hydrogens for embedding and strips them from the result when asked.
 */

export const PROTONATION_STORAGE_KEY = 'pp-editor:protonation:v1';
export const HYDROGENS_STORAGE_KEY = 'pp-editor:hydrogens-3d:v1';

export const DEFAULT_IS_PROTONATED = true;
export const DEFAULT_HYDROGENS = true;

/** `true`/`false`, `'true'`/`'false'`, `'1'`/`'0'` → boolean; anything else → `fallback`. */
export function parseBooleanSetting(value, fallback) {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
        const v = value.trim().toLowerCase();
        if (v === 'true' || v === '1') return true;
        if (v === 'false' || v === '0') return false;
    }
    return fallback;
}

/** Query parameters of the 3D endpoints. */
export function buildHydrogenRequestParams({ isProtonated, hydrogens, phValue }) {
    return {
        no_hydrogens: !hydrogens,
        is_protonated: !!isProtonated,
        ph_value: phValue,
    };
}

/** Signature of the inputs that change the chemistry of the 3D output. The pH counts only when protonating. */
export function hydrogenSignature({ isProtonated, hydrogens, phValue }) {
    const protonation = isProtonated ? `pH${Number(phValue).toFixed(1)}` : 'neutral';
    return `${protonation}|${hydrogens ? 'H' : 'noH'}`;
}

/**
 * True when a conformer was generated and the current inputs differ from the ones it was
 * generated with. `last` and `current` are `{ biln, ss, hydrogens }`, where `hydrogens` is a
 * `hydrogenSignature`.
 */
export function isGenerationStale(last, current) {
    if (!last || last.biln == null || !current?.biln) return false;
    return last.biln !== current.biln
        || last.ss !== current.ss
        || last.hydrogens !== current.hydrogens;
}

/**
 * Settings of a resumed job from its query parameters (strings) or payload (booleans). Keys
 * missing from the job are left out, so the caller keeps its current value.
 */
export function hydrogenSettingsFromRequestParams(params) {
    const out = {};
    if (!params || typeof params !== 'object') return out;
    const isProtonated = parseBooleanSetting(params.is_protonated, null);
    if (isProtonated != null) out.isProtonated = isProtonated;
    const noHydrogens = parseBooleanSetting(params.no_hydrogens, null);
    if (noHydrogens != null) out.hydrogens = !noHydrogens;
    if (params.ph_value != null && params.ph_value !== '' && Number.isFinite(Number(params.ph_value))) {
        out.phValue = Number(params.ph_value);
    }
    return out;
}

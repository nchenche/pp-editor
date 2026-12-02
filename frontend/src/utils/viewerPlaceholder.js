/**
 * Decide what to draw over the 3D viewer when no conformer is shown.
 *
 * - 'blocking': opaque "Click Generate 3D" layer (nothing at all to show).
 * - 'caption':  small non-blocking hint; a template is the only structure and must stay visible.
 * - 'none':     no overlay (conformer shown, loading, error, or last view kept after a cancel).
 */
export function getViewerPlaceholder({
    loading = false,
    hasStructure = false,
    hasError = false,
    jobCanceled = false,
    hadStructure = false,
    templateShown = false,
} = {}) {
    if (loading || hasStructure || hasError) return 'none';
    if (jobCanceled && hadStructure) return 'none';
    return templateShown ? 'caption' : 'blocking';
}

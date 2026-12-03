/**
 * Camera framing of a newly loaded conformer (3D viewer).
 *
 * The decision compares the conformer's bounding sphere with what the camera showed before the
 * load (`view`: the sphere around the camera target that fits the viewport). Mol*'s own automatic
 * reset is suspended during the swap, so this decision alone moves the camera.
 *
 * - Nothing framed yet: frame.
 * - Camera unlocked: frame unless the conformer is fully in view and not tiny in it.
 * - Camera locked: keep the view unless the conformer would be out of sight (centre outside the
 *   view, or a speck), so a locked camera never shows an empty viewer.
 */

// Unlocked: a conformer smaller than this fraction of the view radius is re-framed.
export const UNLOCKED_MIN_FRACTION = 0.2;
// Locked: below this fraction the conformer is a speck and is re-framed anyway.
export const LOCKED_MIN_FRACTION = 0.03;
// Margin around the conformer when framing (Å).
export const FRAME_EXTRA_RADIUS = 3;
export const FRAME_DURATION_MS = 250;

function distance(a, b) {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    const dz = a[2] - b[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function hasVec3(obj, key) {
    const v = obj?.[key];
    return (Array.isArray(v) || ArrayBuffer.isView(v)) && v.length >= 3;
}

/**
 * @param {{ view: ?{target: number[], radius: number}, sphere: ?{center: number[], radius: number}, locked: boolean }} args
 * @returns {{ frame: boolean, reason: string }}
 */
export function conformerFramingDecision({ view, sphere, locked = false } = {}) {
    if (!hasVec3(sphere, 'center') || !(sphere.radius > 0)) return { frame: false, reason: 'no_conformer' };
    if (!hasVec3(view, 'target') || !(view.radius > 0)) return { frame: true, reason: 'no_view' };
    const d = distance(sphere.center, view.target);
    const fraction = sphere.radius / view.radius;
    if (locked) {
        if (d > view.radius) return { frame: true, reason: 'out_of_view' };
        if (fraction < LOCKED_MIN_FRACTION) return { frame: true, reason: 'too_small' };
        return { frame: false, reason: 'locked' };
    }
    if (d + sphere.radius > view.radius) return { frame: true, reason: 'not_fully_visible' };
    if (fraction < UNLOCKED_MIN_FRACTION) return { frame: true, reason: 'too_small' };
    return { frame: false, reason: 'visible' };
}

/**
 * What the Mol* camera shows: its target and the radius of the sphere that fits the viewport at
 * the current camera distance (mouse zoom changes the distance, not `state.radius`).
 * Null when nothing has been framed yet.
 */
export function cameraView(camera) {
    try {
        const s = camera?.state;
        if (!s || !(s.radiusMax > 0)) return null;
        const unit = camera.getTargetDistance(1);
        const dist = distance(s.position, s.target);
        if (!(unit > 0) || !(dist > 0)) return null;
        return { target: [s.target[0], s.target[1], s.target[2]], radius: dist / unit };
    } catch {
        return null;
    }
}

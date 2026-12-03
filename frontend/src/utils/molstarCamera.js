/**
 * Camera ownership of the 3D viewer: Mol*'s automatic camera reset is turned off for good, so only
 * an explicit move changes the view (conformer framing, template focus, the user's reset button).
 *
 * Mol* resets the camera on its own after some scene commits (empty scene, or an object outside the
 * previous bounds); a representation toggle or an opacity change (representations removed and
 * re-added) then re-frames the whole scene and the user's view is lost.
 *
 * Without the automatic reset Mol* no longer updates `radiusMax` (zoom-out limit, far clipping) on
 * commits: it is grown here to the scene radius, never shrunk (shrinking would clamp the camera
 * radius, i.e. zoom). Explicit focus moves set it exactly.
 */
export function ownCameraFraming(canvas3d) {
    if (!canvas3d?.setProps || !canvas3d?.commited?.subscribe) return () => {};
    canvas3d.setProps({ camera: { manualReset: true } });
    const sync = () => {
        try {
            const factor = Number(canvas3d.props?.sceneRadiusFactor) || 1;
            const sceneRadius = (Number(canvas3d.boundingSphere?.radius) || 0) * factor;
            if (sceneRadius > (Number(canvas3d.camera?.state?.radiusMax) || 0)) {
                canvas3d.camera.setState({ radiusMax: sceneRadius }, 0);
            }
        } catch {
            // ignore
        }
    };
    const sub = canvas3d.commited.subscribe(sync);
    return () => sub?.unsubscribe?.();
}

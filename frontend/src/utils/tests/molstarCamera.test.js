import { describe, it, expect, vi } from 'vitest';

import { ownCameraFraming } from '../molstarCamera';

function fakeCanvas({ sceneRadius, radiusMax }) {
    const listeners = [];
    const canvas = {
        props: { sceneRadiusFactor: 1 },
        boundingSphere: { radius: sceneRadius },
        camera: { state: { radiusMax }, setState: vi.fn((s) => Object.assign(canvas.camera.state, s)) },
        setProps: vi.fn(),
        commited: {
            subscribe: (fn) => {
                listeners.push(fn);
                return { unsubscribe: () => listeners.splice(listeners.indexOf(fn), 1) };
            },
        },
        commit: () => listeners.forEach((fn) => fn()),
    };
    return canvas;
}

describe('ownCameraFraming', () => {
    it('turns off the automatic camera reset', () => {
        const canvas = fakeCanvas({ sceneRadius: 10, radiusMax: 10 });
        ownCameraFraming(canvas);
        expect(canvas.setProps).toHaveBeenCalledWith({ camera: { manualReset: true } });
    });

    it('grows radiusMax with the scene on commits, never shrinks it, until released', () => {
        const canvas = fakeCanvas({ sceneRadius: 10, radiusMax: 10 });
        const release = ownCameraFraming(canvas);
        canvas.boundingSphere.radius = 25;
        canvas.commit();
        expect(canvas.camera.state.radiusMax).toBe(25);
        canvas.boundingSphere.radius = 12;
        canvas.commit();
        expect(canvas.camera.state.radiusMax).toBe(25);
        release();
        canvas.boundingSphere.radius = 40;
        canvas.commit();
        expect(canvas.camera.state.radiusMax).toBe(25);
    });
});

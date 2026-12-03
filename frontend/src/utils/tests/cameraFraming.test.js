import { describe, it, expect } from 'vitest';

import { cameraView, conformerFramingDecision } from '../cameraFraming';

const view = { target: [0, 0, 0], radius: 20 };
const at = (x, radius) => ({ center: [x, 0, 0], radius });

describe('conformerFramingDecision', () => {
    it('frames when nothing has been framed yet, never without a conformer', () => {
        expect(conformerFramingDecision({ view: null, sphere: at(0, 10) })).toEqual({ frame: true, reason: 'no_view' });
        expect(conformerFramingDecision({ view, sphere: null }).frame).toBe(false);
        expect(conformerFramingDecision({ view, sphere: at(0, 0) }).frame).toBe(false);
    });

    it('unlocked: keeps a conformer fully in view, frames one partly outside or tiny', () => {
        expect(conformerFramingDecision({ view, sphere: at(5, 10) })).toEqual({ frame: false, reason: 'visible' });
        expect(conformerFramingDecision({ view, sphere: at(15, 10) })).toEqual({ frame: true, reason: 'not_fully_visible' });
        expect(conformerFramingDecision({ view, sphere: at(60, 10) }).frame).toBe(true);
        expect(conformerFramingDecision({ view, sphere: at(0, 3) })).toEqual({ frame: true, reason: 'too_small' });
    });

    it('locked: keeps a partly visible conformer, frames one out of sight or a speck', () => {
        const locked = true;
        expect(conformerFramingDecision({ view, sphere: at(15, 10), locked })).toEqual({ frame: false, reason: 'locked' });
        expect(conformerFramingDecision({ view, sphere: at(0, 3), locked }).frame).toBe(false);
        expect(conformerFramingDecision({ view, sphere: at(25, 10), locked })).toEqual({ frame: true, reason: 'out_of_view' });
        expect(conformerFramingDecision({ view, sphere: at(0, 0.5), locked })).toEqual({ frame: true, reason: 'too_small' });
    });
});

describe('cameraView', () => {
    const camera = (radiusMax, dist) => ({
        state: { target: [1, 2, 3], position: [1, 2, 3 + dist], radiusMax },
        getTargetDistance: (r) => 2.5 * r,
    });

    it('measures the visible radius from the camera distance (zoom moves the camera)', () => {
        expect(cameraView(camera(50, 50))).toEqual({ target: [1, 2, 3], radius: 20 });
    });

    it('is null before anything is framed', () => {
        expect(cameraView(camera(0, 50))).toBeNull();
        expect(cameraView(null)).toBeNull();
    });
});

import { describe, it, expect } from 'vitest';

import {
    parseBooleanSetting,
    buildHydrogenRequestParams,
    hydrogenSignature,
    isGenerationStale,
    hydrogenSettingsFromRequestParams,
} from '../hydrogenSettings';

describe('buildHydrogenRequestParams', () => {
    it('sends the user choices instead of the hard-coded defaults', () => {
        expect(buildHydrogenRequestParams({ isProtonated: true, hydrogens: true, phValue: 7.4 }))
            .toEqual({ no_hydrogens: false, is_protonated: true, ph_value: 7.4 });
        expect(buildHydrogenRequestParams({ isProtonated: false, hydrogens: false, phValue: 5 }))
            .toEqual({ no_hydrogens: true, is_protonated: false, ph_value: 5 });
    });
});

describe('isGenerationStale', () => {
    const sig = (isProtonated, hydrogens, phValue = 7.4) => hydrogenSignature({ isProtonated, hydrogens, phValue });
    const last = { biln: 'A-K-D', ss: '---', hydrogens: sig(true, true) };

    it('is not stale for the same inputs, or before any generation', () => {
        expect(isGenerationStale(last, { ...last })).toBe(false);
        expect(isGenerationStale({ biln: null, ss: null, hydrogens: null }, last)).toBe(false);
    });

    it('is stale when protonation, hydrogens or the pH change', () => {
        expect(isGenerationStale(last, { ...last, hydrogens: sig(false, true) })).toBe(true);
        expect(isGenerationStale(last, { ...last, hydrogens: sig(true, false) })).toBe(true);
        expect(isGenerationStale(last, { ...last, hydrogens: sig(true, true, 5) })).toBe(true);
    });

    it('ignores the pH when protonation is off', () => {
        const neutral = { ...last, hydrogens: sig(false, true, 7.4) };
        expect(isGenerationStale(neutral, { ...neutral, hydrogens: sig(false, true, 3) })).toBe(false);
    });

    it('is stale when the sequence or constraints change', () => {
        expect(isGenerationStale(last, { ...last, biln: 'A-K' })).toBe(true);
        expect(isGenerationStale(last, { ...last, ss: 'HHH' })).toBe(true);
    });
});

describe('hydrogenSettingsFromRequestParams', () => {
    it('reads query-string values', () => {
        expect(hydrogenSettingsFromRequestParams({ is_protonated: 'false', no_hydrogens: 'true', ph_value: '6.5' }))
            .toEqual({ isProtonated: false, hydrogens: false, phValue: 6.5 });
    });

    it('reads payload booleans', () => {
        expect(hydrogenSettingsFromRequestParams({ is_protonated: true, no_hydrogens: false, ph_value: 7.4 }))
            .toEqual({ isProtonated: true, hydrogens: true, phValue: 7.4 });
    });

    it('leaves out what the job does not record', () => {
        expect(hydrogenSettingsFromRequestParams({ ph_value: 7 })).toEqual({ phValue: 7 });
        expect(hydrogenSettingsFromRequestParams(null)).toEqual({});
        expect(hydrogenSettingsFromRequestParams({ is_protonated: 'maybe' })).toEqual({});
    });
});

describe('parseBooleanSetting', () => {
    it('falls back for missing or unknown stored values', () => {
        expect(parseBooleanSetting(null, true)).toBe(true);
        expect(parseBooleanSetting('false', true)).toBe(false);
        expect(parseBooleanSetting('junk', false)).toBe(false);
    });
});

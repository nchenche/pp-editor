import { describe, it, expect } from 'vitest';

import {
    TEMPLATE_VIEW_STORAGE_KEY,
    LEGACY_TEMPLATE_OVERLAY_STORAGE_KEY,
    clampPeptideOpacityPct,
    clampTemplateOpacityPct,
    readStoredTemplateView,
    resolveTemplateView,
} from '../templateView';

const storage = (items) => ({ getItem: (k) => (k in items ? items[k] : null) });

describe('readStoredTemplateView', () => {
    it('reads the saved mode', () => {
        expect(readStoredTemplateView(storage({ [TEMPLATE_VIEW_STORAGE_KEY]: 'template' }))).toBe('template');
        expect(readStoredTemplateView(storage({ [TEMPLATE_VIEW_STORAGE_KEY]: 'peptide' }))).toBe('peptide');
    });

    it('migrates the old overlay switch: off -> Peptide, on or unset -> automatic', () => {
        expect(readStoredTemplateView(storage({ [LEGACY_TEMPLATE_OVERLAY_STORAGE_KEY]: 'false' }))).toBe('peptide');
        expect(readStoredTemplateView(storage({ [LEGACY_TEMPLATE_OVERLAY_STORAGE_KEY]: 'true' }))).toBe(null);
        expect(readStoredTemplateView(storage({}))).toBe(null);
    });

    it('prefers the new key and ignores junk', () => {
        expect(readStoredTemplateView(storage({
            [TEMPLATE_VIEW_STORAGE_KEY]: 'both', [LEGACY_TEMPLATE_OVERLAY_STORAGE_KEY]: 'false',
        }))).toBe('both');
        expect(readStoredTemplateView(storage({ [TEMPLATE_VIEW_STORAGE_KEY]: 'nope' }))).toBe(null);
        expect(readStoredTemplateView(null)).toBe(null);
        expect(readStoredTemplateView({ getItem: () => { throw new Error('blocked'); } })).toBe(null);
    });
});

describe('clampPeptideOpacityPct', () => {
    it('clamps to 10-100 and defaults to 50', () => {
        expect(clampPeptideOpacityPct(5)).toBe(10);
        expect(clampPeptideOpacityPct('55')).toBe(55);
        expect(clampPeptideOpacityPct(null)).toBe(50);
    });
});

describe('clampTemplateOpacityPct', () => {
    it('clamps to 5-100 and defaults to 25', () => {
        expect(clampTemplateOpacityPct(100)).toBe(100);
        expect(clampTemplateOpacityPct(150)).toBe(100);
        expect(clampTemplateOpacityPct(1)).toBe(5);
        expect(clampTemplateOpacityPct('40')).toBe(40);
        expect(clampTemplateOpacityPct(undefined)).toBe(25);
        expect(clampTemplateOpacityPct('x')).toBe(25);
    });
});

describe('resolveTemplateView', () => {
    const base = { mode: null, hasTemplate: true, isTemplateMode: true, hasConformer: true };

    it('shows only the peptide without a template (no control)', () => {
        expect(resolveTemplateView({ ...base, hasTemplate: false })).toEqual({
            mode: 'peptide', available: [], showTemplate: false, showPeptide: true,
        });
        expect(resolveTemplateView({ ...base, isTemplateMode: false, mode: 'template' })).toEqual({
            mode: 'peptide', available: [], showTemplate: false, showPeptide: true,
        });
    });

    it('offers only Template before any conformer', () => {
        expect(resolveTemplateView({ ...base, hasConformer: false, mode: 'peptide' })).toEqual({
            mode: 'template', available: ['template'], showTemplate: true, showPeptide: false,
        });
    });

    it('defaults to Both with a conformer', () => {
        expect(resolveTemplateView(base)).toEqual({
            mode: 'both', available: ['peptide', 'both', 'template'], showTemplate: true, showPeptide: true,
        });
    });

    it('maps each mode to what is drawn', () => {
        expect(resolveTemplateView({ ...base, mode: 'peptide' })).toMatchObject({ showTemplate: false, showPeptide: true });
        expect(resolveTemplateView({ ...base, mode: 'template' })).toMatchObject({ showTemplate: true, showPeptide: false });
        expect(resolveTemplateView({ ...base, mode: 'both' })).toMatchObject({ showTemplate: true, showPeptide: true });
    });
});

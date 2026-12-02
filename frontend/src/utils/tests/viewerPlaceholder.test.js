import { describe, it, expect } from 'vitest';

import { getViewerPlaceholder } from '../viewerPlaceholder';

const base = {
    loading: false,
    hasStructure: false,
    hasError: false,
    jobCanceled: false,
    hadStructure: false,
    templateShown: false,
};

describe('getViewerPlaceholder', () => {
    it('shows the blocking placeholder when there is nothing to show', () => {
        expect(getViewerPlaceholder(base)).toBe('blocking');
    });

    it('shows only a non-blocking caption when a template is the only structure', () => {
        expect(getViewerPlaceholder({ ...base, templateShown: true })).toBe('caption');
    });

    it('shows nothing when a conformer is loaded', () => {
        expect(getViewerPlaceholder({ ...base, hasStructure: true })).toBe('none');
        expect(getViewerPlaceholder({ ...base, hasStructure: true, templateShown: true })).toBe('none');
    });

    it('shows nothing while loading or on error', () => {
        expect(getViewerPlaceholder({ ...base, loading: true })).toBe('none');
        expect(getViewerPlaceholder({ ...base, hasError: true })).toBe('none');
        expect(getViewerPlaceholder({ ...base, loading: true, templateShown: true })).toBe('none');
    });

    it('keeps the last view after a canceled job that had a structure', () => {
        expect(getViewerPlaceholder({ ...base, jobCanceled: true, hadStructure: true })).toBe('none');
        expect(getViewerPlaceholder({ ...base, jobCanceled: true, hadStructure: false })).toBe('blocking');
        expect(getViewerPlaceholder({ ...base, jobCanceled: true, hadStructure: false, templateShown: true })).toBe('caption');
    });
});

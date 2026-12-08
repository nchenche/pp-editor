import { describe, it, expect } from 'vitest';

import { copyrightYears } from '../copyright';

describe('copyrightYears', () => {
    it('shows only the start year during the start year', () => {
        expect(copyrightYears(2025, 2025)).toBe('2025');
    });

    it('shows a range once the year has moved on', () => {
        expect(copyrightYears(2025, 2026)).toBe('2025–2026');
        expect(copyrightYears(2025, 2027)).toBe('2025–2027');
    });

    it('never shows a range ending before the start (clock skew)', () => {
        expect(copyrightYears(2025, 2024)).toBe('2025');
    });
});

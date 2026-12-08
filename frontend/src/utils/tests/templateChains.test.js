import { describe, it, expect } from 'vitest';

import { getChosenTemplateChains, getTemplateChainDisplay } from '../templateChains';

describe('getChosenTemplateChains', () => {
    it('returns the sorted unique chains of enabled mappings', () => {
        const mappings = [
            { enabled: true, chainId: 'B' },
            { enabled: false, chainId: 'C' },
            { enabled: true, chain_id: 'A' },
            { enabled: true, chainId: 'B' },
            { enabled: true, chainId: '  ' },
        ];
        expect(getChosenTemplateChains(mappings)).toEqual(['A', 'B']);
    });

    it('returns an empty list for missing or empty input', () => {
        expect(getChosenTemplateChains(null)).toEqual([]);
        expect(getChosenTemplateChains([])).toEqual([]);
        expect(getChosenTemplateChains([{ enabled: false, chainId: 'A' }])).toEqual([]);
    });
});

describe('getTemplateChainDisplay', () => {
    const chosen = [{ enabled: true, chainId: 'A' }];

    it('draws all chains at full template opacity while no chain is chosen', () => {
        expect(getTemplateChainDisplay({ mappings: [], showOtherChains: false })).toEqual({
            chosenChains: [],
            drawAll: true,
            allFaint: false,
        });
    });

    it('draws only the chosen chain by default', () => {
        expect(getTemplateChainDisplay({ mappings: chosen, showOtherChains: false })).toEqual({
            chosenChains: ['A'],
            drawAll: false,
            allFaint: false,
        });
    });

    it('draws the other chains faint when asked', () => {
        expect(getTemplateChainDisplay({ mappings: chosen, showOtherChains: true })).toEqual({
            chosenChains: ['A'],
            drawAll: true,
            allFaint: true,
        });
    });

    it('ignores "show other chains" while no chain is chosen', () => {
        expect(getTemplateChainDisplay({ mappings: [], showOtherChains: true })).toEqual({
            chosenChains: [],
            drawAll: true,
            allFaint: false,
        });
    });
});

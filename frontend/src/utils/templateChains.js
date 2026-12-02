/**
 * Template chains chosen by the user: the PDB author chain ids (`auth_asym_id`) of the
 * enabled scaffold mappings, sorted and unique.
 *
 * @param {Array<{ enabled?: boolean, chainId?: string, chain_id?: string }>} mappings
 * @returns {string[]}
 */
export function getChosenTemplateChains(mappings) {
    const arr = Array.isArray(mappings) ? mappings : [];
    const ids = arr
        .filter((m) => m?.enabled)
        .map((m) => String(m?.chainId ?? m?.chain_id ?? '').trim())
        .filter(Boolean);
    return [...new Set(ids)].sort();
}

/**
 * How the template chains are drawn in the setup view.
 *
 * - No chain chosen: every chain at the template opacity (`drawAll`).
 * - A chain chosen: only the chosen chain(s); with `showOtherChains`, the whole template is
 *   also drawn, faint (`drawAll` + `allFaint`).
 *
 * The chosen chains themselves are drawn by the viewer's active-chain layer.
 *
 * @returns {{ chosenChains: string[], drawAll: boolean, allFaint: boolean }}
 */
export function getTemplateChainDisplay({ mappings, showOtherChains = false } = {}) {
    const chosenChains = getChosenTemplateChains(mappings);
    if (!chosenChains.length) return { chosenChains, drawAll: true, allFaint: false };
    return { chosenChains, drawAll: !!showOtherChains, allFaint: !!showOtherChains };
}

import { describe, it, expect } from 'vitest';
import { Color } from 'molstar/lib/mol-util/color';
import { parsePDB } from 'molstar/lib/mol-io/reader/pdb/parser';
import { trajectoryFromPDB } from 'molstar/lib/mol-model-formats/structure/pdb';
import { Structure } from 'molstar/lib/mol-model/structure/structure/structure';
import { StructureElement } from 'molstar/lib/mol-model/structure/structure/element';
import { Task } from 'molstar/lib/mol-task';

import { FIT_BIN_COLORS, FIT_UNMEASURED_COLOR } from '../../../../utils/templateFit';
import {
    TEMPLATE_FIT_THEME,
    TemplateFitColorThemeProvider,
    registerTemplateFitTheme,
    templateFitColorFn,
} from './templateFitColorTheme';

// Two residues of chain A (as RDKit writes the delivered conformer), one with an insertion code.
const PDB = [
    'ATOM      1  N   GLU A   1       0.000   0.000   0.000  1.00  0.00           N',
    'ATOM      2  CA  GLU A   1       1.450   0.000   0.000  1.00  0.00           C',
    'ATOM      3  N   PHE A   3       3.000   0.000   0.000  1.00  0.00           N',
    'ATOM      4  CA  PHE A   3       4.450   0.000   0.000  1.00  0.00           C',
    'ATOM      5  N   ALA A   3A      6.000   0.000   0.000  1.00  0.00           N',
    'END',
].join('\n');

async function structureOf(pdb) {
    const parsed = await parsePDB(pdb, 'test').run();
    const trajectory = await trajectoryFromPDB(parsed.result).run();
    const model = await Task.resolveInContext(trajectory.getFrameAtIndex(0));
    return Structure.ofModel(model);
}

function colorsByAtom(structure, color) {
    const out = [];
    const loc = StructureElement.Location.create(structure);
    for (const unit of structure.units) {
        loc.unit = unit;
        for (let i = 0; i < unit.elements.length; i++) {
            loc.element = unit.elements[i];
            out.push(color(loc));
        }
    }
    return out;
}

describe('template fit colour theme', () => {
    it('colours residues by PDB chain, author number and insertion code', async () => {
        const structure = await structureOf(PDB);
        const color = templateFitColorFn([
            ['A:1', FIT_BIN_COLORS.good],
            ['A:3', FIT_BIN_COLORS.fair],
        ]);
        expect(colorsByAtom(structure, color)).toEqual([
            Color(FIT_BIN_COLORS.good), Color(FIT_BIN_COLORS.good),
            Color(FIT_BIN_COLORS.fair), Color(FIT_BIN_COLORS.fair),
            Color(FIT_UNMEASURED_COLOR),                       // A:3A is not in the fit
        ]);
    });

    it('falls back to the unmeasured colour for non-structure locations', () => {
        const color = templateFitColorFn([['A:3', FIT_BIN_COLORS.fair]]);
        expect(color({ kind: 'data-location' })).toBe(Color(FIT_UNMEASURED_COLOR));
    });

    it('registers once per plugin', () => {
        const list = [];
        const registry = { has: (p) => list.includes(p), add: (p) => list.push(p) };
        const plugin = { representation: { structure: { themes: { colorThemeRegistry: registry } } } };
        registerTemplateFitTheme(plugin);
        registerTemplateFitTheme(plugin);
        expect(list).toEqual([TemplateFitColorThemeProvider]);
        expect(TemplateFitColorThemeProvider.name).toBe(TEMPLATE_FIT_THEME);
    });
});

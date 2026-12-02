import { Color } from 'molstar/lib/mol-util/color';
import { ParamDefinition as PD } from 'molstar/lib/mol-util/param-definition';
import { TableLegend } from 'molstar/lib/mol-util/legend';
import { ColorThemeCategory } from 'molstar/lib/mol-theme/color/categories';
// Deep imports: the `mol-model/structure` barrel has an import cycle that leaves these undefined
// when the module is loaded on its own (vitest).
import { StructureElement } from 'molstar/lib/mol-model/structure/structure/element';
import { StructureProperties as SP } from 'molstar/lib/mol-model/structure/structure/properties';
import { Bond } from 'molstar/lib/mol-model/structure/structure/unit/bonds';

import { FIT_BIN_COLORS, FIT_UNMEASURED_COLOR, fitResidueKey } from '../../../../utils/templateFit';

/**
 * Colour theme "template fit": each residue gets the colour of its fit bin (decision Q5).
 * The colours travel in the representation params (`entries`: [[residueKey, colour], ...]), so they
 * survive structure reloads and representation rebuilds without re-applying anything.
 * Residue key = PDB chain : author number + insertion code (see utils/templateFit.js).
 */
export const TEMPLATE_FIT_THEME = 'pp-template-fit';

const Params = {
    entries: PD.Value([], { isHidden: true }),
    fallback: PD.Color(Color(FIT_UNMEASURED_COLOR)),
};

function residueKey(location) {
    return fitResidueKey(
        SP.chain.auth_asym_id(location),
        SP.residue.auth_seq_id(location),
        SP.residue.pdbx_PDB_ins_code(location),
    );
}

function TemplateFitColorTheme(ctx, props) {
    const colors = new Map((props.entries || []).map(([key, value]) => [key, Color(value)]));
    const fallback = props.fallback;
    const bondLocation = StructureElement.Location.create();

    function color(location) {
        if (StructureElement.Location.is(location)) {
            return colors.get(residueKey(location)) ?? fallback;
        }
        if (Bond.isLocation(location)) {
            bondLocation.structure = location.aStructure;
            bondLocation.unit = location.aUnit;
            bondLocation.element = location.aUnit.elements[location.aIndex];
            return colors.get(residueKey(bondLocation)) ?? fallback;
        }
        return fallback;
    }

    return {
        factory: TemplateFitColorTheme,
        granularity: 'group',
        color,
        props,
        description: 'Residues coloured by their fit on the template.',
        legend: TableLegend([
            ['< 0.5 Å', Color(FIT_BIN_COLORS.good)],
            ['0.5–1.5 Å', Color(FIT_BIN_COLORS.fair)],
            ['≥ 1.5 Å', Color(FIT_BIN_COLORS.poor)],
            ['not measured', fallback],
        ]),
    };
}

export const TemplateFitColorThemeProvider = {
    name: TEMPLATE_FIT_THEME,
    label: 'Template fit',
    category: ColorThemeCategory.Misc,
    factory: TemplateFitColorTheme,
    getParams: () => Params,
    defaultValues: PD.getDefaultValues(Params),
    isApplicable: () => true,
};

/** Register the theme once per plugin. */
export function registerTemplateFitTheme(plugin) {
    const registry = plugin?.representation?.structure?.themes?.colorThemeRegistry;
    if (!registry || registry.has(TemplateFitColorThemeProvider)) return;
    registry.add(TemplateFitColorThemeProvider);
}

/** For tests: the colour function of the theme with the given entries. */
export function templateFitColorFn(entries) {
    return TemplateFitColorTheme({}, { ...PD.getDefaultValues(Params), entries }).color;
}

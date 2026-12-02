// Embedding options: pure helpers shared by the options dialog and the 3D generation payload.
//
// The schema payload comes from GET /api/core/molecules/embedding_options/schema:
//   { schema_version, json_schema, defaults: {<mode>: options}, presets, endpoint_modes, failure_causes, rdkit }
//
// Stored settings (localStorage) only hold the preset and the values that differ from the preset
// baseline, so a later change of a server default reaches users who never touched that field.

export const TEMPLATE_ENDPOINT = '/api/core/molecules/generate_3d_from_template';
export const CONFORMER_ENDPOINT = '/api/core/molecules/generate_conformer';

export const MODES = ['no_template', 'global_restrained', 'local_rebuild'];

const ENDPOINT_POSSIBLE_MODES = {
    generate_conformer: ['no_template'],
    generate_3d_from_template: ['global_restrained', 'local_rebuild'],
};

export const MODE_LABELS = {
    no_template: 'no template',
    global_restrained: 'global restrained (B)',
    local_rebuild: 'local rebuild (A)',
};

export const SECTION_LABELS = {
    embedding: 'RDKit embedding',
    template: 'Template',
    minimization: 'Minimisation',
    logging: 'Logging',
};

export const FIELD_LABELS = {
    'embedding.method': 'Method',
    'embedding.random_seed': 'Random seed',
    'embedding.max_iterations': 'Max iterations',
    'embedding.timeout_s': 'Timeout',
    'embedding.timeout_scale': 'Timeout scale',
    'embedding.use_random_coords': 'Random start coordinates',
    'embedding.force_trans_amides': 'Force trans amides',
    'embedding.enforce_chirality': 'Enforce chirality',
    'embedding.use_exp_torsion_angle_prefs': 'Experimental torsion preferences',
    'embedding.use_basic_knowledge': 'Basic knowledge terms',
    'embedding.use_small_ring_torsions': 'Small-ring torsions',
    'embedding.use_macrocycle_torsions': 'Macrocycle torsions',
    'embedding.ignore_smoothing_failures': 'Ignore smoothing failures',
    'embedding.num_threads': 'Threads',
    'embedding.prune_rms_thresh': 'Prune RMS threshold',
    'embedding.box_size_mult': 'Box size multiplier',
    'embedding.num_conformers': 'Conformers',
    'embedding.attempt_schedule': 'Attempt schedule',
    'embedding.time_budget_s': 'Time budget',
    'embedding.ss_method': 'Secondary-structure method',
    'embedding.ss_bounds_tolerance': 'SS bounds tolerance',
    'template.template_mode': 'Template mode',
    'template.flank_size': 'Flank size',
    'template.anchor_atom_set': 'Anchor atoms',
    'template.restraint_mode': 'Restraint mode',
    'template.template_bounds': 'Template bounds',
    'template.bounds_tolerance': 'Bounds tolerance',
    'template.fallback_to_local_rebuild': 'Fall back to local rebuild',
    'template.reject_stereo_mismatch': 'Reject stereo mismatches',
    'template.on_fragment_failure': 'On fragment failure',
    'template.n_fragment_conformers': 'Fragment conformers',
    'template.fragment_attempts': 'Fragment attempts',
    'template.graft_scope': 'Graft scope',
    'template.max_rebuild_fraction': 'Max rebuild fraction',
    'template.clash_factor': 'Clash factor',
    'template.severe_clash_factor': 'Severe clash factor',
    'template.omega_tolerance_deg': 'Omega tolerance',
    'minimization.enabled': 'Minimise',
    'minimization.force_field': 'Force field',
    'minimization.restraint_tolerance': 'Restraint tolerance',
    'minimization.restraint_force_constant': 'Restraint force constant',
    'minimization.max_iterations': 'Max iterations',
    'minimization.context_minimize_steps': 'Context minimisation steps',
    'logging.track_failures': 'Track failures',
    'logging.debug_per_attempt': 'Debug per attempt',
    'logging.debug_max_calls': 'Debug max calls',
};

export const ENUM_LABELS = {
    'template.template_mode': {
        global_restrained: 'Global restrained (B)',
        local_rebuild: 'Local rebuild (A)',
    },
    'embedding.force_trans_amides': { auto: 'auto', true: 'on', false: 'off' },
    'embedding.ss_method': { ideal_segments: 'Ideal segments', legacy: 'Legacy (pregenerated backbone)' },
};

export const PRESET_LABELS = {
    fast: 'Fast',
    default: 'Default',
    thorough: 'Thorough',
};

// Extra help appended to the schema description.
export const FIELD_NOTES = {
    'template.template_mode':
        'Global restrained (B) embeds the whole peptide with the template as restraints. Local rebuild (A) keeps the matching template residues and rebuilds only the edited ones.',
    'template.fallback_to_local_rebuild': 'When mode B fails, run local rebuild (A) once.',
    'template.flank_size': 'Neighbouring residues rebuilt on each side of an edited residue.',
    'template.n_fragment_conformers': 'Conformers generated per rebuilt fragment; the best fit is grafted.',
    'minimization.enabled': 'Restrained minimisation of the rebuilt structure (local rebuild).',
    'embedding.ss_method':
        'Used when helix/strand constraints are set (no template). Ideal segments hold each helix or strand at ideal geometry and leave coil free; segments that cannot be held (e.g. inside a short disulfide loop) are dropped and listed in the embedding log.',
};

const SETTINGS_SECTION_KEYS = ['embedding', 'template', 'minimization', 'logging'];

function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
}

export function deepEqual(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
    }
    if (isPlainObject(a) && isPlainObject(b)) {
        const ka = Object.keys(a);
        const kb = Object.keys(b);
        return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
    }
    return false;
}

function clone(v) {
    return v == null ? v : JSON.parse(JSON.stringify(v));
}

/** Sections of the JSON schema: [{ key, fields: [{ name, path, prop }] }], in the options' declaration order. */
export function schemaSections(schema) {
    const props = schema?.json_schema?.properties || {};
    // The API may sort JSON keys alphabetically; FIELD_LABELS follows the options' declaration order.
    const order = Object.keys(FIELD_LABELS);
    const rank = (path) => {
        const i = order.indexOf(path);
        return i === -1 ? order.length : i;
    };
    return SETTINGS_SECTION_KEYS.filter((key) => isPlainObject(props[key]?.properties)).map((key) => ({
        key,
        fields: Object.entries(props[key].properties)
            .map(([name, prop]) => ({ name, path: `${key}.${name}`, prop }))
            .sort((a, b) => rank(a.path) - rank(b.path)),
    }));
}

export function fieldProp(schema, path) {
    const [section, name] = String(path).split('.');
    return schema?.json_schema?.properties?.[section]?.properties?.[name] ?? null;
}

export function presetNames(schema) {
    const names = schema?.json_schema?.properties?.preset?.enum;
    // "custom" resolves exactly like "default" on the server; the dialog shows customisation with a badge.
    return Array.isArray(names) ? names.filter((n) => n !== 'custom') : ['default'];
}

/**
 * Defaults as the client must see them: the schema defaults, except for the two switches that only act
 * when sent explicitly (decisions Q19, Q21). Without them the server runs the template endpoint's mode and
 * never falls back from B to A, so that is what the form shows as the default.
 */
export function clientDefaults(schema) {
    const out = { preset: 'default' };
    for (const { key, fields } of schemaSections(schema)) {
        out[key] = {};
        for (const { name, prop } of fields) {
            out[key][name] = prop.default === undefined ? null : clone(prop.default);
        }
    }
    if (out.template) {
        const templateModes = fieldProp(schema, 'template.template_mode')?.enum || [];
        const endpointMode = schema?.endpoint_modes?.generate_3d_from_template;
        if ('template_mode' in out.template && templateModes.includes(endpointMode)) {
            out.template.template_mode = endpointMode;
        }
        if ('fallback_to_local_rebuild' in out.template) {
            out.template.fallback_to_local_rebuild = false;
        }
    }
    return out;
}

/** Form values a preset starts from: client defaults overlaid with the preset's section values. */
export function presetBaseline(schema, preset) {
    const base = clientDefaults(schema);
    const name = presetNames(schema).includes(preset) ? preset : 'default';
    base.preset = name;
    const overlay = schema?.presets?.[name] || {};
    for (const key of SETTINGS_SECTION_KEYS) {
        if (!isPlainObject(overlay[key]) || !base[key]) continue;
        for (const [field, value] of Object.entries(overlay[key])) {
            if (field in base[key]) base[key][field] = clone(value);
        }
    }
    return base;
}

function valueFitsProp(value, prop) {
    if (value === null) {
        const types = Array.isArray(prop.type) ? prop.type : [prop.type];
        return types.includes('null') || (Array.isArray(prop.enum) && prop.enum.includes(null));
    }
    if (Array.isArray(prop.enum)) return prop.enum.includes(value);
    const types = (Array.isArray(prop.type) ? prop.type : [prop.type]).filter((t) => t !== 'null');
    return types.some((t) => {
        if (t === 'boolean') return typeof value === 'boolean';
        if (t === 'integer') return Number.isInteger(value);
        if (t === 'number') return typeof value === 'number' && Number.isFinite(value);
        if (t === 'string') return typeof value === 'string';
        if (t === 'array') return Array.isArray(value);
        return false;
    });
}

/**
 * Full form values from stored settings: unknown keys and values of the wrong type or outside an enum are
 * dropped (the schema may have changed since they were saved).
 */
export function settingsToValues(schema, settings) {
    const preset = presetNames(schema).includes(settings?.preset) ? settings.preset : 'default';
    const values = presetBaseline(schema, preset);
    for (const { key, fields } of schemaSections(schema)) {
        const stored = settings?.[key];
        if (!isPlainObject(stored)) continue;
        for (const { name, prop } of fields) {
            if (!(name in stored)) continue;
            if (valueFitsProp(stored[name], prop)) values[key][name] = clone(stored[name]);
        }
    }
    return values;
}

/** Values that differ from the preset baseline, as `{ preset, <section>: {field: value} }`. */
export function valuesToSettings(schema, values) {
    const preset = presetNames(schema).includes(values?.preset) ? values.preset : 'default';
    const baseline = presetBaseline(schema, preset);
    const out = { preset };
    for (const { key, fields } of schemaSections(schema)) {
        for (const { name } of fields) {
            const v = values?.[key]?.[name];
            if (v === undefined || deepEqual(v, baseline[key][name])) continue;
            out[key] = out[key] || {};
            out[key][name] = clone(v);
        }
    }
    return out;
}

/** True when the settings change at least one field relative to their preset. */
export function hasCustomValues(schema, settings) {
    if (!schema) return false;
    const diff = valuesToSettings(schema, settingsToValues(schema, settings));
    return Object.keys(diff).some((k) => k !== 'preset');
}

function endpointKey(endpoint) {
    const s = String(endpoint || '');
    if (s.includes('generate_3d_from_template')) return 'generate_3d_from_template';
    if (s.includes('generate_conformer')) return 'generate_conformer';
    return null;
}

/**
 * `embedding_options` for a job request, or undefined when every value equals its default.
 *
 * Values are compared with the preset baseline (client defaults), so `template.template_mode =
 * "local_rebuild"` and `template.fallback_to_local_rebuild = true` are sent whenever the user picked them,
 * although they equal the schema defaults. With an endpoint, fields that none of its modes use are dropped.
 */
export function buildEmbeddingOptionsPayload(schema, settings, endpoint = null) {
    if (!schema?.json_schema) return undefined;
    const diff = valuesToSettings(schema, settingsToValues(schema, settings));
    const key = endpointKey(endpoint);
    const modes = key ? ENDPOINT_POSSIBLE_MODES[key] : null;

    const out = {};
    if (diff.preset !== 'default') out.preset = diff.preset;
    for (const section of SETTINGS_SECTION_KEYS) {
        if (!diff[section]) continue;
        for (const [name, value] of Object.entries(diff[section])) {
            if (modes) {
                const fieldModes = fieldProp(schema, `${section}.${name}`)?.['x-modes'];
                if (Array.isArray(fieldModes) && !fieldModes.some((m) => modes.includes(m))) continue;
            }
            out[section] = out[section] || {};
            out[section][name] = value;
        }
    }
    return Object.keys(out).length ? out : undefined;
}

/**
 * `embedding_options` for the template mapping report: the Generate 3D template payload, with
 * `template.template_mode` always explicit. The report resolves the rebuild plan as local rebuild, so
 * without it the plan would describe mode A while the job runs the endpoint's mode (B until PR 13).
 */
export function buildMappingReportOptions(schema, settings) {
    if (!schema?.json_schema) return undefined;
    const out = buildEmbeddingOptionsPayload(schema, settings, TEMPLATE_ENDPOINT) || {};
    const mode = settingsToValues(schema, settings)?.template?.template_mode;
    if (mode && out.template?.template_mode === undefined) {
        out.template = { ...(out.template || {}), template_mode: mode };
    }
    return Object.keys(out).length ? out : undefined;
}

/**
 * Modes whose fields matter in the dialog. Without a template only the no-template path runs. With one,
 * mode A can route to B (rebuild fraction, unmapped chain), and B runs A when the fallback is on.
 */
export function activeModes({ templateEnabled, templateMode, fallbackToLocalRebuild }) {
    if (!templateEnabled) return ['no_template'];
    if (templateMode === 'local_rebuild') return ['local_rebuild', 'global_restrained'];
    return fallbackToLocalRebuild ? ['global_restrained', 'local_rebuild'] : ['global_restrained'];
}

export function fieldIsActive(prop, modes) {
    const fieldModes = prop?.['x-modes'];
    if (!Array.isArray(fieldModes)) return true;
    return fieldModes.some((m) => modes.includes(m));
}

function formatValue(value) {
    if (value === null || value === undefined) return 'auto';
    if (Array.isArray(value)) return JSON.stringify(value);
    return String(value);
}

/**
 * Lines describing the value each active mode uses when the field is left at its default,
 * e.g. "global restrained (B): 200". Preset by-mode overrides (embedding_by_mode) are included.
 */
export function modeDefaultHints(schema, path, modes, preset = 'default') {
    const [section, name] = String(path).split('.');
    const lines = [];
    for (const mode of modes) {
        const defaults = schema?.defaults?.[mode]?.[section];
        if (!defaults || !(name in defaults)) continue;
        let value = defaults[name];
        if (section === 'embedding') {
            const byMode = schema?.presets?.[preset]?.embedding_by_mode?.[mode];
            if (byMode && name in byMode) value = byMode[name];
        }
        lines.push(`${MODE_LABELS[mode] || mode}: ${formatValue(value)}`);
    }
    return lines;
}

/** True when the server's RDKit is at least `required` (calendar versions such as "2025.09.1"). */
export function rdkitSupports(serverVersion, required) {
    if (!required || !serverVersion) return true;
    const a = String(serverVersion).split('.').map((x) => Number.parseInt(x, 10) || 0);
    const b = String(required).split('.').map((x) => Number.parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        const d = (a[i] || 0) - (b[i] || 0);
        if (d !== 0) return d > 0;
    }
    return true;
}

/**
 * Server validation errors (`data.errors[]`) grouped by form field path. Sub-paths such as
 * `embedding.attempt_schedule[0][0]` are reported on their field, with the row number in the message.
 */
export function mapServerErrors(errors) {
    const byField = {};
    for (const err of Array.isArray(errors) ? errors : []) {
        const path = String(err?.path || '');
        const message = String(err?.message || 'invalid value');
        const m = path.match(/^([a-z_]+\.[a-z_0-9]+)((?:\[\d+\])*)$/i);
        const field = m ? m[1] : path;
        const idx = m && m[2] ? m[2].match(/\d+/g) : null;
        const text = idx ? `row ${Number(idx[0]) + 1}: ${message}` : message;
        byField[field] = byField[field] ? `${byField[field]}; ${text}` : text;
    }
    return byField;
}

export function humanizeName(name) {
    const s = String(name || '').replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
}

export function fieldLabel(path) {
    return FIELD_LABELS[path] || humanizeName(String(path).split('.').pop());
}

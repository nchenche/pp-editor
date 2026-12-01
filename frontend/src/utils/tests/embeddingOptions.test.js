import { describe, it, expect } from 'vitest';

import schema from '../../../test/fixtures/embeddingOptionsSchema.json';
import {
    CONFORMER_ENDPOINT,
    TEMPLATE_ENDPOINT,
    activeModes,
    buildEmbeddingOptionsPayload,
    buildMappingReportOptions,
    clientDefaults,
    hasCustomValues,
    mapServerErrors,
    modeDefaultHints,
    presetBaseline,
    presetNames,
    rdkitSupports,
    schemaSections,
    settingsToValues,
    valuesToSettings,
} from '../embeddingOptions';

describe('embeddingOptions payload', () => {
    it('omits embedding_options when nothing differs from the defaults', () => {
        expect(buildEmbeddingOptionsPayload(schema, {})).toBeUndefined();
        expect(buildEmbeddingOptionsPayload(schema, undefined, TEMPLATE_ENDPOINT)).toBeUndefined();
        // Values equal to the defaults, saved explicitly, are still omitted.
        const same = { preset: 'default', template: { flank_size: 2, template_mode: 'global_restrained' }, embedding: { timeout_s: null } };
        expect(buildEmbeddingOptionsPayload(schema, same, TEMPLATE_ENDPOINT)).toBeUndefined();
        // Full form values round-trip to nothing.
        expect(buildEmbeddingOptionsPayload(schema, settingsToValues(schema, {}), TEMPLATE_ENDPOINT)).toBeUndefined();
    });

    it('is undefined without a schema (older server)', () => {
        expect(buildEmbeddingOptionsPayload(null, { template: { flank_size: 4 } })).toBeUndefined();
    });

    it('keeps the two explicit-only switches although they equal the schema defaults (Q19, Q21)', () => {
        expect(schema.json_schema.properties.template.properties.template_mode.default).toBe('local_rebuild');
        expect(schema.json_schema.properties.template.properties.fallback_to_local_rebuild.default).toBe(true);

        const settings = { template: { template_mode: 'local_rebuild', fallback_to_local_rebuild: true } };
        expect(buildEmbeddingOptionsPayload(schema, settings, TEMPLATE_ENDPOINT)).toEqual({
            template: { template_mode: 'local_rebuild', fallback_to_local_rebuild: true },
        });
        // The form shows what the server does when they are not sent.
        expect(clientDefaults(schema).template.template_mode).toBe('global_restrained');
        expect(clientDefaults(schema).template.fallback_to_local_rebuild).toBe(false);
    });

    it('sends the preset and only the values that differ from it', () => {
        const values = settingsToValues(schema, { preset: 'fast' });
        expect(values.template.flank_size).toBe(1);
        expect(values.minimization.max_iterations).toBe(500);
        expect(buildEmbeddingOptionsPayload(schema, values, TEMPLATE_ENDPOINT)).toEqual({ preset: 'fast' });

        values.template.flank_size = 4;
        values.embedding.timeout_s = 120;
        expect(buildEmbeddingOptionsPayload(schema, valuesToSettings(schema, values), TEMPLATE_ENDPOINT)).toEqual({
            preset: 'fast',
            template: { flank_size: 4 },
            embedding: { timeout_s: 120 },
        });
    });

    it('drops fields that no mode of the endpoint uses', () => {
        const settings = {
            template: { template_mode: 'local_rebuild', flank_size: 3 },
            minimization: { enabled: false },
            embedding: { attempt_schedule: [[1, 5]], num_conformers: 2 },
        };
        expect(buildEmbeddingOptionsPayload(schema, settings, CONFORMER_ENDPOINT)).toEqual({
            embedding: { attempt_schedule: [[1, 5]], num_conformers: 2 },
        });
        expect(buildEmbeddingOptionsPayload(schema, settings, TEMPLATE_ENDPOINT)).toEqual(settings);
        expect(buildEmbeddingOptionsPayload(schema, settings)).toEqual(settings);
    });

    it('sends ss_method only to the no-template endpoint, and only when it differs from the default', () => {
        expect(schema.json_schema.properties.embedding.properties.ss_method.default).toBe('ideal_segments');
        expect(buildEmbeddingOptionsPayload(schema, { embedding: { ss_method: 'ideal_segments' } }, CONFORMER_ENDPOINT)).toBeUndefined();
        const legacy = { embedding: { ss_method: 'legacy', ss_bounds_tolerance: 0.5 } };
        expect(buildEmbeddingOptionsPayload(schema, legacy, CONFORMER_ENDPOINT)).toEqual(legacy);
        expect(buildEmbeddingOptionsPayload(schema, legacy, TEMPLATE_ENDPOINT)).toBeUndefined();
    });

    it('ignores stored keys and values the schema no longer accepts', () => {
        const values = settingsToValues(schema, {
            preset: 'nope',
            bogus: { a: 1 },
            embedding: { method: 'ETKDGv9', unknown_field: 3, num_threads: 2.5, timeout_s: 30 },
        });
        expect(values.preset).toBe('default');
        expect(values.embedding.method).toBeNull();
        expect(values.embedding.num_threads).toBeNull();
        expect(values.embedding.timeout_s).toBe(30);
        expect(values.embedding).not.toHaveProperty('unknown_field');
        expect(values).not.toHaveProperty('bogus');
    });

    it('reports customisation relative to the preset', () => {
        expect(hasCustomValues(schema, {})).toBe(false);
        expect(hasCustomValues(schema, { preset: 'thorough' })).toBe(false);
        expect(hasCustomValues(schema, { preset: 'thorough', template: { flank_size: 3 } })).toBe(false);
        expect(hasCustomValues(schema, { preset: 'thorough', template: { flank_size: 1 } })).toBe(true);
        expect(hasCustomValues(null, { template: { flank_size: 1 } })).toBe(false);
    });

    it('hides the "custom" preset, which resolves like "default"', () => {
        expect(presetNames(schema)).toEqual(['fast', 'default', 'thorough']);
        expect(presetBaseline(schema, 'custom').preset).toBe('default');
    });
});

describe('embeddingOptions helpers', () => {
    it('lists the modes whose fields matter', () => {
        expect(activeModes({ templateEnabled: false, templateMode: 'local_rebuild' })).toEqual(['no_template']);
        expect(activeModes({ templateEnabled: true, templateMode: 'global_restrained', fallbackToLocalRebuild: false })).toEqual(['global_restrained']);
        expect(activeModes({ templateEnabled: true, templateMode: 'global_restrained', fallbackToLocalRebuild: true })).toEqual(['global_restrained', 'local_rebuild']);
        expect(activeModes({ templateEnabled: true, templateMode: 'local_rebuild' })).toEqual(['local_rebuild', 'global_restrained']);
    });

    it('describes per-mode defaults, including preset by-mode overrides', () => {
        expect(modeDefaultHints(schema, 'embedding.max_iterations', ['no_template', 'global_restrained'])).toEqual([
            'no template: 0',
            'global restrained (B): 200',
        ]);
        expect(modeDefaultHints(schema, 'embedding.max_iterations', ['global_restrained'], 'fast')).toEqual(['global restrained (B): 50']);
    });

    it('maps server error paths onto form fields', () => {
        expect(mapServerErrors([
            { path: 'template.flank_size', message: 'must be <= 6' },
            { path: 'embedding.attempt_schedule[1][0]', message: 'ratio must be in (0, 1]' },
            { path: 'embedding.attempt_schedule[2][1]', message: 'must be >= 1' },
            { path: 'embedding.bogus', message: 'unknown option' },
        ])).toEqual({
            'template.flank_size': 'must be <= 6',
            'embedding.attempt_schedule': 'row 2: ratio must be in (0, 1]; row 3: must be >= 1',
            'embedding.bogus': 'unknown option',
        });
    });

    it('compares RDKit calendar versions', () => {
        expect(rdkitSupports('2025.09.1', '2024.09')).toBe(true);
        expect(rdkitSupports('2024.03.6', '2024.09')).toBe(false);
        expect(rdkitSupports(undefined, '2024.09')).toBe(true);
    });

    it('keeps the declaration order of fields when the API sorts JSON keys', () => {
        const sortKeys = (v) => (v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]))
            : v);
        const sorted = { ...schema, json_schema: sortKeys(schema.json_schema) };
        const names = (s) => schemaSections(s).find((x) => x.key === 'template').fields.map((f) => f.name);
        expect(names(sorted)[0]).toBe('template_mode');
        expect(names(sorted)).toEqual(names(schema));
    });
});

describe('buildMappingReportOptions (PR 12)', () => {
    it('always sends the template mode the job will use', () => {
        // Nothing customised: the job runs the endpoint mode (B), so the report must be told so.
        expect(buildMappingReportOptions(schema, {})).toEqual({ template: { template_mode: 'global_restrained' } });
        expect(buildMappingReportOptions(schema, { template: { template_mode: 'local_rebuild' } }))
            .toEqual({ template: { template_mode: 'local_rebuild' } });
    });

    it('carries the rest of the Generate 3D template payload', () => {
        const settings = { preset: 'fast', template: { template_mode: 'local_rebuild', flank_size: 3 }, embedding: { force_trans_amides: 'false' } };
        expect(buildMappingReportOptions(schema, settings)).toEqual({
            ...buildEmbeddingOptionsPayload(schema, settings, TEMPLATE_ENDPOINT),
            template: { template_mode: 'local_rebuild', flank_size: 3 },
        });
        expect(buildMappingReportOptions(schema, settings).preset).toBe('fast');
    });

    it('is undefined without a schema', () => {
        expect(buildMappingReportOptions(null, {})).toBeUndefined();
    });
});

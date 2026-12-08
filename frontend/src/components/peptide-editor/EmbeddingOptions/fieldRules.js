// Helpers shared by the schema-driven option fields.

export function schemaTypes(prop) {
    const list = Array.isArray(prop?.type) ? prop.type : [prop?.type];
    const nullable = list.includes('null') || (Array.isArray(prop?.enum) && prop.enum.includes(null));
    const base = list.find((t) => t && t !== 'null') || (Array.isArray(prop?.enum) ? 'string' : null);
    return { nullable, base };
}

export function fieldId(path) {
    return `emb-opt-${String(path).replace(/[^a-z0-9]+/gi, '-')}`;
}

/** RHF `validate` for a numeric schema property. */
export function numberRule(prop, nullable, base) {
    return (v) => {
        if (v === null || v === undefined || v === '') return nullable ? true : 'Required';
        if (typeof v !== 'number' || !Number.isFinite(v)) return 'Must be a number';
        if (base === 'integer' && !Number.isInteger(v)) return 'Must be an integer';
        if (prop.minimum != null && v < prop.minimum) return `Must be ≥ ${prop.minimum}`;
        if (prop.exclusiveMinimum != null && v <= prop.exclusiveMinimum) return `Must be > ${prop.exclusiveMinimum}`;
        if (prop.maximum != null && v > prop.maximum) return `Must be ≤ ${prop.maximum}`;
        return true;
    };
}

export function parseNumberInput(raw) {
    if (raw === '' || raw == null) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
}

/** RHF `validate` for `[[ratio, attempts], ...]` (ratio in (0, 1], attempts integer 1..1000). */
export function attemptScheduleRule(prop) {
    const [ratioProp, countProp] = prop?.items?.prefixItems || [];
    const minItems = prop?.minItems ?? 1;
    const maxItems = prop?.maxItems ?? 20;
    const ratioMax = ratioProp?.maximum ?? 1;
    const countMin = countProp?.minimum ?? 1;
    const countMax = countProp?.maximum ?? 1000;
    return (rows) => {
        if (rows === null || rows === undefined) return true;
        if (!Array.isArray(rows) || rows.length < minItems) return `At least ${minItems} row`;
        if (rows.length > maxItems) return `At most ${maxItems} rows`;
        for (let i = 0; i < rows.length; i += 1) {
            const [ratio, count] = Array.isArray(rows[i]) ? rows[i] : [];
            if (typeof ratio !== 'number' || !(ratio > 0) || ratio > ratioMax) {
                return `Row ${i + 1}: ratio must be in (0, ${ratioMax}]`;
            }
            if (!Number.isInteger(count) || count < countMin || count > countMax) {
                return `Row ${i + 1}: attempts must be an integer in [${countMin}, ${countMax}]`;
            }
        }
        return true;
    };
}

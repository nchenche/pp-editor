import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Controller, useForm } from 'react-hook-form';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    MenuItem,
    Select,
    Typography,
} from '@mui/material';

import FieldLabel from '../../common/FieldLabel';
import SchemaSection from './SchemaSection';
import {
    PRESET_LABELS,
    activeModes,
    buildEmbeddingOptionsPayload,
    fieldIsActive,
    fieldLabel,
    fieldProp,
    mapServerErrors,
    presetBaseline,
    presetNames,
    schemaSections,
    settingsToValues,
    valuesToSettings,
} from '../../../utils/embeddingOptions';
import { validateEmbeddingOptions } from '../../../utils/embeddingOptionsApi';

const SECTION_ORDER_TEMPLATE = ['template', 'minimization', 'embedding', 'logging'];
const SECTION_ORDER_NO_TEMPLATE = ['embedding', 'template', 'minimization', 'logging'];

function flattenErrors(errors, prefix = '') {
    const out = [];
    for (const [k, v] of Object.entries(errors || {})) {
        const path = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v.message === 'string') out.push({ path, message: v.message });
        else if (v && typeof v === 'object') out.push(...flattenErrors(v, path));
    }
    return out;
}

/**
 * Options of the next 3D generation, rendered from the server's JSON schema. Saved values are validated
 * by POST …/embedding_options/validate first; its errors are shown on the fields (`data.errors[].path`).
 * `onSave` receives the settings to store: the preset plus the values that differ from it.
 */
export default function EmbeddingOptionsDialog({
    open,
    onClose,
    onSave,
    schema,
    schemaLoading,
    schemaError,
    settings,
    templateEnabled,
}) {
    const initialValues = useMemo(() => (schema ? settingsToValues(schema, settings) : {}), [schema, settings]);
    const { control, handleSubmit, reset, getValues, setError, watch, formState } = useForm({
        mode: 'onChange',
        defaultValues: initialValues,
    });
    const [message, setMessage] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        reset(initialValues);
        setMessage(null);
    }, [open, initialValues, reset]);

    const values = watch();
    const preset = values?.preset || 'default';
    const modes = activeModes({
        templateEnabled,
        templateMode: values?.template?.template_mode,
        fallbackToLocalRebuild: values?.template?.fallback_to_local_rebuild,
    });
    const contextDefaults = schema?.defaults?.[templateEnabled ? 'global_restrained' : 'no_template'] ?? null;

    const isCustom = useMemo(() => {
        if (!schema || !values?.preset) return false;
        return Object.keys(valuesToSettings(schema, values)).some((k) => k !== 'preset');
    }, [schema, values]);

    const sections = useMemo(() => {
        const list = schemaSections(schema);
        const order = templateEnabled ? SECTION_ORDER_TEMPLATE : SECTION_ORDER_NO_TEMPLATE;
        return [...list].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    }, [schema, templateEnabled]);

    const handlePresetChange = (next) => {
        // Keep the user's own changes, measured against the preset being left.
        const diff = valuesToSettings(schema, getValues());
        reset(settingsToValues(schema, { ...diff, preset: next }));
        setMessage(null);
    };

    const handleResetToPreset = () => {
        reset(presetBaseline(schema, getValues('preset')));
        setMessage(null);
    };

    const onValid = async (formValues) => {
        setMessage(null);
        const next = valuesToSettings(schema, formValues);
        setSaving(true);
        let res = null;
        try {
            res = await validateEmbeddingOptions({
                endpoint: templateEnabled ? 'generate_3d_from_template' : 'generate_conformer',
                embeddingOptions: buildEmbeddingOptionsPayload(schema, next) ?? {},
            });
        } catch {
            // Server unreachable: keep the client-side validation.
            res = null;
        } finally {
            setSaving(false);
        }

        if (res && !res.ok) {
            if (res.errors.length) {
                const byField = mapServerErrors(res.errors);
                const lines = [];
                for (const [path, text] of Object.entries(byField)) {
                    const prop = fieldProp(schema, path);
                    if (prop && fieldIsActive(prop, modes)) setError(path, { type: 'server', message: text });
                    lines.push(`${prop ? fieldLabel(path) : path}: ${text}`);
                }
                setMessage({ severity: 'error', text: `Invalid options. ${lines.join('; ')}` });
                return;
            }
            // 404/5xx: an older or failing server; the job request will validate again.
            if (res.status < 500 && res.status !== 404) {
                setMessage({ severity: 'error', text: res.message });
                return;
            }
        }
        onSave(next);
        onClose();
    };

    const onInvalid = (errors) => {
        const lines = flattenErrors(errors).map((e) => `${fieldLabel(e.path)}: ${e.message}`);
        setMessage({ severity: 'error', text: `Invalid options. ${lines.join('; ')}` });
    };

    const presets = presetNames(schema);

    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth scroll="paper" aria-labelledby="emb-options-title">
            <DialogTitle id="emb-options-title" sx={{ fontSize: 16, py: 1.25, display: 'flex', alignItems: 'center', gap: 1 }}>
                3D generation options
                {schema && isCustom && <Chip label="custom" size="small" color="primary" variant="outlined" sx={{ height: 20, fontSize: 11 }} />}
            </DialogTitle>
            <DialogContent dividers sx={{ px: 2, py: 1.5 }}>
                {!schema && schemaLoading && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
                        <CircularProgress size={16} />
                        <Typography sx={{ fontSize: 13 }}>Loading options…</Typography>
                    </Box>
                )}
                {!schema && !schemaLoading && (
                    <Alert severity="warning" sx={{ fontSize: 13 }}>
                        Options are unavailable{schemaError ? ` (${schemaError})` : ''}. Jobs use the server defaults.
                    </Alert>
                )}
                {schema && (
                    <Box component="form" noValidate onSubmit={handleSubmit(onValid, onInvalid)} id="emb-options-form">
                        <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1 }}>
                            {templateEnabled
                                ? 'Applies to the next Generate 3D with the mapped template.'
                                : 'Applies to the next Generate 3D. Template settings appear when a template is mapped.'}
                        </Typography>
                        <Box sx={{ maxWidth: 240, mb: 1.25 }}>
                            <Controller
                                name="preset"
                                control={control}
                                render={({ field }) => (
                                    <FormControl fullWidth size="small">
                                        <FieldLabel
                                            text="Preset"
                                            id="emb-opt-preset-label"
                                            help="Fast, default or thorough settings for template jobs. Your own changes are kept when you switch."
                                        />
                                        <Select
                                            labelId="emb-opt-preset-label"
                                            id="emb-opt-preset"
                                            value={field.value || 'default'}
                                            onChange={(e) => handlePresetChange(e.target.value)}
                                            size="small"
                                            sx={{ '& .MuiInputBase-input': { fontSize: 13 } }}
                                        >
                                            {presets.map((p) => (
                                                <MenuItem key={p} value={p} sx={{ fontSize: 13 }}>{PRESET_LABELS[p] || p}</MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                )}
                            />
                        </Box>
                        {sections.map((section, i) => (
                            <SchemaSection
                                key={section.key}
                                schema={schema}
                                section={section}
                                control={control}
                                modes={modes}
                                preset={preset}
                                errors={formState.errors?.[section.key]}
                                defaultExpanded={i === 0}
                                contextDefaults={contextDefaults}
                            />
                        ))}
                        {message && (
                            <Alert severity={message.severity} sx={{ fontSize: 12, mt: 1 }}>
                                {message.text}
                            </Alert>
                        )}
                    </Box>
                )}
            </DialogContent>
            <DialogActions sx={{ px: 2, py: 1 }}>
                <Button
                    size="small"
                    onClick={handleResetToPreset}
                    disabled={!schema || saving}
                    sx={{ textTransform: 'none', mr: 'auto' }}
                >
                    Reset to preset
                </Button>
                <Button size="small" onClick={onClose} sx={{ textTransform: 'none' }}>
                    Cancel
                </Button>
                <Button
                    size="small"
                    variant="contained"
                    type="submit"
                    form="emb-options-form"
                    disabled={!schema || saving}
                    sx={{ textTransform: 'none' }}
                >
                    {saving ? 'Saving…' : 'Save'}
                </Button>
            </DialogActions>
        </Dialog>
    );
}

EmbeddingOptionsDialog.propTypes = {
    open: PropTypes.bool.isRequired,
    onClose: PropTypes.func.isRequired,
    onSave: PropTypes.func.isRequired,
    schema: PropTypes.object,
    schemaLoading: PropTypes.bool,
    schemaError: PropTypes.string,
    settings: PropTypes.object,
    templateEnabled: PropTypes.bool,
};

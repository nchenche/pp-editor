import PropTypes from 'prop-types';
import { Controller } from 'react-hook-form';
import { FormControl, FormHelperText, MenuItem, Select, Switch, TextField } from '@mui/material';
import InputAdornment from '@mui/material/InputAdornment';

import FieldLabel from '../../common/FieldLabel';
import { ENUM_LABELS } from '../../../utils/embeddingOptions';
import { fieldId, numberRule, parseNumberInput, schemaTypes } from './fieldRules';

const AUTO = '__auto__';

const INPUT_SX = { '& .MuiInputBase-input': { fontSize: 13 } };

function enumLabel(path, value) {
    const labels = ENUM_LABELS[path];
    if (labels && Object.prototype.hasOwnProperty.call(labels, String(value))) return labels[String(value)];
    return String(value);
}

/**
 * One option field rendered from its JSON-schema property: enum → Select, boolean → Switch (or an
 * auto/on/off Select when nullable), integer/number → numeric TextField with min/max and unit.
 * Nullable fields offer "auto" (= the mode default, resolved by the server).
 */
export default function SchemaField({ path, prop, control, label, help, disabled }) {
    const { nullable, base } = schemaTypes(prop);
    const id = fieldId(path);
    const labelId = `${id}-label`;
    const unit = prop?.['x-unit'];

    if (Array.isArray(prop?.enum) || (base === 'boolean' && nullable)) {
        const options = Array.isArray(prop?.enum) ? prop.enum.filter((v) => v !== null) : [true, false];
        const toUi = (v) => (v === null || v === undefined ? AUTO : String(v));
        const fromUi = (s) => {
            if (s === AUTO) return null;
            const match = options.find((o) => String(o) === s);
            return match === undefined ? null : match;
        };
        return (
            <Controller
                name={path}
                control={control}
                render={({ field, fieldState }) => (
                    <FormControl fullWidth size="small" error={!!fieldState.error} disabled={disabled}>
                        <FieldLabel text={label} help={help} error={!!fieldState.error} id={labelId} />
                        <Select
                            labelId={labelId}
                            id={id}
                            value={toUi(field.value)}
                            onChange={(e) => field.onChange(fromUi(e.target.value))}
                            onBlur={field.onBlur}
                            inputRef={field.ref}
                            size="small"
                            sx={INPUT_SX}
                        >
                            {nullable && <MenuItem value={AUTO} sx={{ fontSize: 13 }}><em>auto</em></MenuItem>}
                            {options.map((o) => (
                                <MenuItem key={String(o)} value={String(o)} sx={{ fontSize: 13 }}>
                                    {base === 'boolean' ? (o ? 'on' : 'off') : enumLabel(path, o)}
                                </MenuItem>
                            ))}
                        </Select>
                        {fieldState.error && <FormHelperText>{fieldState.error.message}</FormHelperText>}
                    </FormControl>
                )}
            />
        );
    }

    if (base === 'boolean') {
        return (
            <Controller
                name={path}
                control={control}
                render={({ field, fieldState }) => (
                    <FormControl fullWidth size="small" error={!!fieldState.error} disabled={disabled}>
                        <FieldLabel text={label} help={help} error={!!fieldState.error} htmlFor={id} />
                        <Switch
                            size="small"
                            checked={!!field.value}
                            onChange={(e) => field.onChange(e.target.checked)}
                            onBlur={field.onBlur}
                            inputRef={field.ref}
                            inputProps={{ id }}
                            disabled={disabled}
                        />
                        {fieldState.error && <FormHelperText>{fieldState.error.message}</FormHelperText>}
                    </FormControl>
                )}
            />
        );
    }

    if (base === 'integer' || base === 'number') {
        return (
            <Controller
                name={path}
                control={control}
                rules={{ validate: numberRule(prop, nullable, base) }}
                render={({ field, fieldState }) => (
                    <FormControl fullWidth size="small" error={!!fieldState.error} disabled={disabled}>
                        <FieldLabel text={label} help={help} error={!!fieldState.error} htmlFor={id} />
                        <TextField
                            id={id}
                            type="number"
                            size="small"
                            fullWidth
                            disabled={disabled}
                            value={field.value ?? ''}
                            placeholder={nullable ? 'auto' : undefined}
                            onChange={(e) => field.onChange(parseNumberInput(e.target.value))}
                            onBlur={field.onBlur}
                            inputRef={field.ref}
                            error={!!fieldState.error}
                            helperText={fieldState.error?.message}
                            sx={INPUT_SX}
                            slotProps={{
                                htmlInput: {
                                    min: prop.minimum ?? undefined,
                                    max: prop.maximum ?? undefined,
                                    step: base === 'integer' ? 1 : 'any',
                                },
                                input: unit
                                    ? { endAdornment: <InputAdornment position="end"><span style={{ fontSize: 12 }}>{unit}</span></InputAdornment> }
                                    : undefined,
                            }}
                        />
                    </FormControl>
                )}
            />
        );
    }

    return null;
}

SchemaField.propTypes = {
    path: PropTypes.string.isRequired,
    prop: PropTypes.object.isRequired,
    control: PropTypes.object.isRequired,
    label: PropTypes.node,
    help: PropTypes.node,
    disabled: PropTypes.bool,
};

import PropTypes from 'prop-types';
import { Controller } from 'react-hook-form';
import { Box, Button, FormControl, FormHelperText, IconButton, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';

import FieldLabel from '../../common/FieldLabel';
import { attemptScheduleRule, fieldId, parseNumberInput } from './fieldRules';

const CELL_SX = { width: 96, '& .MuiInputBase-input': { fontSize: 13, py: 0.5 } };

/**
 * Editable list of (anchor ratio, attempts) rows. `null` means the mode's default schedule;
 * "Customize" starts from `defaultRows`.
 */
export default function AttemptScheduleField({ path, prop, control, label, help, defaultRows }) {
    const id = fieldId(path);
    const maxItems = prop?.maxItems ?? 20;

    return (
        <Controller
            name={path}
            control={control}
            rules={{ validate: attemptScheduleRule(prop) }}
            render={({ field, fieldState }) => {
                const rows = Array.isArray(field.value) ? field.value : null;
                const setRow = (idx, col, value) => {
                    field.onChange(rows.map((r, i) => (i === idx ? (col === 0 ? [value, r[1]] : [r[0], value]) : r)));
                };
                return (
                    <FormControl fullWidth size="small" error={!!fieldState.error} id={id}>
                        <FieldLabel text={label} help={help} error={!!fieldState.error} />
                        {rows === null ? (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Typography sx={{ fontSize: 13, color: 'text.secondary' }}><em>auto</em> (mode default)</Typography>
                                <Button
                                    size="small"
                                    sx={{ textTransform: 'none', fontSize: 12, py: 0 }}
                                    onClick={() => field.onChange((defaultRows || [[1, 3]]).map((r) => [...r]))}
                                >
                                    Customize
                                </Button>
                            </Box>
                        ) : (
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                <Box sx={{ display: 'flex', gap: 1, fontSize: 11, color: 'text.secondary' }}>
                                    <Box sx={{ width: 96 }}>Anchor ratio</Box>
                                    <Box sx={{ width: 96 }}>Attempts</Box>
                                </Box>
                                {rows.map((row, idx) => (
                                    <Box key={idx} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <TextField
                                            type="number"
                                            size="small"
                                            value={row?.[0] ?? ''}
                                            onChange={(e) => setRow(idx, 0, parseNumberInput(e.target.value))}
                                            slotProps={{ htmlInput: { min: 0, max: 1, step: 0.05, 'aria-label': `Row ${idx + 1} anchor ratio` } }}
                                            sx={CELL_SX}
                                        />
                                        <TextField
                                            type="number"
                                            size="small"
                                            value={row?.[1] ?? ''}
                                            onChange={(e) => setRow(idx, 1, parseNumberInput(e.target.value))}
                                            slotProps={{ htmlInput: { min: 1, step: 1, 'aria-label': `Row ${idx + 1} attempts` } }}
                                            sx={CELL_SX}
                                        />
                                        <Tooltip title="Remove row" arrow>
                                            <span>
                                                <IconButton
                                                    size="small"
                                                    aria-label={`Remove row ${idx + 1}`}
                                                    disabled={rows.length <= 1}
                                                    onClick={() => field.onChange(rows.filter((_, i) => i !== idx))}
                                                >
                                                    <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                                                </IconButton>
                                            </span>
                                        </Tooltip>
                                    </Box>
                                ))}
                                <Box sx={{ display: 'flex', gap: 1 }}>
                                    <Button
                                        size="small"
                                        startIcon={<AddIcon sx={{ fontSize: 14 }} />}
                                        disabled={rows.length >= maxItems}
                                        sx={{ textTransform: 'none', fontSize: 12, py: 0 }}
                                        onClick={() => field.onChange([...rows, [0.5, 1]])}
                                    >
                                        Add row
                                    </Button>
                                    <Button
                                        size="small"
                                        sx={{ textTransform: 'none', fontSize: 12, py: 0 }}
                                        onClick={() => field.onChange(null)}
                                    >
                                        Use auto
                                    </Button>
                                </Box>
                            </Box>
                        )}
                        {fieldState.error && <FormHelperText>{fieldState.error.message}</FormHelperText>}
                    </FormControl>
                );
            }}
        />
    );
}

AttemptScheduleField.propTypes = {
    path: PropTypes.string.isRequired,
    prop: PropTypes.object.isRequired,
    control: PropTypes.object.isRequired,
    label: PropTypes.node,
    help: PropTypes.node,
    defaultRows: PropTypes.arrayOf(PropTypes.array),
};

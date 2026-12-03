import { useState } from 'react';
import PropTypes from 'prop-types';
import { Box, IconButton, Popover, Slider, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import OpacityIcon from '@mui/icons-material/Opacity';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';

import {
    PEPTIDE_OPACITY_MAX,
    PEPTIDE_OPACITY_MIN,
    TEMPLATE_OPACITY_MAX,
    TEMPLATE_OPACITY_MIN,
    clampPeptideOpacityPct,
    clampTemplateOpacityPct,
} from '../../../utils/templateView';

const LABELS = { peptide: 'Peptide', both: 'Both', template: 'Template' };
const HINTS = {
    peptide: 'Show the conformer only',
    both: 'Show the conformer on the template',
    template: 'Show the template only',
};

function OpacitySlider({ label, pct, min, max, onChange, testId }) {
    return (
        <>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" sx={{ fontSize: 11, color: 'text.secondary' }}>{label}</Typography>
                <Typography variant="body2" sx={{ fontSize: 11, color: 'text.secondary' }}>{pct}%</Typography>
            </Box>
            <Slider
                size="small"
                value={pct}
                min={min}
                max={max}
                step={5}
                onChange={(_, v) => onChange(Array.isArray(v) ? v[0] : v)}
                aria-label={`${label.toLowerCase()} slider`}
                data-testid={testId}
            />
        </>
    );
}

OpacitySlider.propTypes = {
    label: PropTypes.string.isRequired,
    pct: PropTypes.number.isRequired,
    min: PropTypes.number.isRequired,
    max: PropTypes.number.isRequired,
    onChange: PropTypes.func.isRequired,
    testId: PropTypes.string,
};

/**
 * 3D toolbar control for the template: Peptide / Both / Template, the opacities (template; peptide
 * in Both) and the camera lock (no automatic camera move while comparing). Hidden when no mode is
 * available.
 */
export default function TemplateViewControl({
    mode, available, onModeChange, opacityPct, onOpacityChange, peptideOpacityPct, onPeptideOpacityChange,
    cameraLocked = false, onCameraLockedChange,
}) {
    const [anchorEl, setAnchorEl] = useState(null);
    if (!available?.length) return null;
    const pct = clampTemplateOpacityPct(opacityPct);
    const peptidePct = clampPeptideOpacityPct(peptideOpacityPct);
    const templateShown = mode !== 'peptide';
    const peptideSlider = mode === 'both' && !!onPeptideOpacityChange;

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }} data-testid="template-view-control">
            <ToggleButtonGroup
                size="small"
                exclusive
                value={mode}
                onChange={(_, next) => { if (next) onModeChange(next); }}
                aria-label="template view"
                sx={{ '& .MuiToggleButton-root': { py: 0, px: 0.75, fontSize: 11, textTransform: 'none', lineHeight: 1.6 } }}
            >
                {available.map((m) => (
                    <ToggleButton key={m} value={m} aria-label={LABELS[m]} data-testid={`template-view-${m}`}>
                        <Tooltip title={HINTS[m]} arrow placement="top">
                            <span>{LABELS[m]}</span>
                        </Tooltip>
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            <Tooltip title={peptideSlider ? `Opacity: template ${pct}%, peptide ${peptidePct}%` : `Template opacity: ${pct}%`} arrow placement="top">
                <span>
                    <IconButton
                        size="small"
                        onClick={(e) => setAnchorEl(e.currentTarget)}
                        disabled={!templateShown}
                        aria-label="template opacity"
                        data-testid="template-opacity-button"
                        sx={{ p: 0.25 }}
                    >
                        <OpacityIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                </span>
            </Tooltip>
            {onCameraLockedChange ? (
                <Tooltip
                    title={cameraLocked
                        ? 'Camera locked: a new conformer is framed only if it would be out of view. Click to unlock'
                        : 'Lock the camera (keep the view; a new conformer is framed only if it would be out of view)'}
                    arrow
                    placement="top"
                >
                    <IconButton
                        size="small"
                        onClick={() => onCameraLockedChange(!cameraLocked)}
                        aria-label="lock camera"
                        aria-pressed={cameraLocked ? 'true' : 'false'}
                        data-testid="camera-lock-button"
                        color={cameraLocked ? 'primary' : 'default'}
                        sx={{ p: 0.25 }}
                    >
                        {cameraLocked ? <LockIcon sx={{ fontSize: 16 }} /> : <LockOpenIcon sx={{ fontSize: 16 }} />}
                    </IconButton>
                </Tooltip>
            ) : null}
            <Popover
                open={!!anchorEl}
                anchorEl={anchorEl}
                onClose={() => setAnchorEl(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                transformOrigin={{ vertical: 'top', horizontal: 'center' }}
            >
                <Box sx={{ px: 2, pt: 1, pb: 0.5, width: 180 }}>
                    <OpacitySlider
                        label="Template opacity"
                        pct={pct}
                        min={TEMPLATE_OPACITY_MIN}
                        max={TEMPLATE_OPACITY_MAX}
                        onChange={(v) => onOpacityChange(clampTemplateOpacityPct(v))}
                        testId="template-opacity-slider"
                    />
                    {peptideSlider ? (
                        <OpacitySlider
                            label="Peptide opacity"
                            pct={peptidePct}
                            min={PEPTIDE_OPACITY_MIN}
                            max={PEPTIDE_OPACITY_MAX}
                            onChange={(v) => onPeptideOpacityChange(clampPeptideOpacityPct(v))}
                            testId="peptide-opacity-slider"
                        />
                    ) : null}
                </Box>
            </Popover>
        </Box>
    );
}

TemplateViewControl.propTypes = {
    mode: PropTypes.oneOf(['peptide', 'both', 'template']).isRequired,
    available: PropTypes.arrayOf(PropTypes.string).isRequired,
    onModeChange: PropTypes.func.isRequired,
    opacityPct: PropTypes.number,
    onOpacityChange: PropTypes.func.isRequired,
    peptideOpacityPct: PropTypes.number,
    onPeptideOpacityChange: PropTypes.func,
    cameraLocked: PropTypes.bool,
    onCameraLockedChange: PropTypes.func,
};

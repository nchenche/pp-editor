import { useState } from 'react';
import PropTypes from 'prop-types';
import { Box, IconButton, Popover, Slider, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import OpacityIcon from '@mui/icons-material/Opacity';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';

import { TEMPLATE_OPACITY_MAX, TEMPLATE_OPACITY_MIN, clampTemplateOpacityPct } from '../../../utils/templateView';

const LABELS = { peptide: 'Peptide', both: 'Both', template: 'Template' };
const HINTS = {
    peptide: 'Show the conformer only',
    both: 'Show the conformer on the template',
    template: 'Show the template only',
};

/**
 * 3D toolbar control for the template: Peptide / Both / Template, the template opacity and the
 * camera lock (no automatic camera move while comparing). Hidden when no mode is available.
 */
export default function TemplateViewControl({
    mode, available, onModeChange, opacityPct, onOpacityChange, cameraLocked = false, onCameraLockedChange,
}) {
    const [anchorEl, setAnchorEl] = useState(null);
    if (!available?.length) return null;
    const pct = clampTemplateOpacityPct(opacityPct);
    const templateShown = mode !== 'peptide';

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
            <Tooltip title={`Template opacity: ${pct}%`} arrow placement="top">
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
                    title={cameraLocked ? 'Camera locked: click to let the view re-frame' : 'Lock the camera (no automatic re-framing)'}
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
                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography variant="body2" sx={{ fontSize: 11, color: 'text.secondary' }}>Template opacity</Typography>
                        <Typography variant="body2" sx={{ fontSize: 11, color: 'text.secondary' }}>{pct}%</Typography>
                    </Box>
                    <Slider
                        size="small"
                        value={pct}
                        min={TEMPLATE_OPACITY_MIN}
                        max={TEMPLATE_OPACITY_MAX}
                        step={5}
                        onChange={(_, v) => onOpacityChange(clampTemplateOpacityPct(Array.isArray(v) ? v[0] : v))}
                        aria-label="template opacity slider"
                    />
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
    cameraLocked: PropTypes.bool,
    onCameraLockedChange: PropTypes.func,
};

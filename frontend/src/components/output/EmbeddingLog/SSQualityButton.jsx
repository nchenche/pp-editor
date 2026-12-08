import PropTypes from 'prop-types';
import { Box, Button, Tooltip, Typography } from '@mui/material';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';

import { ssQualityAlert } from '../../../utils/embedLog';

/**
 * Toolbar button for the displayed conformer's secondary-structure report: only shown when a requested
 * segment was dropped or a check did not pass. Clicking opens the embedding log (full report).
 */
export default function SSQualityButton({ quality, onClick }) {
    const alert = ssQualityAlert(quality);
    if (!alert) return null;
    const Icon = alert.severity === 'error' ? ErrorOutlineIcon : WarningAmberOutlinedIcon;
    const title = (
        <Box>
            {alert.lines.map((line) => (
                <Typography key={line} variant="caption" component="div">{line}</Typography>
            ))}
            <Typography variant="caption" component="div" sx={{ mt: 0.5, opacity: 0.8 }}>
                Click for the embedding log.
            </Typography>
        </Box>
    );
    return (
        <Tooltip title={title} arrow placement="top">
            <Button
                size="small"
                color={alert.severity}
                startIcon={<Icon sx={{ fontSize: 16 }} />}
                onClick={onClick}
                data-testid="ss-quality-button"
                data-severity={alert.severity}
                sx={{ textTransform: 'none', fontSize: 12, py: 0, minWidth: 0, whiteSpace: 'nowrap' }}
            >
                {alert.label}
            </Button>
        </Tooltip>
    );
}

SSQualityButton.propTypes = {
    quality: PropTypes.object,
    onClick: PropTypes.func.isRequired,
};

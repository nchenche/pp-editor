import PropTypes from 'prop-types';
import { Box, Chip, Tooltip, Typography } from '@mui/material';

function CauseTooltip({ code, info }) {
    return (
        <Box sx={{ maxWidth: 320 }}>
            <Typography variant="caption" component="div" sx={{ fontWeight: 600 }}>
                {info?.label || code} <span style={{ opacity: 0.7 }}>({code})</span>
            </Typography>
            {info?.explanation && (
                <Typography variant="caption" component="div">{info.explanation}</Typography>
            )}
            {info?.hint && (
                <Typography variant="caption" component="div" sx={{ mt: 0.5, fontStyle: 'italic' }}>
                    When frequent: {info.hint}
                </Typography>
            )}
        </Box>
    );
}

CauseTooltip.propTypes = {
    code: PropTypes.string.isRequired,
    info: PropTypes.object,
};

/** Failure-cause chips (`{CODE: count}`) with the glossary explanation and hint in a tooltip. */
export default function CauseChips({ counts, glossary, synthetic, emptyLabel }) {
    const items = [
        ...Object.entries(counts || {}).filter(([, n]) => Number(n) > 0),
        ...Object.entries(synthetic || {}).filter(([, n]) => Number(n) > 0),
    ];
    if (!items.length) {
        return emptyLabel ? (
            <Typography variant="caption" sx={{ color: 'text.disabled' }}>{emptyLabel}</Typography>
        ) : null;
    }
    return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
            {items.map(([code, n]) => {
                const info = glossary?.[code];
                return (
                    <Tooltip key={code} title={<CauseTooltip code={code} info={info} />} arrow placement="top">
                        <Chip
                            size="small"
                            variant="outlined"
                            color={synthetic && code in synthetic ? 'warning' : 'default'}
                            label={`${info?.label || code} ×${n}`}
                            data-testid={`cause-chip-${code}`}
                            sx={{ fontSize: 11, height: 20 }}
                        />
                    </Tooltip>
                );
            })}
        </Box>
    );
}

CauseChips.propTypes = {
    counts: PropTypes.object,
    glossary: PropTypes.object,
    synthetic: PropTypes.object,
    emptyLabel: PropTypes.string,
};

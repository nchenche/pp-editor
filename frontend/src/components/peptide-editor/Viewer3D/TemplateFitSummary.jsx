import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Button, Divider, List, ListItemButton, Popover, Tooltip, Typography } from '@mui/material';

import { FIT_BIN_COLORS, FIT_BIN_LABELS, fitSummary } from '../../../utils/templateFit';

const hex = (n) => `#${Number(n).toString(16).padStart(6, '0')}`;

function Dot({ bin }) {
    return (
        <Box
            component="span"
            sx={{
                display: 'inline-block', width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                bgcolor: FIT_BIN_COLORS[bin] != null ? hex(FIT_BIN_COLORS[bin]) : 'grey.400',
            }}
        />
    );
}
Dot.propTypes = { bin: PropTypes.string };

/**
 * Toolbar summary of the conformer's fit on the template (Both view): global backbone / side-chain
 * RMSD; the popover lists the rebuilt/edited residues, worst first, and focuses one on click.
 * Without a fit (older jobs) it says so.
 */
export default function TemplateFitSummary({ fit, onFocusResidue }) {
    const [anchorEl, setAnchorEl] = useState(null);
    const summary = useMemo(() => (fit ? fitSummary(fit) : null), [fit]);

    if (!summary) {
        return (
            <Typography
                variant="caption"
                sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}
                data-testid="template-fit-unavailable"
            >
                Fit not available for this job
            </Typography>
        );
    }

    const worst = summary.focus[0];
    return (
        <>
            <Tooltip title="Fit of the conformer on the template (RMSD). Click for the rebuilt/edited residues." arrow placement="top">
                <Button
                    size="small"
                    color="inherit"
                    onClick={(e) => setAnchorEl(e.currentTarget)}
                    data-testid="template-fit-summary"
                    sx={{ textTransform: 'none', fontSize: 12, py: 0, minWidth: 0, whiteSpace: 'nowrap', gap: 0.5 }}
                >
                    {worst ? <Dot bin={worst.bin} /> : null}
                    Fit: backbone {summary.backbone} · side chain {summary.sideChain}
                </Button>
            </Tooltip>
            <Popover
                open={!!anchorEl}
                anchorEl={anchorEl}
                onClose={() => setAnchorEl(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            >
                <Box sx={{ p: 1.5, maxWidth: 360 }} data-testid="template-fit-popover">
                    <Typography variant="body2" sx={{ fontSize: 12 }}>
                        Backbone RMSD {summary.backbone} · side-chain RMSD {summary.sideChain}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1.5, mt: 0.5 }}>
                        {['good', 'fair', 'poor'].map((bin) => (
                            <Box key={bin} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <Dot bin={bin} />
                                <Typography variant="caption" data-testid={`template-fit-bin-${bin}`}>
                                    {FIT_BIN_LABELS[bin]}: {summary.bins[bin]}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                    <Divider sx={{ my: 1 }} />
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        Rebuilt or edited residues ({summary.focus.length}), worst first
                    </Typography>
                    {summary.focus.length ? (
                        <List dense disablePadding sx={{ maxHeight: 240, overflowY: 'auto' }}>
                            {summary.focus.map((r) => (
                                <ListItemButton
                                    key={`${r.pdb?.chain}:${r.pdb?.resnum}${r.pdb?.icode || ''}`}
                                    onClick={() => onFocusResidue?.(r.pdb)}
                                    sx={{ py: 0.25, gap: 1 }}
                                    data-testid="template-fit-residue"
                                >
                                    <Dot bin={r.bin} />
                                    <Typography variant="body2" sx={{ fontSize: 12, flex: 1 }}>
                                        {r.label}{r.template ? ` on ${r.template}` : ''}
                                        {r.edited ? ' · edited' : ''}
                                    </Typography>
                                    <Typography variant="body2" sx={{ fontSize: 12, color: 'text.secondary' }}>
                                        {r.deviation}
                                    </Typography>
                                </ListItemButton>
                            ))}
                        </List>
                    ) : (
                        <Typography variant="body2" sx={{ fontSize: 12 }}>None: every residue kept its template atoms.</Typography>
                    )}
                </Box>
            </Popover>
        </>
    );
}

TemplateFitSummary.propTypes = {
    fit: PropTypes.object,
    onFocusResidue: PropTypes.func,
};

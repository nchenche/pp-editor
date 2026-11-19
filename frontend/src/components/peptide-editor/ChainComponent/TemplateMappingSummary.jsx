import { useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Button, CircularProgress, Divider, IconButton, Popover, Tooltip, Typography } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import { TemplateNotesList } from '../TemplateNotesDialog';
import { conflictText, planSummary, preflightSummary } from '../../../utils/rebuildPlan';

const STATUS_LABELS = [
    ['constrained', 'constrained'],
    ['partial', 'partially constrained'],
    ['unresolved', 'unresolved (free)'],
    ['masked', 'masked'],
    ['unconstrained', 'without usable coordinates'],
    ['not_amino_acid', 'non-amino-acid monomer'],
];

const sectionTitleSx = { fontSize: 12, fontWeight: 600, mt: 1, mb: 0.25 };
const lineSx = { fontSize: 12 };

function PlanSection({ info }) {
    if (!info) return null;
    return (
        <Box data-testid="mapping-plan">
            <Typography variant="body2" sx={sectionTitleSx}>3D generation plan</Typography>
            <Typography variant="body2" sx={lineSx}>{info.modeLine}</Typography>
            <Typography variant="body2" color="text.secondary" sx={lineSx}>
                {info.countsLine}{info.rebuildPercent != null ? ` (${info.rebuildPercent}% rebuilt)` : ''}
            </Typography>
            {info.fragments.map((f) => (
                <Typography key={f.id} variant="body2" color="text.secondary" sx={{ ...lineSx, pl: 1 }}>
                    Fragment {f.id}: {f.range}{f.targets.length ? `, rebuilds ${f.targets.join(', ')}` : ''}
                    {f.caps ? ` · ${f.caps} synthetic cap(s)` : ''}
                </Typography>
            ))}
            {info.notes.length ? <Box sx={{ mt: 0.5 }}><TemplateNotesList items={info.notes} /></Box> : null}
        </Box>
    );
}

PlanSection.propTypes = { info: PropTypes.object };

function PreflightSection({ info }) {
    const [showExpected, setShowExpected] = useState(false);
    if (!info) return null;
    const empty = !info.notes.length && !info.expectedLine;
    return (
        <Box data-testid="mapping-preflight">
            <Typography variant="body2" sx={sectionTitleSx}>Pre-flight (template restraints)</Typography>
            {empty ? (
                <Typography variant="body2" color="text.secondary" sx={lineSx}>No template distance conflict.</Typography>
            ) : null}
            {info.notes.length ? <TemplateNotesList items={info.notes} /> : null}
            {info.expectedLine ? (
                <Typography variant="body2" color="text.secondary" sx={{ ...lineSx, mt: 0.5 }}>
                    {info.expectedLine}{' '}
                    {info.expectedConflicts.length ? (
                        <Button
                            size="small"
                            onClick={() => setShowExpected((v) => !v)}
                            sx={{ fontSize: 11, py: 0, minWidth: 0, textTransform: 'none' }}
                        >
                            {showExpected ? 'Hide' : 'Show'}
                        </Button>
                    ) : null}
                </Typography>
            ) : null}
            {showExpected ? info.expectedConflicts.map((c, i) => (
                <Typography key={i} variant="caption" component="div" sx={{ fontFamily: 'monospace', pl: 1 }}>
                    {conflictText(c)}{c.kind ? ` · ${c.kind}` : ''}
                </Typography>
            )) : null}
        </Box>
    );
}

PreflightSection.propTypes = { info: PropTypes.object };

/**
 * One-line summary of a designed chain's template mapping status (pre-flight
 * report from the backend), with a popover listing issues and quick fixes, the
 * local rebuild plan and the pre-flight restraint check.
 *
 * `plan` and `preflight` cover the whole peptide (`rebuild_plan`, `preflight` of the report).
 * Plan errors (local rebuild only) count as errors. Pre-flight geometry conflicts and cis
 * bonds forced trans count as warnings only when the job runs global restrained (decision Q24).
 */
export default function TemplateMappingSummary({ report, plan = null, preflight = null, loading = false, error = null, onMaskPosition }) {
    const [anchorEl, setAnchorEl] = useState(null);

    if (!report) {
        if (error) {
            return (
                <Tooltip title={`Mapping check unavailable: ${error}`}>
                    <HelpOutlineIcon sx={{ fontSize: 16, color: 'text.disabled', ml: 0.5 }} />
                </Tooltip>
            );
        }
        if (loading) {
            return (
                <Tooltip title="Checking template mapping…">
                    <CircularProgress size={12} sx={{ ml: 0.75 }} />
                </Tooltip>
            );
        }
        return null;
    }

    const positions = Array.isArray(report.positions) ? report.positions : [];
    const withIssues = positions
        .map((p) => ({ ...p, issues: (p.issues || []).filter((i) => i.severity !== 'info') }))
        .filter((p) => p.issues.length);
    const planInfo = planSummary(plan);
    const preflightInfo = preflightSummary(preflight, { modeB: !planInfo?.local });
    const errors = withIssues.reduce((n, p) => n + p.issues.filter((i) => i.severity === 'error').length, 0)
        + (planInfo?.errors ?? 0);
    const warnings = withIssues.reduce((n, p) => n + p.issues.filter((i) => i.severity === 'warning').length, 0)
        + (preflightInfo?.warnings ?? 0);
    const hasDetails = !!(planInfo || preflightInfo);

    const summary = report.summary || {};
    const statusLine = STATUS_LABELS
        .filter(([key]) => summary[key])
        .map(([key, label]) => `${summary[key]} ${label}`)
        .join(' · ');

    const ok = !errors && !warnings;
    const okTitle = `Template mapping OK: ${statusLine || 'nothing constrained'} (${report.anchors ?? 0} backbone atoms).`;

    if (ok && !hasDetails) {
        return (
            <Tooltip title={okTitle}>
                <CheckCircleOutlineIcon sx={{ fontSize: 16, color: 'success.main', ml: 0.5 }} />
            </Tooltip>
        );
    }

    const color = errors ? 'error' : (warnings ? 'warning' : 'success');
    const Icon = errors ? ErrorOutlineIcon : (warnings ? WarningAmberOutlinedIcon : CheckCircleOutlineIcon);

    return (
        <>
            <Tooltip title={ok ? `${okTitle} Click for the 3D generation plan.` : 'Template mapping issues: click for details'}>
                <IconButton
                    size="small"
                    color={color}
                    onClick={(e) => setAnchorEl(e.currentTarget)}
                    sx={{ ml: 0.25, px: 0.5, borderRadius: 1, gap: 0.25 }}
                    aria-label={ok ? 'template mapping details' : 'template mapping issues'}
                >
                    <Icon sx={{ fontSize: 16 }} />
                    {ok ? null : (
                        <Typography component="span" sx={{ fontSize: 11, fontWeight: 600 }}>{errors + warnings}</Typography>
                    )}
                </IconButton>
            </Tooltip>
            <Popover
                open={!!anchorEl}
                anchorEl={anchorEl}
                onClose={() => setAnchorEl(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                slotProps={{ paper: { sx: { p: 1.5, maxWidth: 460 } } }}
            >
                <Typography variant="subtitle2" sx={{ fontSize: 13, mb: 0.5 }}>
                    Template mapping, chain {report.chain_id}
                </Typography>
                {statusLine ? (
                    <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12, mb: 1 }}>{statusLine}</Typography>
                ) : null}
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {withIssues.map((p) => (
                        <Box key={p.index} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                            <Box sx={{ flex: 1 }}>
                                <TemplateNotesList items={p.issues} />
                            </Box>
                            {onMaskPosition && p.status !== 'masked' ? (
                                <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={() => onMaskPosition(p.index)}
                                    sx={{ fontSize: 11, py: 0, minWidth: 0, textTransform: 'none', flexShrink: 0 }}
                                >
                                    Mask {p.resname}{p.resid}{p.icode || ''}
                                </Button>
                            ) : null}
                        </Box>
                    ))}
                </Box>
                {hasDetails ? <Divider sx={{ mt: withIssues.length ? 1 : 0.5 }} /> : null}
                <PlanSection info={planInfo} />
                <PreflightSection info={preflightInfo} />
            </Popover>
        </>
    );
}

TemplateMappingSummary.propTypes = {
    report: PropTypes.object,
    plan: PropTypes.object,
    preflight: PropTypes.object,
    loading: PropTypes.bool,
    error: PropTypes.string,
    onMaskPosition: PropTypes.func,
};

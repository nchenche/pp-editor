import React, { useMemo, useCallback } from 'react';
import PropTypes from 'prop-types';
import { Box, Typography, Tooltip, IconButton } from '@mui/material';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { CELL_WIDTH, CELL_HEIGHT, CELL_GAP } from './cellSizeTokens';
import { useHoveredTemplateResidue } from '../../../state/hoveredTemplateResidueStore';
import TemplateMappingSummary from './TemplateMappingSummary';
import { ACTION_COLORS, ACTION_SHORT_LABELS, planIsLocalRebuild, planResiduesByIndex, residueActionText } from '../../../utils/rebuildPlan';

const GRID_GAP = 0.5;

const templateResidueStatus = ({ missing, modified, breakBefore, code, issues = [], planResidue = null }) => {
    const lines = [];
    if (missing) {
        lines.push('Unresolved in the template (no coordinates): the designed residue placed here is not constrained and is sampled freely.');
    } else if (modified) {
        lines.push(`Non-standard template residue (${code}): only its backbone N/CA/C/O coordinates are used.`);
    }
    if (breakBefore) {
        lines.push('Backbone break before this residue in the template (no peptide bond): avoid mapping bonded designed residues across it.');
    }
    // Pre-flight mapping issues (rejected atoms, chirality mismatch, break between mapped residues).
    for (const issue of issues) lines.push(issue.message);
    // Local rebuild plan: what the job does with the designed residue placed here.
    if (planResidue) lines.push(residueActionText(planResidue));
    return lines.join(' ');
};

const TemplateResidue = ({ code, resid, icode, missing, modified, breakBefore, issues = [], planResidue = null, kind, showControls, masked, onToggle, onContextMenu, isHovered }) => {
    const isOffsetOrMasked = kind === 'offset' || masked;
    const status = kind === 'template' ? templateResidueStatus({ missing, modified, breakBefore, code, issues, planResidue }) : '';
    const planAction = kind === 'template' ? planResidue?.action : null;
    const planColor = planAction ? ACTION_COLORS[planAction] : null;
    const issueSeverity = issues.some((i) => i.severity === 'error')
        ? 'error'
        : (issues.length ? 'warning' : null);

    const cell = (
        <Box
            sx={{
                width: '100%',
                height: `var(--pp-cell-h, ${CELL_HEIGHT}px)`,
                borderRadius: 1.5,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.1,
                textTransform: 'uppercase',
                border: '1px solid',
                borderStyle: missing ? 'dashed' : 'solid',
                borderColor: (theme) =>
                    isHovered
                        ? theme.palette.info.main
                        : missing
                            ? theme.palette.text.disabled
                            : isOffsetOrMasked
                                ? theme.palette.warning.light
                                : theme.palette.primary.light,
                ...(breakBefore ? {
                    borderLeftWidth: 3,
                    borderLeftStyle: 'solid',
                    borderLeftColor: (theme) => theme.palette.error.main,
                } : {}),
                bgcolor: (theme) =>
                    isHovered
                        ? theme.palette.info.main + '38'
                        : missing
                            ? 'transparent'
                            : isOffsetOrMasked
                                ? theme.palette.warning.light + '22'
                                : theme.palette.primary.light + '18',
                color: (theme) =>
                    missing
                        ? theme.palette.text.disabled
                        : isOffsetOrMasked
                            ? theme.palette.warning.dark
                            : theme.palette.primary.dark,
                boxShadow: isHovered
                    ? (theme) => `0 0 0 2px ${theme.palette.info.main}50`
                    : 'none',
                transition: 'border-color 100ms, background-color 100ms, box-shadow 100ms',
            }}
            onContextMenu={onContextMenu}
        >
            <Box
                sx={{
                    userSelect: 'none',
                    fontSize: 10,
                    fontWeight: 500,
                    lineHeight: 1.1,
                    fontStyle: modified && !missing ? 'italic' : 'normal',
                }}
            >
                {code}
            </Box>
            {resid != null && (
                <Box
                    sx={{
                        userSelect: 'none',
                        fontSize: 9,
                        lineHeight: 1.05,
                        color: 'text.secondary',
                    }}
                >
                    {resid}{icode || ''}
                </Box>
            )}
        </Box>
    );

    return (
        <Box
            sx={{
                width: `var(--pp-cell-w, ${CELL_WIDTH}px)`,
                minWidth: `var(--pp-cell-w, ${CELL_WIDTH}px)`,
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                '&:hover .template-mask-btn': {
                    opacity: 1,
                    pointerEvents: 'auto',
                },
            }}
        >
            {showControls && (
                <Tooltip title={masked ? 'Unmask residue' : 'Mask residue'}>
                    <Box
                        component="span"
                        className="template-mask-btn"
                        sx={{
                            position: 'absolute',
                            top: -20,
                            opacity: 0,
                            transition: 'opacity 120ms ease',
                            pointerEvents: 'none',
                            zIndex: 1,
                        }}
                    >
                        <IconButton
                            size="small"
                            onClick={onToggle}
                            sx={{ width: 6, height: 6, color: 'text.secondary' }}
                        >
                            {masked ? (
                                <VisibilityOutlinedIcon sx={{ width: 12, height: 12 }} />
                            ) : (
                                <VisibilityOffOutlinedIcon sx={{ width: 12, height: 12 }} />
                            )}
                        </IconButton>
                    </Box>
                </Tooltip>
            )}
            {status ? (
                <Tooltip title={status} placement="bottom" enterDelay={400}>
                    {cell}
                </Tooltip>
            ) : cell}
            {planColor ? (
                <Box
                    data-testid="plan-action-marker"
                    data-action={planAction}
                    aria-label={ACTION_SHORT_LABELS[planAction] || planAction}
                    sx={{
                        position: 'absolute',
                        bottom: 1,
                        left: '20%',
                        right: '20%',
                        height: 3,
                        borderRadius: 1,
                        bgcolor: planColor === 'grey' ? 'text.disabled' : `${planColor}.main`,
                        // Side chain only: dashed look (backbone kept); full rebuild: solid.
                        ...(planAction === 'rebuild_sidechain' ? {
                            backgroundImage: (theme) => `repeating-linear-gradient(90deg, transparent 0 3px, ${theme.palette.background.paper} 3px 5px)`,
                        } : {}),
                        pointerEvents: 'none',
                    }}
                />
            ) : null}
            {issueSeverity ? (
                <Box
                    aria-hidden
                    sx={{
                        position: 'absolute',
                        top: -2,
                        right: -1,
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        bgcolor: `${issueSeverity}.main`,
                        border: '1px solid',
                        borderColor: 'background.paper',
                        pointerEvents: 'none',
                    }}
                />
            ) : null}
        </Box>
    );
};
TemplateResidue.propTypes = {
    code: PropTypes.string,
    resid: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    icode: PropTypes.string,
    missing: PropTypes.bool,
    modified: PropTypes.bool,
    breakBefore: PropTypes.bool,
    issues: PropTypes.array,
    planResidue: PropTypes.object,
    kind: PropTypes.string,
    showControls: PropTypes.bool,
    masked: PropTypes.bool,
    onToggle: PropTypes.func,
    onContextMenu: PropTypes.func,
    isHovered: PropTypes.bool,
};

export default function TemplateSequence({
    mapping,
    maxResidueCount = null,
    hasScaffoldTemplate = false,
    sequenceIndex = null,
    onEditMapping,
    onOpenScaffoldDialog,
}) {
    // Designed sequence is empty: keep a stable, non-collapsing placeholder.
    if (hasScaffoldTemplate && typeof maxResidueCount === 'number' && maxResidueCount <= 0) {
        return (
            <Box sx={{ display: 'flex', alignItems: 'center', minHeight: CELL_HEIGHT + 4 }}>
                <Typography
                    variant="body2"
                    sx={{
                        color: 'text.secondary',
                        fontSize: 12,
                        userSelect: 'none',
                        px: 0.5,
                        whiteSpace: 'nowrap',
                    }}
                >
                    Input residues are required. Add monomers to anchor template mapping.
                </Typography>
            </Box>
        );
    }

    if (!hasScaffoldTemplate) {
        return (
            <Typography
                variant="body2"
                role="button"
                tabIndex={0}
                onClick={() => onOpenScaffoldDialog?.()}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpenScaffoldDialog?.(); }}
                sx={{
                    color: 'text.secondary',
                    cursor: onOpenScaffoldDialog ? 'pointer' : 'default',
                    '&:hover': onOpenScaffoldDialog ? { color: 'primary.main', textDecoration: 'underline' } : {},
                    transition: 'color 0.15s',
                    userSelect: 'none',
                }}
            >
                Upload a scaffold to enable mappings.
            </Typography>
        );
    }

    if (!mapping || !Array.isArray(mapping.templateResidues)) {
        return (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Template mappings are not available yet.
            </Typography>
        );
    }

    const isEnabled = mapping?.enabled === true;

    const offsetCount = Math.max(0, Number(mapping.offset) || 0);
    const trailingCapCount = Math.max(0, Number(mapping.trailingCapCount) || 0);
    const templateResidues = mapping.templateResidues;

    if (!templateResidues.length) {
        return (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                No template residues mapped yet.
            </Typography>
        );
    }
    const manualMaskSet = useMemo(
        () => new Set(mapping.manualMasks || []),
        [mapping.manualMasks],
    );
    const hoveredTemplateResidue = useHoveredTemplateResidue();
    const mappingBaseStart = useMemo(() => {
        const start = Number(mapping?.start);
        const end = Number(mapping?.end);
        if (!isEnabled) return null;
        if (!mapping?.chainId) return null;
        if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
        if (start < 1 || end < 1) return null;
        return Math.min(start, end);
    }, [isEnabled, mapping?.chainId, mapping?.start, mapping?.end]);



    // Number of AA positions in this chain (excluding caps).
    // If parent passes it via maxResidueCount, we use that;
    // otherwise fall back to the number of mapped residues.
    const aaSlots = useMemo(() => {
        if (typeof maxResidueCount === 'number' && maxResidueCount > 0) {
            return maxResidueCount;
        }
        return templateResidues.length;
    }, [maxResidueCount, templateResidues.length]);

    // Total visual cells = N-ter offset + all AA slots + optional C-ter caps.
    // const totalSlots = offsetCount + aaSlots + trailingCapCount;
    const totalSlots = aaSlots;


    const cells = useMemo(() => {
        // Pre-flight report issues by template slot index (only while the backend check is fresh).
        const reportIssuesByIndex = new Map();
        for (const pos of (Array.isArray(mapping?.report?.positions) ? mapping.report.positions : [])) {
            const issues = (pos?.issues || []).filter((i) => i.severity !== 'info');
            if (issues.length) reportIssuesByIndex.set(Number(pos.index), issues);
        }
        // Local rebuild actions by designed residue index (= cell index); only when the job runs mode A.
        const planByIndex = planIsLocalRebuild(mapping?.rebuildPlan) && typeof sequenceIndex === 'number'
            ? planResiduesByIndex(mapping.rebuildPlan, sequenceIndex)
            : new Map();

        const aaStart = offsetCount;
        // const aaEnd = offsetCount + aaSlots; // exclusive
        const aaEnd = aaSlots - trailingCapCount; // exclusive
        const capStart = aaEnd;

        return Array.from({ length: totalSlots }, (_, slotIdx) => {
            // 1) Leading offset cells (N-ter cap mapped as pure offset X's)
            if (slotIdx < offsetCount) {
                return { code: 'X', resid: null, kind: 'offset', masked: true };
            }

            // 2) AA region: mapped residues first, then unmapped '-'
            if (slotIdx >= aaStart && slotIdx < aaEnd) {
                const aaIdx = slotIdx - aaStart;

                if (aaIdx < templateResidues.length) {
                    const residue = templateResidues[aaIdx];
                    const masked = manualMaskSet.has(aaIdx);
                    const baseCode = residue.code || 'X';
                    const missing = residue.observed === false;

                    return {
                        code: masked && !missing ? '-' : baseCode,
                        resid: residue.resid,
                        icode: residue.icode || '',
                        kind: 'template',
                        templateIdx: aaIdx,
                        masked,
                        missing,
                        modified: !!residue.isModified,
                        breakBefore: !!residue.breakBefore,
                        issues: masked ? [] : (reportIssuesByIndex.get(aaIdx) || []),
                        planResidue: planByIndex.get(slotIdx) ?? null,
                    };
                }

                // AA beyond available template residues → unmapped
                return {
                    code: '-',
                    resid: null,
                    kind: 'unmapped',
                    templateIdx: null,
                    masked: false,
                };
            }

            // 3) C-terminal cap cells (fixed X at the very end, non-editable)
            if (slotIdx >= capStart) {
                const rel = slotIdx - capStart;
                if (rel < trailingCapCount) {
                    return {
                        code: 'X',
                        resid: null,
                        kind: 'cterm-cap',
                        templateIdx: null,
                        masked: true,
                        locked: true,
                    };
                }
            }

            // Fallback (should not normally hit)
            return { code: '-', resid: null, kind: 'pad', masked: false };
        });
    }, [totalSlots, offsetCount, aaSlots, templateResidues, manualMaskSet, trailingCapCount, mapping?.report, mapping?.rebuildPlan, sequenceIndex]);

    const canEdit = typeof sequenceIndex === 'number' && !!onEditMapping;

    const updateMasks = useCallback(
        (updater) => {
            if (!canEdit) return;
            const next = new Set(mapping.manualMasks || []);
            updater(next);
            onEditMapping(sequenceIndex, { manualMasks: Array.from(next) });
        },
        [canEdit, mapping?.manualMasks, onEditMapping, sequenceIndex],
    );

    const toggleResidueMask = useCallback(
        (templateIdx) => {
            updateMasks((set) => {
                if (set.has(templateIdx)) set.delete(templateIdx);
                else set.add(templateIdx);
            });
        },
        [updateMasks],
    );

    if (!cells.length) {
        return (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                No residues selected yet.
            </Typography>
        );
    }

    return (
        <Box
            sx={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: GRID_GAP,
                minHeight: CELL_HEIGHT,
                opacity: isEnabled ? 1 : 0.65,
                alignItems: 'center',
            }}
        >
            {cells.map((cell, idx) => {
                // Unresolved residues are never constrained: nothing to mask or focus.
                const showControls =
                    isEnabled &&
                    canEdit &&
                    cell.kind === 'template' &&
                    cell.templateIdx != null &&
                    !cell.missing &&
                    !cell.locked;

                const canFocus =
                    mappingBaseStart != null &&
                    isEnabled &&
                    cell.kind === 'template' &&
                    cell.templateIdx != null &&
                    !cell.missing &&
                    cell.resid != null;

                const onContextMenu = canFocus
                    ? (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        window.dispatchEvent(new CustomEvent('pp-focus-residue', {
                            detail: {
                                target: 'template',
                                chainId: mapping.chainId,
                                seqId: Number(cell.resid),
                                icode: cell.icode,
                            }
                        }));
                    }
                    : undefined;

                return (
                    <TemplateResidue
                        key={`template-residue-${idx}`}
                        code={cell.code}
                        resid={cell.resid}
                        icode={cell.icode}
                        missing={!!cell.missing}
                        modified={!!cell.modified}
                        breakBefore={!!cell.breakBefore}
                        issues={cell.issues || []}
                        planResidue={cell.planResidue ?? null}
                        kind={cell.kind}
                        showControls={showControls}
                        onContextMenu={onContextMenu}
                        masked={cell.masked}
                        onToggle={() =>
                            cell.templateIdx != null
                                ? toggleResidueMask(cell.templateIdx)
                                : undefined
                        }
                        isHovered={
                            hoveredTemplateResidue != null &&
                            cell.resid != null &&
                            !cell.missing &&
                            hoveredTemplateResidue.resid === cell.resid &&
                            (hoveredTemplateResidue.icode ?? '') === (cell.icode ?? '') &&
                            (!mapping.chainId || hoveredTemplateResidue.chainId === mapping.chainId)
                        }
                    />
                );
            })}
            {isEnabled ? (
                <TemplateMappingSummary
                    report={mapping.report}
                    plan={mapping.rebuildPlan ?? null}
                    preflight={mapping.preflight ?? null}
                    loading={!!mapping.reportLoading}
                    error={mapping.reportError}
                    onMaskPosition={canEdit ? (idx) => updateMasks((set) => set.add(idx)) : undefined}
                />
            ) : null}
        </Box>
    );
}

TemplateSequence.propTypes = {
    mapping: PropTypes.shape({
        enabled: PropTypes.bool,
        chainId: PropTypes.string,
        start: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
        end: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
        offset: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
        trailingCapCount: PropTypes.number,
        manualMasks: PropTypes.array,
        templateResidues: PropTypes.array,
        report: PropTypes.object,
        rebuildPlan: PropTypes.object,
        preflight: PropTypes.object,
        reportLoading: PropTypes.bool,
        reportError: PropTypes.string,
    }),
    maxResidueCount: PropTypes.number,
    hasScaffoldTemplate: PropTypes.bool,
    sequenceIndex: PropTypes.number,
    onEditMapping: PropTypes.func,
    onOpenScaffoldDialog: PropTypes.func,
};

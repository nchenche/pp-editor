import { useMemo } from 'react';
import PropTypes from 'prop-types';
import {
    Alert,
    Box,
    Chip,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Tooltip,
    Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningIcon from '@mui/icons-material/Warning';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';

import CauseChips from './CauseChips';
import {
    OUTCOME_COLORS,
    capNotices,
    crosslinkNotices,
    entriesOfType,
    formatSeconds,
    groupEmbedCalls,
    lastOfType,
    modeTitle,
    noticeLabel,
    noticeText,
    ssQualityChecks,
    summarizeEmbedCalls,
    validationCheckDetail,
} from '../../../utils/embedLog';
import { FIT_BIN_COLORS, FIT_BIN_LABELS, formatAngstrom } from '../../../utils/templateFit';

const cellSx = { px: 1, py: 0.5, fontSize: 12, verticalAlign: 'top' };
const headSx = { ...cellSx, fontWeight: 600, bgcolor: 'background.paper' };

function Section({ title, testId, children }) {
    return (
        <Box data-testid={testId} sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            <Typography variant="overline" sx={{ lineHeight: 1.5, color: 'text.secondary' }}>{title}</Typography>
            {children}
        </Box>
    );
}

Section.propTypes = {
    title: PropTypes.string.isRequired,
    testId: PropTypes.string,
    children: PropTypes.node,
};

function OutcomeChip({ outcome }) {
    if (!outcome) return <Typography variant="caption" sx={{ color: 'text.disabled' }}>—</Typography>;
    return (
        <Chip size="small" label={outcome} color={OUTCOME_COLORS[outcome] || 'default'} variant="outlined" sx={{ fontSize: 11, height: 20 }} />
    );
}

OutcomeChip.propTypes = { outcome: PropTypes.string };

function Stat({ label, value }) {
    return (
        <Box sx={{ minWidth: 88 }}>
            <Typography variant="caption" component="div" sx={{ color: 'text.secondary', lineHeight: 1.2 }}>{label}</Typography>
            <Typography variant="body2" component="div" sx={{ fontSize: 13, fontWeight: 500 }}>{value}</Typography>
        </Box>
    );
}

Stat.propTypes = { label: PropTypes.string.isRequired, value: PropTypes.node };

function SummaryCard({ log, live, glossary }) {
    const summary = log?.summary || null;
    const counts = useMemo(() => summarizeEmbedCalls(log?.entries), [log]);
    const mode = summary?.mode || log?.mode;
    const outcome = log?.outcome || summary?.outcome || (live ? 'running' : log?.job_state || null);
    const calls = summary?.embed_calls ?? counts.calls;
    const failed = summary?.failed_calls ?? counts.failedCalls;
    const conformers = summary?.conformers_obtained ?? counts.conformersObtained;
    const elapsed = summary?.wall_s ?? null;
    const failureTotals = summary?.failure_totals ?? counts.failureTotals;
    const syntheticTotals = summary?.synthetic_totals ?? counts.syntheticTotals;
    const fallbacks = Array.isArray(summary?.fallbacks) ? summary.fallbacks : entriesOfType(log?.entries, 'fallback');
    const hints = Array.isArray(summary?.hints) ? summary.hints : [];
    const truncated = !!(log?.truncated || summary?.truncated);

    return (
        <Paper variant="outlined" data-testid="embed-log-summary" sx={{ p: 1.25, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}>
                <Stat label="Mode" value={modeTitle(mode)} />
                <Stat label="Outcome" value={<OutcomeChip outcome={outcome} />} />
                <Stat label="Elapsed" value={elapsed != null ? formatSeconds(elapsed) : (live ? 'running…' : '—')} />
                <Stat label="Embedding calls" value={failed ? `${calls} (${failed} failed)` : String(calls)} />
                <Stat label="Conformers" value={String(conformers)} />
                {summary?.embed_s != null && <Stat label="Time in RDKit" value={formatSeconds(summary.embed_s)} />}
            </Box>

            <Box>
                <Typography variant="caption" component="div" sx={{ color: 'text.secondary', mb: 0.5 }}>Failure causes (all attempts)</Typography>
                <CauseChips counts={failureTotals} synthetic={syntheticTotals} glossary={glossary} emptyLabel="none recorded" />
            </Box>

            {fallbacks.length > 0 && (
                <Box data-testid="embed-log-fallbacks">
                    {fallbacks.map((f, i) => (
                        <Typography key={i} variant="body2" sx={{ fontSize: 12 }}>
                            Fallback: {modeTitle(f.from)} → {modeTitle(f.to)}{f.reason ? ` (${String(f.reason).replace(/_/g, ' ')})` : ''}
                        </Typography>
                    ))}
                </Box>
            )}

            {hints.map((h) => (
                <Alert key={h.code} severity="warning" sx={{ py: 0, fontSize: 12 }} data-testid={`embed-log-hint-${h.code}`}>
                    {h.message || h.code}
                </Alert>
            ))}

            {!summary && !live && log?.job_state && !['queued', 'running'].includes(log.job_state) && counts.calls > 0 && (
                <Alert severity="info" sx={{ py: 0, fontSize: 12 }} data-testid="embed-log-no-summary">
                    The worker has not written the final summary yet (a canceled job finishes its current RDKit call first). Reload in a moment.
                </Alert>
            )}

            {truncated && (
                <Alert severity="info" sx={{ py: 0, fontSize: 12 }}>
                    The log was capped at {log?.entries?.length ?? 0} of {log?.total_entries ?? '?'} entries; the totals above still count every call.
                </Alert>
            )}
        </Paper>
    );
}

SummaryCard.propTypes = { log: PropTypes.object, live: PropTypes.bool, glossary: PropTypes.object };

function rangeText(row) {
    const r = row.residueRange;
    if (Array.isArray(r) && r.length) return r.length > 1 ? `${r[0]}–${r[r.length - 1]}` : String(r[0]);
    return row.fragmentId ? '—' : 'whole molecule';
}

function CallsTable({ entries, glossary }) {
    const groups = useMemo(() => groupEmbedCalls(entries), [entries]);
    if (!groups.length) {
        return <Typography variant="body2" sx={{ fontSize: 12, color: 'text.secondary' }}>No embedding call recorded yet.</Typography>;
    }
    return (
        <TableContainer sx={{ maxHeight: 320, border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Table size="small" stickyHeader aria-label="embedding calls" data-testid="embed-log-calls">
                <TableHead>
                    <TableRow>
                        <TableCell sx={headSx}>Attempt</TableCell>
                        <TableCell sx={headSx}>Fragment</TableCell>
                        <TableCell sx={headSx}>Range</TableCell>
                        <TableCell sx={headSx} align="right">Conformers</TableCell>
                        <TableCell sx={headSx} align="right">Time</TableCell>
                        <TableCell sx={headSx}>Outcome</TableCell>
                        <TableCell sx={headSx}>Causes</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {groups.map((g) => g.rows.map((row, i) => (
                        <TableRow key={row.key} data-testid="embed-log-call-row">
                            {i === 0 && (
                                <TableCell sx={cellSx} rowSpan={g.rows.length}>
                                    {g.iteration == null ? '—' : `${g.iteration}${g.totalIterations != null ? `/${g.totalIterations}` : ''}`}
                                </TableCell>
                            )}
                            <TableCell sx={cellSx}>{row.fragmentId || '—'}</TableCell>
                            <TableCell sx={{ ...cellSx, whiteSpace: 'nowrap' }}>{rangeText(row)}</TableCell>
                            <TableCell sx={cellSx} align="right">
                                {row.obtained}/{row.requested}{row.calls > 1 ? ` (${row.calls} calls)` : ''}
                            </TableCell>
                            <TableCell sx={{ ...cellSx, whiteSpace: 'nowrap' }} align="right">{formatSeconds(row.elapsedS)}</TableCell>
                            <TableCell sx={cellSx}><OutcomeChip outcome={row.outcome} /></TableCell>
                            <TableCell sx={cellSx}>
                                <CauseChips counts={row.failureCounts} synthetic={row.syntheticCauses} glossary={glossary} emptyLabel="—" />
                            </TableCell>
                        </TableRow>
                    )))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

CallsTable.propTypes = { entries: PropTypes.array, glossary: PropTypes.object };

function RebuildPlanLine({ plan }) {
    if (!plan) return null;
    const c = plan.counts || {};
    const nFrag = (plan.fragments || []).length;
    return (
        <Typography variant="body2" sx={{ fontSize: 12 }} data-testid="embed-log-rebuild-plan">
            Rebuild plan: {plan.n_targets ?? 0} target residue(s) of {plan.n_residues ?? '?'} in {nFrag} fragment(s) — keep {c.keep ?? 0},
            {' '}rebuild side chain {c.rebuild_sidechain ?? 0}, rebuild {c.rebuild_full ?? 0}, unmapped {c.unmapped ?? 0}
            {Array.isArray(plan.route_reasons) && plan.route_reasons.length ? ` · routed: ${plan.route_reasons.join(', ')}` : ''}
        </Typography>
    );
}

RebuildPlanLine.propTypes = { plan: PropTypes.object };

function FragmentsTable({ results }) {
    if (!results.length) return null;
    return (
        <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Table size="small" aria-label="rebuilt fragments" data-testid="embed-log-fragments">
                <TableHead>
                    <TableRow>
                        <TableCell sx={headSx}>Fragment</TableCell>
                        <TableCell sx={headSx}>Residues</TableCell>
                        <TableCell sx={headSx}>Targets</TableCell>
                        <TableCell sx={headSx} align="right">Conformers</TableCell>
                        <TableCell sx={headSx}>Chosen conformer</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {results.map((f) => {
                        const ch = f.chosen || {};
                        const res = Array.isArray(f.residues) ? f.residues : [];
                        return (
                            <TableRow key={`${f.fragment_id}:${f.seq}`}>
                                <TableCell sx={cellSx}>{f.fragment_id}{f.retried ? ' (retried)' : ''}</TableCell>
                                <TableCell sx={{ ...cellSx, whiteSpace: 'nowrap' }}>
                                    {res.length ? (
                                        <Tooltip title={res.join(' ')} arrow><span>{res.length > 1 ? `${res[0]}–${res[res.length - 1]}` : res[0]}</span></Tooltip>
                                    ) : '—'}
                                </TableCell>
                                <TableCell sx={cellSx}>{(f.targets || []).join(', ') || '—'}</TableCell>
                                <TableCell sx={cellSx} align="right">{f.conformers ?? '—'}</TableCell>
                                <TableCell sx={cellSx}>
                                    #{ch.conf_id ?? '?'} · score {ch.score ?? '—'} · anchor RMSD {ch.anchor_rmsd ?? '—'} Å · clash {ch.clash_score ?? '—'}
                                    {Array.isArray(ch.flags) && ch.flags.length ? ` · ${ch.flags.join(', ')}` : ''}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

FragmentsTable.propTypes = { results: PropTypes.array.isRequired };

function PreflightBlock({ preflight }) {
    if (!preflight) return null;
    const conflicts = Array.isArray(preflight.conflicts) ? preflight.conflicts : [];
    const cis = Array.isArray(preflight.cis_bonds) ? preflight.cis_bonds : [];
    if (!conflicts.length && !cis.length) {
        return <Typography variant="body2" sx={{ fontSize: 12 }}>Pre-flight: no template distance conflict.</Typography>;
    }
    const worst = [...conflicts].sort((a, b) => (Number(b.violation) || 0) - (Number(a.violation) || 0)).slice(0, 5);
    return (
        <Box data-testid="embed-log-preflight">
            {conflicts.length > 0 && (
                <Typography variant="body2" sx={{ fontSize: 12 }}>
                    Pre-flight: {conflicts.length} template distance(s) outside the molecule&apos;s limits; largest:
                </Typography>
            )}
            {worst.map((c, i) => (
                <Typography key={i} variant="caption" component="div" sx={{ fontFamily: 'monospace', pl: 1 }}>
                    {c.label_i ?? c.i} – {c.label_j ?? c.j}: {c.distance ?? c.d} Å (limits {c.lower ?? c.lb}–{Number(c.upper ?? c.ub) >= 1000 ? '∞' : (c.upper ?? c.ub)}){c.kind ? ` · ${c.kind}` : ''}
                </Typography>
            ))}
            {cis.length > 0 && (
                <Typography variant="body2" sx={{ fontSize: 12 }}>Cis peptide bonds in the template: {cis.length}</Typography>
            )}
        </Box>
    );
}

PreflightBlock.propTypes = { preflight: PropTypes.object };

function ValidationBlock({ validations }) {
    if (!validations.length) return null;
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }} data-testid="embed-log-validation">
            {validations.map((v) => (
                <Box key={v.seq}>
                    <Typography variant="body2" sx={{ fontSize: 12, fontWeight: 500 }}>
                        {v.scope === 'fragment' ? `Fragment ${v.fragment_id}` : 'Final structure'}
                        {validations.length > 1 && v.round != null ? `, round ${v.round}` : ''}: {v.passed === false ? 'failed' : 'passed'}
                        {Array.isArray(v.failing_fragments) && v.failing_fragments.length ? ` (failing: ${v.failing_fragments.join(', ')})` : ''}
                    </Typography>
                    {(v.checks || []).map((c) => {
                        const Icon = c.passed ? CheckCircleIcon : (c.severity === 'error' ? ErrorOutlineIcon : WarningIcon);
                        const color = c.passed ? 'success.main' : (c.severity === 'error' ? 'error.main' : 'warning.main');
                        const status = c.passed ? 'pass' : (c.severity === 'error' ? 'fail' : 'warn');
                        return (
                            <Box key={c.name} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, pl: 1 }} data-testid={`validation-check-${c.name}`} data-status={status}>
                                <Icon sx={{ fontSize: 16, color }} titleAccess={status} />
                                <Typography variant="caption" sx={{ fontWeight: 600 }}>{String(c.name).replace(/_/g, ' ')}</Typography>
                                <Typography variant="caption" sx={{ color: 'text.secondary' }}>{validationCheckDetail(c)}</Typography>
                            </Box>
                        );
                    })}
                </Box>
            ))}
        </Box>
    );
}

ValidationBlock.propTypes = { validations: PropTypes.array.isRequired };

const STATUS_ICON = {
    pass: [CheckCircleIcon, 'success.main'],
    warn: [WarningIcon, 'warning.main'],
    fail: [ErrorOutlineIcon, 'error.main'],
    info: [InfoOutlinedIcon, 'text.secondary'],
};

function SSQualityBlock({ quality }) {
    const checks = ssQualityChecks(quality);
    if (!checks.length) return null;
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }} data-testid="embed-log-ss-quality">
            <Typography variant="body2" sx={{ fontSize: 12, fontWeight: 500 }}>
                Method: {quality.method === 'legacy' ? 'legacy (pregenerated backbone)' : 'ideal segments'}
            </Typography>
            {checks.map((c) => {
                const [Icon, color] = STATUS_ICON[c.status] || STATUS_ICON.info;
                return (
                    <Box key={c.name} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, pl: 1 }} data-testid={`ss-quality-${c.name}`} data-status={c.status}>
                        <Icon sx={{ fontSize: 16, color }} titleAccess={c.status} />
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>{c.label}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{c.text}</Typography>
                    </Box>
                );
            })}
        </Box>
    );
}

SSQualityBlock.propTypes = { quality: PropTypes.object.isRequired };

const fitStat = (s) => (s ? `${formatAngstrom(s.rmsd)} (max ${formatAngstrom(s.max)}, ${s.n} atoms)` : '–');

function TemplateFitBlock({ fit }) {
    const worst = Array.isArray(fit.worst_residues) ? fit.worst_residues : [];
    const bins = fit.bins || {};
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }} data-testid="embed-log-template-fit">
            <Typography variant="body2" sx={{ fontSize: 12 }}>
                Backbone RMSD {fitStat(fit.backbone)} · side chain {fitStat(fit.side_chain)}
            </Typography>
            <Typography variant="body2" sx={{ fontSize: 12, color: 'text.secondary' }}>
                Kept atoms {fitStat(fit.kept)} · rebuilt/edited residues: {fit.focus?.n_residues ?? 0}
                {fit.focus?.side_chain || fit.focus?.backbone
                    ? ` (backbone ${formatAngstrom(fit.focus?.backbone?.rmsd)}, side chain ${formatAngstrom(fit.focus?.side_chain?.rmsd)})`
                    : ''}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1.5 }}>
                {['good', 'fair', 'poor'].map((bin) => (
                    <Box key={bin} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }} data-testid={`embed-log-fit-bin-${bin}`}>
                        <Box component="span" sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: `#${FIT_BIN_COLORS[bin].toString(16).padStart(6, '0')}` }} />
                        <Typography variant="caption">{FIT_BIN_LABELS[bin]}: {bins[bin] ?? 0}</Typography>
                    </Box>
                ))}
            </Box>
            {worst.length > 0 && (
                <TableContainer component={Paper} variant="outlined">
                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell sx={headSx}>Residue</TableCell>
                                <TableCell sx={headSx}>Template</TableCell>
                                <TableCell sx={headSx}>Deviation</TableCell>
                                <TableCell sx={headSx}>Worst atom</TableCell>
                                <TableCell sx={headSx}>Notes</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {worst.map((r) => (
                                <TableRow key={r.label} data-testid="embed-log-fit-residue">
                                    <TableCell sx={cellSx}>{r.label}</TableCell>
                                    <TableCell sx={cellSx}>{r.template || '–'}</TableCell>
                                    <TableCell sx={cellSx}>{formatAngstrom(r.deviation)}</TableCell>
                                    <TableCell sx={cellSx}>
                                        {r.worst_atom ? `${r.worst_atom.name} ${formatAngstrom(r.worst_atom.distance)}` : '–'}
                                    </TableCell>
                                    <TableCell sx={cellSx}>
                                        {[r.edited && 'edited (backbone only)', r.rebuilt && 'rebuilt', r.action].filter(Boolean).join(' · ')}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </Box>
    );
}

TemplateFitBlock.propTypes = { fit: PropTypes.object.isRequired };

function MinimizationLines({ items }) {
    if (!items.length) return null;
    return (
        <Box data-testid="embed-log-minimization">
            {items.map((m) => (
                <Typography key={m.seq} variant="body2" sx={{ fontSize: 12 }}>
                    {items.length > 1 && m.round != null ? `Round ${m.round}: ` : ''}
                    {m.skipped
                        ? `skipped (${m.fallback_reason || 'no force field'})`
                        : `${m.force_field || 'force field'} · ${m.converged ? 'converged' : 'not converged'} after ${m.n_iter ?? '?'} steps · energy ${m.energy_before ?? '—'} → ${m.energy_after ?? '—'} · ${m.restrained_atoms ?? 0} restrained atoms`}
                </Typography>
            ))}
        </Box>
    );
}

MinimizationLines.propTypes = { items: PropTypes.array.isRequired };

function NoticesBlock({ caps, crosslinks, notices, failures, retries }) {
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }} data-testid="embed-log-notices">
            {failures.map((f) => (
                <Alert key={f.seq} severity="error" sx={{ py: 0, fontSize: 12 }}>
                    Fragment {f.fragment_id || '?'}: {f.message || f.reason}
                </Alert>
            ))}
            {retries.map((r) => (
                <Alert key={r.seq} severity="warning" sx={{ py: 0, fontSize: 12 }}>
                    Fragment {r.fragment_id}: next conformer tried after {String(r.reason || '').replace(/_/g, ' ')}
                    {Array.isArray(r.checks) && r.checks.length ? ` (${r.checks.join(', ')})` : ''}
                </Alert>
            ))}
            {caps.map((c, i) => (
                <Typography key={`cap-${i}`} variant="body2" sx={{ fontSize: 12 }} data-testid="embed-log-cap">
                    Cap{c.fragmentId ? ` on ${c.fragmentId}` : ''}: {c.cap || 'synthetic'}{c.side ? ` (${c.side}-side)` : ''}{c.residue ? ` at ${c.residue}` : ''}
                    {c.reason ? ` — ${String(c.reason).replace(/_/g, ' ')}` : ''}
                </Typography>
            ))}
            {crosslinks.map((x, i) => (
                <Typography key={`xl-${i}`} variant="body2" sx={{ fontSize: 12 }} data-testid="embed-log-crosslink">
                    Crosslink{x.fragmentId ? ` in ${x.fragmentId}` : ''}: {x.kind || 'link'}{x.partner ? ` to ${x.partner}` : ''}{x.handling ? ` (${x.handling})` : ''}
                </Typography>
            ))}
            {notices.map((n) => {
                const details = noticeText(n);
                return (
                    <Typography key={n.seq} variant="body2" sx={{ fontSize: 12 }} data-testid={`embed-log-notice-${n.code}`}>
                        <strong>{noticeLabel(n.code)}</strong>
                        {details.length ? <span style={{ opacity: 0.8 }}> — {details.join(' · ')}</span> : null}
                    </Typography>
                );
            })}
        </Box>
    );
}

NoticesBlock.propTypes = {
    caps: PropTypes.array.isRequired,
    crosslinks: PropTypes.array.isRequired,
    notices: PropTypes.array.isRequired,
    failures: PropTypes.array.isRequired,
    retries: PropTypes.array.isRequired,
};

/** Embedding log of one job (GET …/embed_log payload). */
export default function EmbeddingLogView({ log, live = false, glossary = {} }) {
    const entries = useMemo(() => (Array.isArray(log?.entries) ? log.entries : []), [log]);
    const plan = lastOfType(entries, 'rebuild_plan');
    const preflight = lastOfType(entries, 'preflight');
    const fragmentResults = entriesOfType(entries, 'fragment_result');
    const minimizations = entriesOfType(entries, 'minimization');
    const validations = entriesOfType(entries, 'validation');
    const ssQuality = lastOfType(entries, 'ss_quality');
    const templateFit = lastOfType(entries, 'template_fit');
    const noticeLists = useMemo(() => ({
        caps: capNotices(entries),
        crosslinks: crosslinkNotices(entries),
        notices: entriesOfType(entries, 'notice'),
        failures: entriesOfType(entries, 'fragment_failure'),
        retries: entriesOfType(entries, 'fragment_retry'),
    }), [entries]);
    const hasNotices = Object.values(noticeLists).some((list) => list.length > 0);

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <SummaryCard log={log} live={live} glossary={glossary} />

            {(plan || preflight) && (
                <Section title="Template" testId="embed-log-template">
                    <RebuildPlanLine plan={plan} />
                    <PreflightBlock preflight={preflight} />
                </Section>
            )}

            <Section title="Embedding calls">
                <CallsTable entries={entries} glossary={glossary} />
            </Section>

            {fragmentResults.length > 0 && (
                <Section title="Rebuilt fragments">
                    <FragmentsTable results={fragmentResults} />
                </Section>
            )}

            {templateFit && (
                <Section title="Template fit" testId="embed-log-template-fit-section">
                    <TemplateFitBlock fit={templateFit} />
                </Section>
            )}

            {ssQuality && (
                <Section title="Secondary structure" testId="embed-log-ss">
                    <SSQualityBlock quality={ssQuality} />
                </Section>
            )}

            {(minimizations.length > 0 || validations.length > 0) && (
                <Section title="Minimisation and validation">
                    <MinimizationLines items={minimizations} />
                    <ValidationBlock validations={validations} />
                </Section>
            )}

            {hasNotices && (
                <Section title="Notices">
                    <NoticesBlock {...noticeLists} />
                </Section>
            )}
        </Box>
    );
}

EmbeddingLogView.propTypes = {
    log: PropTypes.object,
    live: PropTypes.bool,
    glossary: PropTypes.object,
};

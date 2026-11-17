import { useMemo } from 'react';
import PropTypes from 'prop-types';
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    Tooltip,
    Typography,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import RefreshIcon from '@mui/icons-material/Refresh';

import { DB_NAME } from '../../../config';
import { useEmbedLog } from '../../../hooks/useEmbedLog';
import { useEmbeddingOptionsSchema } from '../../../hooks/useEmbeddingOptionsSchema';
import { getConformerJobEmbedLogUrl } from '../../../utils/conformerJobsApi';
import { causeGlossary } from '../../../utils/embedLog';
import EmbeddingLogView from './EmbeddingLogView';

/**
 * Embedding log of a conformer job. Pass `log` to show a log already polled by the caller (the
 * running job of useConformerJob); otherwise the dialog fetches it when opened, and keeps polling
 * with `since_seq` while `live`.
 */
export default function EmbeddingLogDialog({
    open,
    onClose,
    jobId,
    jobName = null,
    log: externalLog = null,
    live = false,
    failureCauses = null,
    dbName = DB_NAME,
    sessionId,
    baseUrlOverride,
}) {
    const { schema } = useEmbeddingOptionsSchema();
    const glossary = useMemo(
        () => causeGlossary(failureCauses || schema?.failure_causes),
        [failureCauses, schema],
    );

    const own = useEmbedLog({
        jobId,
        enabled: !!open && !!jobId && !externalLog,
        live: !!live && !externalLog,
        dbName,
        sessionId,
        baseUrlOverride,
    });
    const log = externalLog || own.log;

    const downloadUrl = useMemo(
        () => (jobId ? getConformerJobEmbedLogUrl({ jobId, download: true, dbName, sessionId, baseUrlOverride }) : null),
        [baseUrlOverride, dbName, jobId, sessionId],
    );

    const hasEntries = Array.isArray(log?.entries) && log.entries.length > 0;
    const title = jobName ? `Embedding log — ${jobName}` : 'Embedding log';

    return (
        <Dialog open={!!open} onClose={onClose} maxWidth="md" fullWidth scroll="paper" aria-labelledby="embedding-log-title">
            <DialogTitle id="embedding-log-title" sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="h6" component="span" sx={{ fontSize: 16 }}>{title}</Typography>
                    {jobId && (
                        <Typography variant="caption" component="div" sx={{ color: 'text.secondary', fontFamily: 'monospace' }}>
                            {jobId}{live ? ' · live' : ''}
                        </Typography>
                    )}
                </Box>
                {!externalLog && !live && (
                    <Tooltip title="Reload">
                        <span>
                            <IconButton size="small" onClick={() => own.refresh()} disabled={own.loading} aria-label="Reload log">
                                <RefreshIcon fontSize="small" />
                            </IconButton>
                        </span>
                    </Tooltip>
                )}
            </DialogTitle>
            <DialogContent dividers>
                {!externalLog && own.error && (
                    <Alert severity="error" sx={{ mb: 1, fontSize: 12 }}>{own.error}</Alert>
                )}
                {!log && !externalLog && own.loading && (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                        <CircularProgress size={28} />
                    </Box>
                )}
                {log && (hasEntries || log.summary) && (
                    <EmbeddingLogView log={log} live={live} glossary={glossary} />
                )}
                {log && !hasEntries && !log.summary && (
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        {live || log.job_state === 'queued' || log.job_state === 'running'
                            ? 'No embedding call recorded yet.'
                            : 'This job has no embedding log (it may predate logging, or failed before embedding).'}
                    </Typography>
                )}
            </DialogContent>
            <DialogActions>
                <Button
                    size="small"
                    startIcon={<DownloadIcon fontSize="small" />}
                    component="a"
                    href={downloadUrl || undefined}
                    download={jobId ? `pepedit-embed-log-${jobId}.json` : undefined}
                    disabled={!downloadUrl}
                    data-testid="embed-log-download"
                >
                    Download JSON
                </Button>
                <Box sx={{ flex: 1 }} />
                <Button size="small" onClick={onClose}>Close</Button>
            </DialogActions>
        </Dialog>
    );
}

EmbeddingLogDialog.propTypes = {
    open: PropTypes.bool,
    onClose: PropTypes.func.isRequired,
    jobId: PropTypes.string,
    jobName: PropTypes.string,
    log: PropTypes.object,
    live: PropTypes.bool,
    failureCauses: PropTypes.array,
    dbName: PropTypes.string,
    sessionId: PropTypes.string,
    baseUrlOverride: PropTypes.string,
};

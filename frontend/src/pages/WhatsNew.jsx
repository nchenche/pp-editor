/* eslint-disable react/prop-types */
import { useEffect, useState } from 'react';
import { Box, Chip, Divider, Typography } from '@mui/material';

import CHANGELOG from '../data/changelog';
import { APP_VERSION } from '../config';
import { fetchComponentVersions } from '../utils/versionApi';

const COMPONENT_LABELS = [
    ['api', 'API'],
    ['pypeptdb', 'pypeptdb'],
    ['rdkit', 'RDKit'],
    ['python', 'Python'],
];

function formatDate(iso) {
    if (!iso) return 'Upcoming';
    const d = new Date(`${iso}T00:00:00`);
    return Number.isNaN(d.getTime())
        ? iso
        : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function Release({ release, isCurrent }) {
    return (
        <Box component="section" id={`v${release.version}`} sx={{ mb: 5 }}>
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5, flexWrap: 'wrap', mb: 2 }}>
                <Typography variant="h5" component="h2" sx={{ fontWeight: 700 }}>
                    v{release.version}
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {formatDate(release.date)}
                    {release.api && ` · with API ${release.api}`}
                </Typography>
                {isCurrent && <Chip label="Current" size="small" color="primary" variant="outlined" />}
            </Box>
            {release.highlights.map((h) => (
                <Box key={h.title} sx={{ mb: 2 }}>
                    <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
                        {h.title}
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                        {h.text}
                    </Typography>
                </Box>
            ))}
        </Box>
    );
}

function ComponentVersions() {
    const [versions, setVersions] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        fetchComponentVersions({ signal: controller.signal })
            .then(setVersions)
            .catch(() => setVersions(null));
        return () => controller.abort();
    }, []);

    if (!versions) return null;
    const parts = COMPONENT_LABELS
        .filter(([key]) => versions[key])
        .map(([key, label]) => `${label} ${versions[key]}`);
    if (parts.length === 0) return null;

    return (
        <Typography variant="caption" component="p" sx={{ color: 'text.disabled', fontFamily: 'monospace' }}>
            Server components: {parts.join(' · ')}
        </Typography>
    );
}

const WhatsNew = () => (
    <Box
        component="main"
        sx={{
            flex: 1,
            overflowY: 'auto',
            bgcolor: 'background.default',
            px: { xs: 2, md: 5 },
            py: { xs: 2, md: 4 },
        }}
    >
        <Box sx={{ maxWidth: 820, mx: 'auto' }}>
            <Typography variant="h3" component="h1" sx={{ fontWeight: 800, mb: 1 }}>
                What&apos;s new
            </Typography>
            <Typography variant="h6" sx={{ color: 'text.secondary', fontWeight: 400, mb: 3 }}>
                Changes in each release of PEP-EDIT. You are using v{APP_VERSION}.
            </Typography>
            <Divider sx={{ mb: 4 }} />

            {CHANGELOG.map((release) => (
                <Release key={release.version} release={release} isCurrent={release.version === APP_VERSION} />
            ))}

            <Divider sx={{ mb: 2 }} />
            <ComponentVersions />
        </Box>
    </Box>
);

export default WhatsNew;

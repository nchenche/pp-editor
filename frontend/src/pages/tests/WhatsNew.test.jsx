import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';

vi.mock('../../utils/versionApi', () => ({
    fetchComponentVersions: vi.fn(),
}));

import { fetchComponentVersions } from '../../utils/versionApi';
import CHANGELOG from '../../data/changelog';
import WhatsNew from '../WhatsNew';

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('WhatsNew', () => {
    it('lists every release with its highlights', async () => {
        fetchComponentVersions.mockRejectedValue(new Error('offline'));
        render(<WhatsNew />);

        for (const release of CHANGELOG) {
            expect(screen.getByRole('heading', { name: `v${release.version}` })).toBeInTheDocument();
            if (release.api) {
                expect(screen.getByText(new RegExp(`with API ${release.api.replace(/\./g, '\\.')}$`))).toBeInTheDocument();
            }
            for (const h of release.highlights) {
                expect(screen.getByRole('heading', { name: h.title })).toBeInTheDocument();
            }
        }
    });

    it('marks the release matching package.json as current', () => {
        fetchComponentVersions.mockRejectedValue(new Error('offline'));
        render(<WhatsNew />);

        const current = screen.getByText('Current').closest('section');
        expect(current).toHaveAttribute('id', `v${__APP_VERSION__}`);
    });

    it('shows the server component versions when the API answers', async () => {
        fetchComponentVersions.mockResolvedValue({ api: '2.0.0', pypeptdb: '1.0.0', rdkit: '2025.09.1', python: null });
        render(<WhatsNew />);

        expect(await screen.findByText(/Server components: API 2\.0\.0 · pypeptdb 1\.0\.0 · RDKit 2025\.09\.1$/)).toBeInTheDocument();
    });

    it('hides the server line when the API is unreachable', async () => {
        fetchComponentVersions.mockRejectedValue(new Error('offline'));
        render(<WhatsNew />);

        await vi.waitFor(() => expect(fetchComponentVersions).toHaveBeenCalled());
        expect(screen.queryByText(/Server components/)).not.toBeInTheDocument();
    });
});

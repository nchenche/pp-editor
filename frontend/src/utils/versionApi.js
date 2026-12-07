import { API_BASE_URL } from '../config';
import { apiFetchNoOwner } from './api';

export const VERSION_URL = '/api/core/version';

/**
 * GET the deployed backend component versions.
 * @returns {Promise<{api: string|null, pypeptdb: string|null, rdkit: string|null, python: string|null}>}
 */
export async function fetchComponentVersions({ baseUrl = API_BASE_URL, signal } = {}) {
    const res = await apiFetchNoOwner(`${baseUrl ?? ''}${VERSION_URL}`, { method: 'GET', signal });
    const body = await res.json().catch(() => null);
    if (!res.ok || body?.status !== 'success' || !body?.data) {
        throw new Error(`Version request failed (status ${res.status})`);
    }
    return body.data;
}

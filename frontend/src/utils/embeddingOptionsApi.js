import { API_BASE_URL } from '../config';
import { apiFetchNoOwner } from './api';

export const EMBEDDING_OPTIONS_SCHEMA_URL = '/api/core/molecules/embedding_options/schema';
export const EMBEDDING_OPTIONS_VALIDATE_URL = '/api/core/molecules/embedding_options/validate';

/**
 * GET the options schema. With `etag`, sends If-None-Match; a 304 returns `{ notModified: true }`.
 * @returns {Promise<{ notModified: boolean, etag: string|null, data: object|null }>}
 */
export async function fetchEmbeddingOptionsSchema({ etag, baseUrl = API_BASE_URL, signal } = {}) {
    const res = await apiFetchNoOwner(`${baseUrl ?? ''}${EMBEDDING_OPTIONS_SCHEMA_URL}`, {
        method: 'GET',
        headers: etag ? { 'If-None-Match': etag } : undefined,
        signal,
    });
    if (res.status === 304) return { notModified: true, etag: etag ?? null, data: null };
    const body = await res.json().catch(() => null);
    if (!res.ok || body?.status !== 'success' || !body?.data) {
        throw new Error(body?.message || `Options schema request failed (status ${res.status})`);
    }
    return { notModified: false, etag: res.headers?.get?.('ETag') ?? null, data: body.data };
}

/**
 * POST options to the validate endpoint (no job is started).
 * @returns {Promise<{ ok: boolean, status: number, data: object|null, errors: {path: string, message: string}[], message: string|null }>}
 */
export async function validateEmbeddingOptions({ endpoint, embeddingOptions, baseUrl = API_BASE_URL, signal } = {}) {
    const res = await apiFetchNoOwner(`${baseUrl ?? ''}${EMBEDDING_OPTIONS_VALIDATE_URL}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, embedding_options: embeddingOptions ?? {} }),
        signal,
    });
    const body = await res.json().catch(() => null);
    const errors = Array.isArray(body?.data?.errors) ? body.data.errors : [];
    return {
        ok: res.ok && body?.status === 'success',
        status: res.status,
        data: res.ok ? body?.data ?? null : null,
        errors,
        message: res.ok ? null : body?.message || `Validation request failed (status ${res.status})`,
    };
}

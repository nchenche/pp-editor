import { useCallback, useState } from 'react';

export const EMBEDDING_OPTIONS_SETTINGS_STORAGE_KEY = 'pp-editor:embedding-options:v1';

function readSettings() {
    try {
        const raw = window?.localStorage?.getItem(EMBEDDING_OPTIONS_SETTINGS_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

/**
 * Saved 3D generation options: `{ preset, <section>: {field: value} }` holding only the values that differ
 * from the preset (see utils/embeddingOptions.valuesToSettings), persisted in localStorage.
 */
export function useEmbeddingOptionsSettings() {
    const [settings, setSettingsState] = useState(readSettings);

    const setSettings = useCallback((next) => {
        const value = next && typeof next === 'object' ? next : {};
        setSettingsState(value);
        try {
            window?.localStorage?.setItem(EMBEDDING_OPTIONS_SETTINGS_STORAGE_KEY, JSON.stringify(value));
        } catch {
            // ignore
        }
    }, []);

    return [settings, setSettings];
}

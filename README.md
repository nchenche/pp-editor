# pp-editor

PEP-EDIT web interface (React, Vite). The code lives in `frontend/`:

```bash
cd frontend
npm install
npm run dev      # dev server (proxies /api to VITE_API_BASE_URL, default http://localhost:5000)
npm test         # vitest
npm run build    # production build in frontend/dist
```

## Versions and releases

pp-editor is versioned on its own (SemVer, tags `vX.Y.Z`). The version in `frontend/package.json`
is built into the app and shown in the footer. The release notes users see on the *What's new* page
are in `frontend/src/data/changelog.js`: add an entry at the top for each release.

The release and deployment checklist for all PEP-EDIT repositories is in pypept-api:
`docs/dev/releasing.md`.

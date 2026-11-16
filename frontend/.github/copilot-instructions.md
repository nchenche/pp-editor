# Copilot instructions for pp-editor/frontend

The PEP-EDIT frontend. The git repository root is `/home/nche/projects/pp-editor`, whose `.github/copilot-instructions.md` gives the project-level context.

## Stack and commands
- React 18 + Vite, MUI 6 (compact, customised theme in `src/theme/`), react-hook-form, plus Tailwind/daisyUI in places.
- Commands, run from this folder:
  - Development server: `npm run dev`
  - Tests: `npm test` (vitest + Testing Library; setup in `test/setup.js`, mocks in `test/mocks/`)
  - Lint: `npm run lint` (`--max-warnings 0`)
  - Build: `npm run build`
- Backend: `/home/nche/projects/pypept-api`. Conformer jobs report progress by polling the job document; there is no SSE or websocket in production.

## Multi-session work (workstreams)
- Frontend steps of larger features are planned and tracked in the backend repository:
  - Protocol: `/home/nche/projects/pypept-api/docs/dev/work/README.md`
  - Index of workstreams: `/home/nche/projects/pypept-api/docs/dev/work/INDEX.md`
  - Per-workstream files: `/home/nche/projects/pypept-api/docs/dev/work/<slug>/plan.md` and `status.md`. For example, the embedding refactor's frontend PRs 10–12 are described in its plan §9 and §11.
- When the user says "next" or "continue", or names a workstream or step, read the index and the workstream's `status.md` first. Do **one** step, validate it with `npm test` and `npm run lint`, then update `status.md` and `INDEX.md` in pypept-api before ending the session. Commit them there.

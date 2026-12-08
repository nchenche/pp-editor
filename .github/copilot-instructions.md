# Copilot instructions for pp-editor

PEP-EDIT web application, root of the repository.

## Layout
- `frontend/`: the React application. When working there, follow `frontend/.github/copilot-instructions.md`, which covers the stack and commands.
- `specifications/`: product specifications and documentation drafts.
- The backend lives in a separate repository: `/home/nche/projects/pypept-api` (Flask + Celery + MongoDB + RDKit). Frontend API calls go to its `/api/core`, `/api/db`, `/api/structures` and related Blueprints.

## Multi-session work (workstreams)
- Larger fixes and improvements that span the backend and this frontend are tracked as **workstreams** in the backend repository, not here:
  - Protocol: `/home/nche/projects/pypept-api/docs/dev/work/README.md`
  - Index of workstreams: `/home/nche/projects/pypept-api/docs/dev/work/INDEX.md`
  - Each workstream has `plan.md` (design and decisions) and `status.md` (progress, handoff, next step) in `/home/nche/projects/pypept-api/docs/dev/work/<slug>/`.
- When the user says "next" or "continue", or names a workstream or step, read the index, then the workstream's `status.md`, then only the plan sections it cites. Do **one** step. Before ending the session, update that `status.md` and `INDEX.md` in pypept-api. Commit them there, separately from the commits in this repository.
- The prompt files `/work-next`, `/work-handoff` and `/work-new` live in `/home/nche/projects/pypept-api/.github/prompts/`. They are only available as slash commands when pypept-api is open, so in this repository follow the same protocol by hand.

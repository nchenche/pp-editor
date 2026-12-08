/**
 * User-facing release notes of the PEP-EDIT website (pp-editor), shown on the What's new page.
 *
 * This is the full history, newest first: at each pp-editor release, add a new entry at the top
 * and keep the older ones (pypept-api docs/dev/releasing.md). Write for users, no commit ids.
 * - `version`: the pp-editor version (`frontend/package.json`).
 * - `date`: ISO `YYYY-MM-DD`, or null while the release is not out yet.
 * - `api`: the pypept-api version deployed with this release (versioned separately), or null.
 */
const CHANGELOG = [
    {
        version: '2.0.0',
        date: null,
        api: '2.0.0',
        highlights: [
            {
                title: 'More reliable 3D generation',
                text: 'Long peptides and template-based jobs that used to fail now succeed. With a template, only the residues that differ from it are rebuilt; the rest keeps the template geometry. Embedding options can be set in the editor, and each job has a log that explains any failure.',
            },
            {
                title: 'Faster, better secondary structures',
                text: 'Helix and strand constraints are built from ideal geometry: jobs are 1.6 to 7 times faster, long helices that never finished now take a few minutes, and helices come out with correct hydrogen bonds. An SS quality report shows how well each segment was achieved.',
            },
            {
                title: 'Template 3D viewer',
                text: 'Setting up a template now shows only the chosen chain. Results can be compared with the template (Peptide / Both / Template), with each residue coloured by how far it moved from the template, and the worst residues listed in the log.',
            },
            {
                title: 'Template atoms kept',
                text: 'When a template residue only lacks a few atoms (for example the C-terminal OXT), every atom it has is kept and only the missing ones are placed, so unchanged side chains stay where the template puts them.',
            },
            {
                title: 'Protonation and hydrogens',
                text: 'A Protonation switch protonates the peptide at the pH you set (or keeps the neutral form), and a Hydrogens switch delivers 3D files with or without hydrogens. PDB files now follow wwPDB atom naming with hydrogens inside their residue, so AmberTools tleap and GROMACS pdb2gmx read them directly.',
            },
        ],
    },
];

export default CHANGELOG;

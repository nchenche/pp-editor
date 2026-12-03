import { useCallback, useEffect, useRef, useState, useMemo, forwardRef, useImperativeHandle } from 'react';

import { useMolstarPlugin } from '../../../hooks/useMolstarPlugin';
import { useMolstarStructure } from '../../../hooks/useMolstarStructure';
import { useMolstarSelection } from '../../../hooks/useMolstarSelection';

import { StructureSelectionQuery } from 'molstar/lib/mol-plugin-state/helpers/structure-selection-query';
import { MolScriptBuilder as MS } from 'molstar/lib/mol-script/language/builder';
import { StateSelection } from 'molstar/lib/mol-state/state/selection';
import { Script } from 'molstar/lib/mol-script/script';
import { Structure, StructureSelection } from 'molstar/lib/mol-model/structure';
import { StructureElement, StructureProperties, Bond } from 'molstar/lib/mol-model/structure';
import { getMappedTemplateResidues, groupResidueRuns } from '../../../utils/templateResidues';
import { getTemplateChainDisplay } from '../../../utils/templateChains';
import { ownCameraFraming } from '../../../utils/molstarCamera';
import { setSubtreeVisibility } from 'molstar/lib/mol-plugin/behavior/static/state';
import { TEMPLATE_FIT_THEME } from './molstar/templateFitColorTheme';
import {
    FIT_EMPHASIS_STICKS,
    FIT_TEMPLATE_COLOR,
    FIT_TEMPLATE_STICK_COLOR,
    FIT_TEMPLATE_STICKS,
    FIT_UNMEASURED_COLOR,
    fitColorEntries,
    fitEmphasisResidues,
    fitHoverLine,
    fitResidueIndex,
    fitResidueKey,
    fitPeptideRepParams,
} from '../../../utils/templateFit';


// Loci of the template chains `ids` (PDB author chain ids); null when none is present.
function templateChainsLoci(data, ids) {
    const sel = Script.getStructureSelection((Q) => Q.struct.generator.atomGroups({
        'chain-test': Q.core.set.has([
            Q.core.type.set(ids),
            Q.struct.atomProperty.macromolecular.auth_asym_id(),
        ]),
    }), data);
    const loci = StructureSelection.toLociWithSourceUnits(sel);
    return StructureElement.Loci.isEmpty(loci) ? null : loci;
}

const Viewer3DInner = ({
    pdbFile,
    blobFile,
    pdbId,
    pdbURL,
    pdbRawData,

    // Optional overlay scaffold/template structure (secondary reference)
    templateKey,
    templatePdbRawData,
    templateVisible = false,
    templateOpacity = 0.25,
    templateMappings = null,
    showOtherChains = false,
    // View mode (Peptide / Both / Template): hide a structure without rebuilding its representations,
    // so switching never moves the camera.
    mainVisible = true,
    templateHidden = false,
    // Per-residue fit (result_ref.template_fit) and whether to show it (view Both).
    templateFit = null,
    fitActive = false,
    // Opacity of the conformer in the Both view (0-1), on top of the per-representation opacity.
    peptideOpacity = 1,

    hoveredMonomer,
    hoveredMonomerLabel,
    handleMonomerHover,
    defaultRepresentation = 'ball-and-stick',
    defaultColorScheme = 'chain-id',
    background = 'light',
    lockCamera = false,
    height = '20rem',
    width = '100%',
    isGenerating3D = false,
    error,
}, ref) => {
    const [enabledRepresentations, setEnabledRepresentations] = useState(() => [defaultRepresentation].filter(Boolean));
    const [colorScheme, setColorScheme] = useState(defaultColorScheme);
    const [labelsEnabled, setLabelsEnabled] = useState({ element: false, residue: false, chain: false });
    const [representationAlphaByRep, setRepresentationAlphaByRep] = useState({});
    const [hoverLabel, setHoverLabel] = useState('');
    const [uiHoverLabel, setUiHoverLabel] = useState('');
    const [fitHoverText, setFitHoverText] = useState('');
    const hasWebGL2 = useMemo(() => {
        if (typeof document === 'undefined') return true;
        try {
            const testCanvas = document.createElement('canvas');
            return !!testCanvas.getContext('webgl2');
        } catch {
            return false;
        }
    }, []);

    const { pluginRef, canvasRef, containerRef, pluginInitialized, error: pluginError } = useMolstarPlugin({
        backgroundColor: background,
    });
    const showFit = !!fitActive && !!templateFit;
    const fitEntries = useMemo(() => (showFit ? fitColorEntries(templateFit) : []), [showFit, templateFit]);
    const fitKey = useMemo(() => fitEntries.map(([k, c]) => `${k}=${c}`).join(','), [fitEntries]);
    const fitThemeParams = useMemo(
        () => (showFit ? { entries: fitEntries, fallback: FIT_UNMEASURED_COLOR } : null),
        [showFit, fitEntries],
    );
    const fitIndex = useMemo(() => (showFit ? fitResidueIndex(templateFit) : new Map()), [showFit, templateFit]);
    const fitEmphasis = useMemo(() => (showFit ? fitEmphasisResidues(templateFit) : []), [showFit, templateFit]);
    const fitEmphasisSig = useMemo(() => fitEmphasis.map((r) => r.key).join(','), [fitEmphasis]);
    const peptideAlpha = Number.isFinite(Number(peptideOpacity)) ? Math.min(1, Math.max(0, Number(peptideOpacity))) : 1;
    const peptideRepParams = useMemo(
        () => fitPeptideRepParams({
            reps: enabledRepresentations, alphaByRep: representationAlphaByRep, peptideOpacity: peptideAlpha, showFit,
        }),
        [enabledRepresentations, representationAlphaByRep, peptideAlpha, showFit],
    );

    const {
        structure,
        loading: structureLoading,
        error: structureError,
        loadFromPdbId,
        loadFromPdbFile,
        loadFromRawData,
        loadFromBlob,
        loadFromURL,
    } = useMolstarStructure(pluginRef, {
        enabledRepresentations,
        // In the Both view with a fit, the conformer is coloured by its fit on the template.
        defaultColorScheme: showFit ? TEMPLATE_FIT_THEME : colorScheme,
        colorThemeParams: fitThemeParams,
        colorThemeKey: fitKey,
        labelsEnabled,
        representationAlphaByRep: peptideRepParams.alphaByRep,
        typeParamsByRep: peptideRepParams.typeParamsByRep,
        tagPrefix: 'main',
        lockCamera,
        // Each new conformer is framed when it would be out of view (smart framing, also when locked).
        autoFrame: true,
    });

    // Setup view: all chains until one is chosen; then the chosen chain(s) only (drawn by the
    // active-chain layer below), plus the whole template faint when "show other chains" is on.
    const templateChainDisplay = useMemo(
        () => getTemplateChainDisplay({ mappings: templateMappings, showOtherChains }),
        [templateMappings, showOtherChains],
    );
    const templateDrawAll = templateChainDisplay.drawAll;
    const templateAllFaint = templateChainDisplay.allFaint;

    const templateEnabledReps = useMemo(() => {
        if (!templateVisible || !templateDrawAll) return [];
        return ['cartoon', 'line'];
    }, [templateVisible, templateDrawAll]);

    const templateAlphaByRep = useMemo(() => {
        const base = Math.min(1, Math.max(0, Number(templateOpacity) || 0));
        const scale = templateAllFaint ? 0.35 : 1;
        return {
            cartoon: base * scale,
            line: Math.min(1, base * 0.85 * scale),
        };
    }, [templateOpacity, templateAllFaint]);

    // A newly loaded template is focused once drawn, even with the camera locked: loading a template
    // is a request to see it (a conformer elsewhere would otherwise leave it off-screen). Target: the
    // chosen chains, else the whole template. Later chain choices follow the lock (effect below).
    const templateChainsSigRef = useRef('');
    const templateShownRef = useRef(null);
    const lastChainFocusKeyRef = useRef(null);
    const handleTemplateShown = useCallback((structureSO) => {
        const plugin = pluginRef.current;
        const data = structureSO?.cell?.obj?.data;
        const ref = structureSO?.cell?.transform?.ref ?? null;
        templateShownRef.current = ref;
        if (!plugin || !data) return;
        const sig = templateChainsSigRef.current;
        lastChainFocusKeyRef.current = `${sig}@${ref ?? ''}`;
        try {
            const loci = (sig && templateChainsLoci(data, sig.split(','))) || Structure.toStructureElementLoci(data);
            plugin.managers.camera.focusLoci(loci, { extraRadius: 2 });
        } catch {
            // ignore
        }
    }, [pluginRef]);

    const {
        structure: templateStructure,
        loadFromRawData: loadTemplateFromRawData,
        clear: clearTemplateStructure,
    } = useMolstarStructure(pluginRef, {
        enabledRepresentations: templateEnabledReps,
        defaultColorScheme: 'uniform',
        labelsEnabled: { element: false, residue: false, chain: false },
        representationAlphaByRep: templateAlphaByRep,
        tagPrefix: 'template',
        lockCamera,
        onStructureShown: handleTemplateShown,
    });

    useMolstarSelection({
        pluginRef,
        pluginInitialized,
        structure,
        templateStructure,
        hoveredMonomer,
        handleMonomerHover,
    });

    // When the user hovers a residue in the chain sequence UI, show a label
    // computed by the parent (avoids expensive Mol* selection queries on hover).
    useEffect(() => {
        setUiHoverLabel(hoveredMonomerLabel ? String(hoveredMonomerLabel) : '');
    }, [hoveredMonomerLabel]);

    // Fit line of the hovered conformer residue (refs: the hover handler is subscribed once).
    const fitIndexRef = useRef(fitIndex);
    fitIndexRef.current = fitIndex;
    const templateRootRef = useRef(null);
    templateRootRef.current = templateStructure?.cell?.obj?.data ?? null;

    // Bottom-right hover label inside the Mol* viewer.
    useEffect(() => {
        if (!pluginInitialized || !pluginRef.current) return;
        const plugin = pluginRef.current;

        const rootOf = (s) => s?.root ?? s ?? null;
        const updateFitHover = (loc, lociStructure) => {
            try {
                const index = fitIndexRef.current;
                if (!loc || !index?.size || rootOf(lociStructure) === rootOf(templateRootRef.current)) {
                    setFitHoverText('');
                    return;
                }
                const key = fitResidueKey(
                    StructureProperties.chain.auth_asym_id(loc),
                    StructureProperties.residue.auth_seq_id(loc),
                    StructureProperties.residue.pdbx_PDB_ins_code(loc),
                );
                setFitHoverText(fitHoverLine(index.get(key)));
            } catch {
                setFitHoverText('');
            }
        };

        const handleHover = (event) => {
            try {
                const loci = event?.current?.loci;
                if (!loci || loci.kind === 'empty-loci') {
                    setHoverLabel('');
                    setFitHoverText('');
                    return;
                }

                if (StructureElement.Loci.is(loci)) {
                    const loc = StructureElement.Loci.getFirstLocation(loci);
                    if (!loc) {
                        setHoverLabel('');
                        return;
                    }

                    const chain = StructureProperties.chain.label_asym_id(loc);
                    const comp = StructureProperties.atom.label_comp_id(loc);
                    const seq = StructureProperties.residue.label_seq_id(loc);
                    if (!chain || !comp || !seq) {
                        setHoverLabel('');
                        return;
                    }

                    setHoverLabel(`${chain} ${String(comp).toUpperCase()} ${seq}`);
                    updateFitHover(loc, loci.structure);
                    return;
                }

                // If hovering over a bond, try to still show the residue.
                if (Bond.isLoci(loci)) {
                    const bondLoc = loci.bonds?.[0];
                    if (!bondLoc) {
                        setHoverLabel('');
                        return;
                    }
                    const aUnit = bondLoc.aUnit;
                    const aIndex = bondLoc.aIndex;
                    const aElement = aUnit?.elements?.[aIndex];
                    const loc = {
                        structure: loci.structure,
                        unit: aUnit,
                        // StructureProperties expects an element id, not the index into unit.elements
                        element: aElement != null ? aElement : aIndex,
                    };
                    const chain = StructureProperties.chain.label_asym_id(loc);
                    const comp = StructureProperties.atom.label_comp_id(loc);
                    const seq = StructureProperties.residue.label_seq_id(loc);
                    if (!chain || !comp || !seq) {
                        setHoverLabel('');
                        return;
                    }
                    setHoverLabel(`${chain} ${String(comp).toUpperCase()} ${seq}`);
                    updateFitHover(loc, loci.structure);
                    return;
                }

                setHoverLabel('');
                setFitHoverText('');
            } catch {
                setHoverLabel('');
            }
        };

        plugin.behaviors.interaction.hover.subscribe(handleHover);
        return () => {
            try { plugin.behaviors.interaction.hover.unsubscribe(handleHover); } catch { }
        };
    }, [pluginInitialized, pluginRef]);

    // Imperative API
    useImperativeHandle(ref, () => ({
        resetZoom: () => pluginRef.current?.canvas3d?.requestCameraReset?.(),
        orientAxes: () => pluginRef.current?.managers.camera.orientAxes(undefined, 0),
        resetAxes: () => pluginRef.current?.managers.camera.resetAxes(),
        resize: () => pluginRef.current?.canvas3d?.requestResize?.(),
        focusChain: ({ target = 'main', chainId } = {}) => {
            const plugin = pluginRef.current;
            if (!plugin) return;

            const chain = String(chainId ?? '').trim();
            if (!chain) return;

            const data = (target === 'template'
                ? templateStructure?.cell?.obj?.data
                : structure?.cell?.obj?.data);
            if (!data) return;

            try {
                // Template chains are addressed by PDB author chain id (as in the scaffold mappings).
                const sel = Script.getStructureSelection((Q) => Q.struct.generator.atomGroups({
                    'chain-test': Q.core.rel.eq([
                        target === 'template'
                            ? Q.struct.atomProperty.macromolecular.auth_asym_id()
                            : Q.struct.atomProperty.macromolecular.label_asym_id(),
                        chain,
                    ]),
                }), data);

                const loci = StructureSelection.toLociWithSourceUnits(sel);
                plugin.managers.camera.focusLoci(loci, { extraRadius: 1 });
            } catch {
                // ignore
            }
        },
        focusResidue: ({ target = 'main', chainId, seqId, icode, auth = false, debug } = {}) => {
            const plugin = pluginRef.current;
            if (!plugin) return;

            const seq = Number(seqId);
            const chain = String(chainId ?? '').trim();
            if (!Number.isFinite(seq)) return;

            const data = (target === 'template'
                ? templateStructure?.cell?.obj?.data
                : structure?.cell?.obj?.data);
            if (!data) return;

            try {
                // Template residues are addressed with PDB author numbering (resid/icode from
                // the backend residue model); the designed peptide keeps label numbering.
                // `auth`: address the conformer by PDB author ids too (template-fit residues).
                const isTemplate = target === 'template' || !!auth;
                const ins = String(icode ?? '').trim();
                const residueTest = (Q) => {
                    const P = Q.struct.atomProperty.macromolecular;
                    const tests = [];
                    if (chain && !(isTemplate && chain === '_')) {
                        tests.push(Q.core.rel.eq([isTemplate ? P.auth_asym_id() : P.label_asym_id(), chain]));
                    }
                    tests.push(Q.core.rel.eq([isTemplate ? P.auth_seq_id() : P.label_seq_id(), seq]));
                    if (isTemplate && ins) {
                        tests.push(Q.core.rel.eq([P.pdbx_PDB_ins_code(), ins]));
                    }
                    return tests.length === 1 ? tests[0] : Q.core.logic.and(tests);
                };

                const sel = Script.getStructureSelection((Q) => Q.struct.generator.atomGroups({
                    'residue-test': residueTest(Q),
                    'group-by': Q.struct.atomProperty.macromolecular.residueKey(),
                }), data);

                const loci = StructureSelection.toLociWithSourceUnits(sel);

                if (debug) {
                    try {
                        const loc = StructureElement.Loci.getFirstLocation(loci);
                        if (loc) {
                            // eslint-disable-next-line no-console
                            console.debug('[pp-focus-residue] focus match', {
                                requested: { target, chainId: chain || undefined, seqId: seq },
                                debug,
                                label_asym_id: StructureProperties.chain.label_asym_id(loc),
                                auth_asym_id: StructureProperties.chain.auth_asym_id?.(loc),
                                label_seq_id: StructureProperties.residue.label_seq_id(loc),
                                auth_seq_id: StructureProperties.residue.auth_seq_id?.(loc),
                                label_comp_id: StructureProperties.atom.label_comp_id?.(loc),
                            });
                        } else {
                            // eslint-disable-next-line no-console
                            console.debug('[pp-focus-residue] focus match: no location', { requested: { target, chainId: chain || undefined, seqId: seq }, debug });
                        }
                    } catch (e) {
                        // eslint-disable-next-line no-console
                        console.debug('[pp-focus-residue] focus debug failed', e);
                    }
                }
                plugin.managers.camera.focusLoci(loci, { extraRadius: 2 });
            } catch {
                // ignore
            }
        },
        // Legacy: exclusive representation (kept for compatibility)
        setRepresentation: (type) => setEnabledRepresentations([type].filter(Boolean)),
        // New: multi-representation control
        setRepresentationEnabled: (type, enabled) => {
            const rep = String(type || '').trim();
            if (!rep) return;
            setEnabledRepresentations(prev => {
                const arr = Array.isArray(prev) ? prev : [];
                const has = arr.includes(rep);
                if (enabled && has) return arr;
                if (!enabled && !has) return arr;
                if (enabled) return [...arr, rep];
                return arr.filter(x => x !== rep);
            });
        },
        toggleRepresentation: (type) => {
            const rep = String(type || '').trim();
            if (!rep) return;
            setEnabledRepresentations(prev => {
                const arr = Array.isArray(prev) ? prev : [];
                return arr.includes(rep) ? arr.filter(x => x !== rep) : [...arr, rep];
            });
        },
        getEnabledRepresentations: () => enabledRepresentations,
        setLabelEnabled: (level, enabled) => {
            if (!level) return;
            setLabelsEnabled((prev) => ({ ...prev, [String(level)]: !!enabled }));
        },
        getLabelsEnabled: () => labelsEnabled,
        // Back-compat: treat "atom labels" as element labels
        setAtomLabelsEnabled: (enabled) => setLabelsEnabled((prev) => ({ ...prev, element: !!enabled })),
        toggleAtomLabels: () => setLabelsEnabled((prev) => ({ ...prev, element: !prev.element })),
        getAtomLabelsEnabled: () => !!labelsEnabled.element,
        setColorScheme: (scheme) => setColorScheme(scheme),
        setRepresentationAlphaFor: (type, alpha) => {
            const rep = String(type || '').trim();
            if (!rep) return;
            const a = Number(alpha);
            if (!Number.isFinite(a)) return;
            const clamped = Math.min(1, Math.max(0, a));
            setRepresentationAlphaByRep((prev) => ({ ...prev, [rep]: clamped }));
        },
        getRepresentationAlphaFor: (type) => {
            const rep = String(type || '').trim();
            if (!rep) return 1;
            const v = representationAlphaByRep?.[rep];
            return typeof v === 'number' && Number.isFinite(v) ? v : 1;
        },
        takeScreenshot: () => {
            try {
                // Mol* defaults the filename to a placeholder; pass an explicit name.
                pluginRef.current?.helpers?.viewportScreenshot?.download?.('pep-edit_3d.png');
            } catch {
                // ignore
            }
        },
        /** Return a data-URI (PNG) of the current 3D viewport. */
        getScreenshotDataUri: async () => {
            try {
                return await pluginRef.current?.helpers?.viewportScreenshot?.getImageDataUri?.() ?? null;
            } catch {
                return null;
            }
        },
        getCameraSnapshot: () => {
            try {
                return pluginRef.current?.canvas3d?.camera?.getSnapshot?.() ?? null;
            } catch {
                return null;
            }
        },
        setCameraSnapshot: (snapshot, duration = 0) => {
            try {
                pluginRef.current?.managers?.camera?.setSnapshot?.(snapshot, duration);
            } catch {
                // ignore
            }
        },
        clear: async () => {
            try { await pluginRef.current?.clear?.(); } catch { }
        },
    }), [pluginRef, enabledRepresentations, labelsEnabled, representationAlphaByRep, structure, templateStructure]);

    // Keep enabled representations in sync when defaultRepresentation prop changes
    useEffect(() => {
        setEnabledRepresentations([defaultRepresentation].filter(Boolean));
    }, [defaultRepresentation]);

    // Load structure once the plugin is initialized and whenever the source props change.
    useEffect(() => {
        if (!pluginInitialized) return;
        if (pdbId) loadFromPdbId(pdbId);
        else if (pdbFile) loadFromPdbFile(pdbFile);
        else if (blobFile) loadFromBlob(blobFile);
        else if (pdbURL) loadFromURL(pdbURL);
        else if (pdbRawData) loadFromRawData(pdbRawData);
        // if nothing provided, do nothing (shows "No structure")
    }, [pluginInitialized, pdbId, pdbFile, blobFile, pdbURL, pdbRawData, loadFromPdbId, loadFromPdbFile, loadFromBlob, loadFromURL, loadFromRawData]);

    // Load template overlay only when the template changes (not when peptide changes).
    const lastTemplateKeyRef = useRef(null);
    useEffect(() => {
        if (!pluginInitialized) return;
        const key = templateKey ? String(templateKey) : null;

        // If scaffold/template has been removed, unload any previously loaded overlay.
        if (!key) {
            lastTemplateKeyRef.current = null;
            clearTemplateStructure?.();
            return;
        }

        // If overlay is disabled we simply don't (re)load; existing structure can stay cached.
        if (!templatePdbRawData) return;
        if (lastTemplateKeyRef.current === key) return;
        lastTemplateKeyRef.current = key;
        loadTemplateFromRawData(templatePdbRawData, 'pdb');
    }, [pluginInitialized, templateKey, templatePdbRawData, loadTemplateFromRawData, clearTemplateStructure]);

    // The viewer alone moves the camera (utils/molstarCamera): Mol*'s automatic reset is off, so a
    // representation or opacity change never re-frames the scene. New conformers and templates are
    // framed by the structure hooks; "Lock camera" selects their policy and the chain-focus effect.
    useEffect(() => {
        if (!pluginInitialized) return undefined;
        return ownCameraFraming(pluginRef.current?.canvas3d);
    }, [pluginInitialized, pluginRef]);

    // Peptide / Both / Template: hide or show whole structures (cell visibility, no scene rebuild).
    // Re-applied when the state tree changes, so representations added later inherit the hidden state.
    useEffect(() => {
        const plugin = pluginRef.current;
        if (!pluginInitialized || !plugin) return undefined;
        const apply = () => {
            const targets = [
                [structure?.cell?.transform?.ref, !mainVisible],
                [templateStructure?.cell?.transform?.ref, !!templateHidden],
            ];
            for (const [ref, hidden] of targets) {
                if (!ref || !plugin.state.data.cells.has(ref)) continue;
                const cells = StateSelection.select(StateSelection.Generators.byRef(ref).subtree(), plugin.state.data);
                if (cells.every((c) => !!c.state.isHidden === hidden)) continue;
                setSubtreeVisibility(plugin.state.data, ref, hidden);
            }
        };
        apply();
        const sub = plugin.state.data.events.changed.subscribe(apply);
        return () => sub.unsubscribe();
    }, [pluginInitialized, pluginRef, structure, templateStructure, mainVisible, templateHidden]);

    const templateMappedSig = useMemo(() => {
        const arr = Array.isArray(templateMappings) ? templateMappings : [];
        if (!templateVisible || !arr.length) return '';
        return arr
            .filter((m) => m?.enabled)
            .map((m) => {
                const chainId = m?.chainId ?? m?.chain_id ?? '';
                const start = m?.start ?? '';
                const end = m?.end ?? '';
                const masks = Array.isArray(m?.manualMasks) ? m.manualMasks.join(',') : Array.isArray(m?.manual_masks) ? m.manual_masks.join(',') : '';
                return `${chainId}:${start}-${end}:${masks}`;
            })
            .sort()
            .join('|');
    }, [templateMappings, templateVisible]);

    // Signature of the active (enabled) template chain IDs, used to trigger the
    // chain highlight effect without reacting to every mapping field change.
    const templateActiveChainsSig = useMemo(() => {
        const arr = Array.isArray(templateMappings) ? templateMappings : [];
        if (!templateVisible || !arr.length) return '';
        return arr
            .filter((m) => m?.enabled)
            .map((m) => String(m?.chainId ?? m?.chain_id ?? '').trim())
            .filter(Boolean)
            .sort()
            .join(',');
    }, [templateMappings, templateVisible]);
    templateChainsSigRef.current = templateActiveChainsSig;

    // Highlight the full PDB chains that have an enabled mapping.
    // Uses a warm muted gold that harmonizes with the mapped-residue amber but
    // is softer/more transparent, giving a subtle "halo" that makes the active
    // chain(s) distinguishable from inactive ones in multi-chain templates.
    useEffect(() => {
        if (!pluginInitialized || !pluginRef.current) return;
        if (!templateStructure) return;

        const plugin = pluginRef.current;
        const rootRef = templateStructure?.cell?.transform?.ref;
        if (!rootRef) return;

        const chainHighlightTag = 'template:active-chain';
        const chainRepTagCartoon = 'template:active-chain-rep:cartoon';
        const chainRepTagLine = 'template:active-chain-rep:line';

        const removeTagInTemplate = async (tag) => {
            const sel = StateSelection.Generators.byRef(rootRef).subtree().withTag(tag);
            const cells = StateSelection.select(sel, plugin.state.data);
            if (!cells || cells.length === 0) return;
            const builder = plugin.state.data.build();
            for (let i = cells.length - 1; i >= 0; i--) {
                const ref = cells[i]?.transform?.ref;
                if (!ref) continue;
                builder.delete(ref);
            }
            await builder.commit();
        };

        const run = async () => {
            // Always clean up previous chain highlights.
            await removeTagInTemplate(chainRepTagCartoon);
            await removeTagInTemplate(chainRepTagLine);
            await removeTagInTemplate(chainHighlightTag);

            if (!templateVisible) return;

            const mappings = Array.isArray(templateMappings) ? templateMappings : [];
            const activeChainIds = [
                ...new Set(
                    mappings
                        .filter((m) => m?.enabled)
                        .map((m) => String(m?.chainId ?? m?.chain_id ?? '').trim())
                        .filter(Boolean),
                ),
            ];
            if (!activeChainIds.length) return;

            // Build a chain-test that matches any of the active chains.
            // Template chain ids are PDB author chain ids (auth_asym_id).
            const chainTests = activeChainIds.map((id) =>
                MS.core.rel.eq([MS.struct.atomProperty.macromolecular.auth_asym_id(), id]),
            );
            const chainTest = chainTests.length === 1 ? chainTests[0] : MS.core.logic.or(chainTests);

            const expr = MS.struct.generator.atomGroups({
                'chain-test': chainTest,
            });
            const q = StructureSelectionQuery('Active Template Chains', expr, { tags: [chainHighlightTag] });

            const comp = await plugin.builders.structure.tryCreateComponentFromSelection(
                templateStructure,
                q,
                'template-active-chain',
                { label: 'Active Chains', tags: [chainHighlightTag] },
            );

            if (!comp) return;

            const base = Math.min(1, Math.max(0, Number(templateOpacity) || 0));
            // Slightly above the base template opacity so the chain "glows" above the
            // neutral background chains, but well below the mapped-residue highlight.
            const chainAlpha = Math.min(1, base + 0.15);

            // Warm muted gold — adjacent to the mapped-residue amber (0xffb300) but
            // desaturated and darker so it reads as a subtle halo rather than a clash.
            const chainColorParams = { value: showFit ? FIT_TEMPLATE_COLOR : 0xc49a3c };

            await plugin.builders.structure.representation.addRepresentation(
                comp,
                { type: 'cartoon', color: 'uniform', colorParams: chainColorParams, typeParams: { alpha: chainAlpha } },
                { tag: chainRepTagCartoon },
            );
            // With the base template hidden (setup view), the chosen chains also need the line
            // representation the base template draws.
            await plugin.builders.structure.representation.addRepresentation(
                comp,
                { type: 'line', color: 'uniform', typeParams: { alpha: Math.min(1, base * 0.85) } },
                { tag: chainRepTagLine },
            );
        };

        run().catch((e) => {
            console.warn('Mol* template active chain highlight failed:', e);
        });
    }, [pluginInitialized, pluginRef, templateStructure, templateVisible, templateMappings, templateActiveChainsSig, templateOpacity, showFit]);


    // Camera follows a new chain choice (not on view-mode or opacity changes), unless locked. The
    // template's own load is focused by handleTemplateShown once it is drawn.
    useEffect(() => {
        if (!pluginInitialized || !templateVisible || lockCamera || !templateActiveChainsSig) return;
        const templateRef = templateStructure?.cell?.transform?.ref ?? null;
        if (!templateRef || templateShownRef.current !== templateRef) return;
        const data = templateStructure?.cell?.obj?.data;
        const focusKey = `${templateActiveChainsSig}@${templateRef}`;
        if (lastChainFocusKeyRef.current === focusKey) return;
        lastChainFocusKeyRef.current = focusKey;
        const plugin = pluginRef.current;
        if (!data || !plugin) return;
        try {
            const loci = templateChainsLoci(data, templateActiveChainsSig.split(','));
            if (loci) plugin.managers.camera.focusLoci(loci, { extraRadius: 2 });
        } catch {
            // ignore
        }
    }, [pluginInitialized, pluginRef, templateVisible, templateStructure, templateActiveChainsSig, lockCamera]);

    // Add a slightly stronger representation for the mapped residues on the template.
    useEffect(() => {
        if (!pluginInitialized || !pluginRef.current) return;
        if (!templateStructure) return;

        const plugin = pluginRef.current;
        const rootRef = templateStructure?.cell?.transform?.ref;
        if (!rootRef) return;

        const mappedTag = 'template:mapped';
        const mappedRepTagCartoon = 'template:mapped-rep:cartoon';
        const mappedRepTagLine = 'template:mapped-rep:line';

        const removeTagInTemplate = async (tag) => {
            const sel = StateSelection.Generators.byRef(rootRef).subtree().withTag(tag);
            const cells = StateSelection.select(sel, plugin.state.data);
            if (!cells || cells.length === 0) return;
            const builder = plugin.state.data.build();
            for (let i = cells.length - 1; i >= 0; i--) {
                const ref = cells[i]?.transform?.ref;
                if (!ref) continue;
                builder.delete(ref);
            }
            await builder.commit();
        };

        const run = async () => {
            // Always remove previous mapped component/reps before re-applying.
            await removeTagInTemplate(mappedRepTagCartoon);
            await removeTagInTemplate(mappedRepTagLine);
            await removeTagInTemplate(mappedTag);

            // When the overlay is hidden, ensure no mapped-only reps remain.
            if (!templateVisible) return;

            const mappings = Array.isArray(templateMappings) ? templateMappings : [];
            // Only include mappings with valid numeric residue bounds (>= 1). Empty strings often coerce to 0.
            const enabled = mappings.filter((m) => {
                if (!m?.enabled) return false;
                const start = Number(m?.start);
                const end = Number(m?.end);
                return Number.isFinite(start) && Number.isFinite(end) && start >= 1 && end >= 1;
            });
            if (!enabled.length) return;

            // Build ONE atomGroups selection across ALL enabled mappings.
            // This avoids MolScript union edge cases where only the first mapping applies.
            // Residues are matched by PDB author numbering of each mapped slot (not start + index),
            // so numbering gaps, unresolved residues and insertion codes are handled.
            const P = MS.struct.atomProperty.macromolecular;
            const clauses = enabled.flatMap((m) => {
                const chainId = String(m?.chainId ?? m?.chain_id ?? '').trim();
                const start = Number(m.start);
                const end = Number(m.end);
                if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < 1) return [];

                const templateResidues = Array.isArray(m?.templateResidues) ? m.templateResidues : [];
                let residueTests;
                if (templateResidues.length) {
                    const { runs, withIcode } = groupResidueRuns(getMappedTemplateResidues(m));
                    residueTests = [
                        ...runs.map(([s, e]) => (s === e
                            ? MS.core.rel.eq([P.auth_seq_id(), s])
                            : MS.core.rel.inRange([P.auth_seq_id(), s, e]))),
                        ...withIcode.map((r) => MS.core.logic.and([
                            MS.core.rel.eq([P.auth_seq_id(), r.resid]),
                            MS.core.rel.eq([P.pdbx_PDB_ins_code(), r.icode]),
                        ])),
                    ];
                    if (!residueTests.length) return [];
                } else {
                    residueTests = [MS.core.rel.inRange([P.auth_seq_id(), Math.min(start, end), Math.max(start, end)])];
                }

                const rangeExpr = residueTests.length === 1 ? residueTests[0] : MS.core.logic.or(residueTests);
                // '_' is the backend placeholder for a blank chain id.
                const clause = chainId && chainId !== '_'
                    ? MS.core.logic.and([
                        MS.core.rel.eq([P.auth_asym_id(), chainId]),
                        rangeExpr,
                    ])
                    : rangeExpr;

                return [clause];
            });

            if (!clauses.length) return;

            const residueTest = clauses.length === 1 ? clauses[0] : MS.core.logic.or(clauses);
            const expr = MS.struct.generator.atomGroups({
                'residue-test': residueTest,
                'group-by': MS.struct.atomProperty.macromolecular.residueKey(),
            });
            const q = StructureSelectionQuery('Mapped Template Residues', expr, { tags: [mappedTag] });

            const comp = await plugin.builders.structure.tryCreateComponentFromSelection(
                templateStructure,
                q,
                'template-mapped',
                { label: 'Mapped', tags: [mappedTag] },
            );

            if (!comp) return;

            const base = Math.min(1, Math.max(0, Number(templateOpacity) || 0));
            const mappedAlpha = Math.min(1, base + 0.35);

            // Use a uniform tint for mapped residues so highlights are visually consistent.
            const mappedColorParams = { value: showFit ? FIT_TEMPLATE_COLOR : 0xffb300 };

            await plugin.builders.structure.representation.addRepresentation(
                comp,
                { type: 'cartoon', color: 'uniform', colorParams: mappedColorParams, typeParams: { alpha: mappedAlpha } },
                { tag: mappedRepTagCartoon },
            );

            // Comparison with a fit: opaque dark sticks the thin conformer sticks do not hide;
            // otherwise faint lines.
            await plugin.builders.structure.representation.addRepresentation(
                comp,
                showFit
                    ? {
                        type: 'ball-and-stick',
                        color: 'uniform',
                        colorParams: { value: FIT_TEMPLATE_STICK_COLOR },
                        typeParams: { ...FIT_TEMPLATE_STICKS, alpha: 1 },
                    }
                    : { type: 'line', color: 'uniform', colorParams: mappedColorParams, typeParams: { alpha: Math.min(1, mappedAlpha * 0.85) } },
                { tag: mappedRepTagLine },
            );
        };

        run().catch((e) => {
            console.warn('Mol* template mapped representation failed:', e);
        });
    }, [pluginInitialized, pluginRef, templateStructure, templateVisible, templateMappings, templateMappedSig, templateOpacity, showFit]);

    // Rebuilt / edited residues of the conformer: ball-and-stick on top, coloured by fit.
    useEffect(() => {
        const plugin = pluginRef.current;
        if (!pluginInitialized || !plugin || !structure) return;
        const rootRef = structure?.cell?.transform?.ref;
        if (!rootRef) return;
        const tag = 'main:fit-emphasis';

        const run = async () => {
            const sel = StateSelection.Generators.byRef(rootRef).subtree().withTag(tag);
            const cells = StateSelection.select(sel, plugin.state.data);
            if (cells?.length) {
                const builder = plugin.state.data.build();
                for (let i = cells.length - 1; i >= 0; i--) {
                    const ref = cells[i]?.transform?.ref;
                    if (ref) builder.delete(ref);
                }
                await builder.commit();
            }
            if (!showFit || !fitEmphasis.length) return;

            const P = MS.struct.atomProperty.macromolecular;
            const residueTests = fitEmphasis.map((r) => {
                const tests = [
                    MS.core.rel.eq([P.auth_asym_id(), r.chain]),
                    MS.core.rel.eq([P.auth_seq_id(), r.resnum]),
                ];
                if (r.icode) tests.push(MS.core.rel.eq([P.pdbx_PDB_ins_code(), r.icode]));
                return MS.core.logic.and(tests);
            });
            const expr = MS.struct.generator.atomGroups({
                'residue-test': residueTests.length === 1 ? residueTests[0] : MS.core.logic.or(residueTests),
            });
            const q = StructureSelectionQuery('Template fit: rebuilt or edited', expr, { tags: [tag] });
            const comp = await plugin.builders.structure.tryCreateComponentFromSelection(
                structure, q, 'main-fit-emphasis', { label: 'Rebuilt / edited', tags: [tag] },
            );
            if (!comp) return;
            await plugin.builders.structure.representation.addRepresentation(
                comp,
                {
                    type: 'ball-and-stick',
                    color: TEMPLATE_FIT_THEME,
                    colorParams: fitThemeParams,
                    typeParams: { ...FIT_EMPHASIS_STICKS, alpha: peptideAlpha },
                },
                { tag: `${tag}:rep` },
            );
        };

        run().catch((e) => {
            console.warn('Mol* template fit emphasis failed:', e);
        });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pluginInitialized, pluginRef, structure, showFit, fitEmphasisSig, fitKey, peptideAlpha]);


    const isDarkBackground = String(background).trim().toLowerCase() === 'dark';
    const showWebGLUnavailableMessage = !!pluginError && !hasWebGL2;

    return (
        <div className="molstar-viewer absolute inset-0">
            <div className="relative w-full h-full">
                {/* Host container for Mol* plugin */}
                <div
                    ref={containerRef}
                    className="absolute inset-0 overflow-hidden rounded-md"
                    style={{ minHeight: 0 }}
                >
                    <canvas
                        ref={canvasRef}
                        style={{ width: '100%', height: '100%' }}
                    />
                </div>

                {/* Overlay frame: always stays visible above Mol* content */}
                <div className="pointer-events-none absolute inset-0 z-20 border border-dashed rounded-md" />

                {showWebGLUnavailableMessage && (
                    <div
                        className="absolute inset-0 z-30 flex items-center justify-center rounded-md px-6 text-center"
                        role="alert"
                        style={{
                            background: isDarkBackground ? '#000000' : '#ffffff',
                            color: isDarkBackground ? 'rgba(255,255,255,0.72)' : 'rgba(0,0,0,0.68)',
                        }}
                    >
                        <div style={{ maxWidth: 520 }}>
                            <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35, marginBottom: 8 }}>
                                3D viewer unavailable
                            </div>
                            <div style={{ fontSize: 14, lineHeight: 1.55, marginBottom: 8 }}>
                                WebGL could not be initialized, so the molecular 3D view cannot be displayed right now.
                            </div>
                            <div
                                style={{
                                    fontSize: 12,
                                    lineHeight: 1.5,
                                    color: isDarkBackground ? 'rgba(255,255,255,0.48)' : 'rgba(0,0,0,0.48)',
                                }}
                            >
                                This is usually related to browser or graphics acceleration settings rather than the peptide design itself.
                                Try refreshing the page, restarting the browser, updating your system or graphics drivers, or using another browser.
                            </div>
                        </div>
                    </div>
                )}

                {(hoverLabel || uiHoverLabel) && (
                    <div
                        className="absolute bottom-2 right-2 z-30 px-2 py-1 text-xs rounded"
                        style={{
                            background: 'rgba(0,0,0,0.55)',
                            color: 'white',
                            pointerEvents: 'none',
                            userSelect: 'none',
                        }}
                    >
                        {hoverLabel || uiHoverLabel}
                        {hoverLabel && fitHoverText ? (
                            <div data-testid="fit-hover-line" style={{ opacity: 0.9 }}>{fitHoverText}</div>
                        ) : null}
                    </div>
                )}
            </div>
        </div>
    );
};

const Viewer3D = forwardRef(Viewer3DInner);
export { Viewer3D };
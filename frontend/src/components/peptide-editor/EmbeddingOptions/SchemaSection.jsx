import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Accordion, AccordionDetails, AccordionSummary, Box, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

import SchemaField from './SchemaField';
import AttemptScheduleField from './AttemptScheduleField';
import {
    FIELD_NOTES,
    MODE_LABELS,
    SECTION_LABELS,
    fieldIsActive,
    fieldLabel,
    modeDefaultHints,
    rdkitSupports,
} from '../../../utils/embeddingOptions';

const ACCORDION_SX = {
    border: 1,
    borderColor: 'divider',
    borderRadius: 1,
    mb: 0.75,
    '&:before': { display: 'none' },
};
// Collapsed groups do not mount their fields (RHF keeps their values); this keeps the form light.
const COLLAPSED_UNMOUNT = { transition: { unmountOnExit: true } };
const SUMMARY_SX = { minHeight: 32, px: 1.25, '& .MuiAccordionSummary-content': { my: 0.25 } };
const GRID_SX = {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
    columnGap: 1.5,
    rowGap: 1,
};

function FieldHelp({ description, note, hints, modes, unsupported }) {
    return (
        <Box sx={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            {description && <span>{description}</span>}
            {note && <span>{note}</span>}
            {hints.length > 0 && <span>Default: {hints.join(' · ')}</span>}
            {modes.length > 0 && <span>Used by: {modes.map((m) => MODE_LABELS[m] || m).join(', ')}</span>}
            {unsupported && <span>{unsupported}</span>}
        </Box>
    );
}

FieldHelp.propTypes = {
    description: PropTypes.string,
    note: PropTypes.string,
    hints: PropTypes.arrayOf(PropTypes.string).isRequired,
    modes: PropTypes.arrayOf(PropTypes.string).isRequired,
    unsupported: PropTypes.string,
};

function renderField({ schema, field, control, modes, preset, contextDefaults }) {
    const { path, prop } = field;
    const hints = modeDefaultHints(schema, path, modes, preset);
    const hintValues = new Set(hints.map((h) => h.split(': ').slice(1).join(': ')));
    const showHints = prop.default === null || prop.default === undefined || hintValues.size > 1;
    const required = prop['x-requires-rdkit'];
    const supported = rdkitSupports(schema?.rdkit?.version, required);
    const help = (
        <FieldHelp
            description={prop.description}
            note={FIELD_NOTES[path]}
            hints={showHints ? hints : []}
            modes={Array.isArray(prop['x-modes']) ? prop['x-modes'] : []}
            unsupported={supported ? null : `Needs RDKit ${required} (server: ${schema?.rdkit?.version}).`}
        />
    );
    const common = { path, prop, control, label: fieldLabel(path), help };
    const types = Array.isArray(prop.type) ? prop.type : [prop.type];
    if (types.includes('array')) {
        const [section, name] = path.split('.');
        return <AttemptScheduleField key={path} {...common} defaultRows={contextDefaults?.[section]?.[name] ?? null} />;
    }
    return <SchemaField key={path} {...common} disabled={!supported} />;
}

/**
 * One option group (embedding, template, minimisation, logging) as a compact accordion. Fields used by
 * none of `modes` are hidden; `x-advanced` fields sit in a nested, collapsed "Advanced" accordion.
 * The accordions open by themselves when one of their fields has an error.
 */
export default function SchemaSection({ schema, section, control, modes, preset, errors, defaultExpanded, contextDefaults }) {
    const visible = section.fields.filter((f) => fieldIsActive(f.prop, modes));
    const basic = visible.filter((f) => !f.prop['x-advanced']);
    const advanced = visible.filter((f) => f.prop['x-advanced']);

    const sectionErrors = errors || {};
    const hasError = visible.some((f) => sectionErrors[f.name]);
    const hasAdvancedError = advanced.some((f) => sectionErrors[f.name]);

    const [expanded, setExpanded] = useState(!!defaultExpanded);
    const [advancedExpanded, setAdvancedExpanded] = useState(false);
    useEffect(() => {
        if (hasError) setExpanded(true);
    }, [hasError]);
    useEffect(() => {
        if (hasAdvancedError) setAdvancedExpanded(true);
    }, [hasAdvancedError]);

    if (!visible.length) return null;

    const args = { schema, control, modes, preset, contextDefaults };
    const title = SECTION_LABELS[section.key] || section.key;

    return (
        <Accordion
            disableGutters
            elevation={0}
            expanded={expanded}
            onChange={(_, open) => setExpanded(open)}
            slotProps={COLLAPSED_UNMOUNT}
            sx={ACCORDION_SX}
            data-testid={`emb-section-${section.key}`}
        >
            <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ fontSize: 18 }} />} sx={SUMMARY_SX}>
                <Typography variant="subtitle2" sx={{ fontSize: 13, color: hasError ? 'error.main' : undefined }}>
                    {title}
                </Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ pt: 0.5, pb: 1, px: 1.25 }}>
                {basic.length > 0 && <Box sx={GRID_SX}>{basic.map((field) => renderField({ ...args, field }))}</Box>}
                {advanced.length > 0 && (basic.length > 0 ? (
                    <Accordion
                        disableGutters
                        elevation={0}
                        expanded={advancedExpanded}
                        onChange={(_, open) => setAdvancedExpanded(open)}
                        slotProps={COLLAPSED_UNMOUNT}
                        sx={{ ...ACCORDION_SX, mt: 1, mb: 0 }}
                    >
                        <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ fontSize: 16 }} />} sx={SUMMARY_SX}>
                            <Typography sx={{ fontSize: 12, color: hasAdvancedError ? 'error.main' : 'text.secondary' }}>
                                Advanced
                            </Typography>
                        </AccordionSummary>
                        <AccordionDetails sx={{ pt: 0.5, pb: 1, px: 1.25 }}>
                            <Box sx={GRID_SX}>{advanced.map((field) => renderField({ ...args, field }))}</Box>
                        </AccordionDetails>
                    </Accordion>
                ) : (
                    <Box sx={GRID_SX}>{advanced.map((field) => renderField({ ...args, field }))}</Box>
                ))}
            </AccordionDetails>
        </Accordion>
    );
}

SchemaSection.propTypes = {
    schema: PropTypes.object.isRequired,
    section: PropTypes.shape({
        key: PropTypes.string.isRequired,
        fields: PropTypes.arrayOf(PropTypes.shape({
            name: PropTypes.string.isRequired,
            path: PropTypes.string.isRequired,
            prop: PropTypes.object.isRequired,
        })).isRequired,
    }).isRequired,
    control: PropTypes.object.isRequired,
    modes: PropTypes.arrayOf(PropTypes.string).isRequired,
    preset: PropTypes.string,
    errors: PropTypes.object,
    defaultExpanded: PropTypes.bool,
    contextDefaults: PropTypes.object,
};

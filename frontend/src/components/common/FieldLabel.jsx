import PropTypes from 'prop-types';
import { Tooltip, Typography } from '@mui/material';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';

/** Label row above a compact form field, with an optional help tooltip. */
const FieldLabel = ({ text, help, error, htmlFor, id }) => (
    <Typography
        variant="caption"
        component="label"
        htmlFor={htmlFor}
        id={id}
        sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.4,
            mb: 0.25,
            fontWeight: 500,
            fontSize: '0.8rem',
            color: error ? 'error.main' : 'text.secondary',
        }}
    >
        {text}
        {help && (
            <Tooltip title={help} placement="top" arrow>
                <HelpOutlineIcon
                    sx={{ fontSize: 13, color: 'text.disabled', cursor: 'help' }}
                />
            </Tooltip>
        )}
    </Typography>
);

FieldLabel.propTypes = {
    text: PropTypes.node,
    help: PropTypes.node,
    error: PropTypes.bool,
    htmlFor: PropTypes.string,
    id: PropTypes.string,
};

export default FieldLabel;

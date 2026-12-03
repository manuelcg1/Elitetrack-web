import { Box } from '@mui/material';
import { alpha } from '@mui/material/styles';

// Estado sobrio: texto del color del tono sobre un fondo muy suave y borde fino.
// tone: 'success' | 'warning' | 'info' | 'error' | 'default'.
const StatusPill = ({ label, tone = 'default' }) => (
  <Box
    component="span"
    sx={(theme) => {
      const color =
        tone === 'default' ? theme.palette.text.secondary : theme.palette[tone]?.main || tone;
      return {
        display: 'inline-flex',
        alignItems: 'center',
        px: 1.125,
        py: 0.25,
        borderRadius: 999,
        fontSize: 12.5,
        fontWeight: 600,
        whiteSpace: 'nowrap',
        color,
        bgcolor: alpha(color, 0.08),
        border: `1px solid ${alpha(color, 0.25)}`,
      };
    }}
  >
    {label}
  </Box>
);

export default StatusPill;

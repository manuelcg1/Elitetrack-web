import { Avatar, Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';

const initialsOf = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

// Persona con iniciales, nombre y una línea secundaria (por ejemplo, la hora de una acción).
const PersonCell = ({ name, caption }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.125, minWidth: 0 }}>
    <Avatar
      sx={(theme) => ({
        width: 26,
        height: 26,
        fontSize: 10.5,
        fontWeight: 700,
        color: 'primary.main',
        bgcolor: alpha(theme.palette.primary.main, 0.12),
      })}
    >
      {initialsOf(name)}
    </Avatar>
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" noWrap>
        {name}
      </Typography>
      {caption && (
        <Typography variant="caption" color="text.disabled" noWrap sx={{ display: 'block' }}>
          {caption}
        </Typography>
      )}
    </Box>
  </Box>
);

export default PersonCell;

import { Box, Typography } from '@mui/material';

// Punto de color con un texto principal y, opcionalmente, una línea secundaria.
const SeverityMark = ({ color, label, caption }) => (
  <Box sx={{ minWidth: 0 }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color, flex: 'none' }} />
      <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
        {label}
      </Typography>
    </Box>
    {caption && (
      <Typography variant="caption" color="text.disabled" sx={{ display: 'block', pl: 2 }}>
        {caption}
      </Typography>
    )}
  </Box>
);

export default SeverityMark;

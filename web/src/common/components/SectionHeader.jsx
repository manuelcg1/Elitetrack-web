import { Box, Stack, Typography } from '@mui/material';

// Título de una sección con acciones opcionales a la derecha.
const SectionHeader = ({ title, subtitle, actions, sx }) => (
  <Stack
    direction={{ xs: 'column', sm: 'row' }}
    spacing={1}
    sx={{ alignItems: { sm: 'center' }, ...sx }}
  >
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography sx={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em' }}>
        {title}
      </Typography>
      {subtitle && (
        <Typography variant="body2" color="text.secondary">
          {subtitle}
        </Typography>
      )}
    </Box>
    {actions && (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        {actions}
      </Stack>
    )}
  </Stack>
);

export default SectionHeader;

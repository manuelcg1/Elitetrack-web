import { Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';

// Estado vacío: ícono en un recuadro suave y un título corto.
const EmptyState = ({ icon, title, children }) => (
  <Box sx={{ py: 7, px: 2, textAlign: 'center' }}>
    {icon && (
      <Box
        sx={(theme) => ({
          width: 44,
          height: 44,
          mx: 'auto',
          mb: 1.5,
          borderRadius: '12px',
          display: 'grid',
          placeItems: 'center',
          color: 'primary.main',
          bgcolor: alpha(theme.palette.primary.main, 0.1),
        })}
      >
        {icon}
      </Box>
    )}
    <Typography sx={{ fontWeight: 600 }}>{title}</Typography>
    {children}
  </Box>
);

export default EmptyState;

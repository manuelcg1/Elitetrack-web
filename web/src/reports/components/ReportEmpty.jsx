import { Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import SearchIcon from '@mui/icons-material/Search';

// Estado vacío de un reporte: antes de consultar o cuando la consulta no trae registros.
const ReportEmpty = ({ icon: Icon = SearchIcon, title, hint }) => (
  <Box
    sx={{
      height: '100%',
      minHeight: 180,
      display: 'grid',
      placeItems: 'center',
      textAlign: 'center',
      px: 2,
      py: 4,
    }}
  >
    <div>
      <Box
        sx={(theme) => ({
          width: 56,
          height: 56,
          mx: 'auto',
          mb: 1.5,
          borderRadius: '18px',
          display: 'grid',
          placeItems: 'center',
          color: 'primary.main',
          bgcolor: alpha(theme.palette.primary.main, 0.1),
        })}
      >
        <Icon sx={{ fontSize: 28 }} />
      </Box>
      <Typography sx={{ fontSize: 15, fontWeight: 700 }}>{title}</Typography>
      {hint && (
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 360, mx: 'auto' }}>
          {hint}
        </Typography>
      )}
    </div>
  </Box>
);

export default ReportEmpty;

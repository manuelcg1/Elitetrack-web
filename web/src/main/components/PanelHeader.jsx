import { Box, Switch, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';

// Encabezado común de las tarjetas laterales del mapa (Vehículos, Geocercas).
export const PanelHeader = ({ icon, title, subtitle, children }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 2, pt: 2, pb: 1.25 }}>
    <Box
      sx={(theme) => ({
        width: 36,
        height: 36,
        flex: 'none',
        borderRadius: '11px',
        display: 'grid',
        placeItems: 'center',
        color: theme.palette.success.main,
        backgroundColor: alpha(theme.palette.success.main, 0.12),
      })}
    >
      {icon}
    </Box>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography component="h2" fontSize={16} fontWeight={800} lineHeight={1.15} noWrap>
        {title}
      </Typography>
      {subtitle && (
        <Typography variant="caption" color="text.secondary" noWrap component="div">
          {subtitle}
        </Typography>
      )}
    </Box>
    {children}
  </Box>
);

// Interruptor de visibilidad con estado intermedio (parte de los elementos visibles).
export const VisibilitySwitch = ({ checked, partial, label, disabled, onChange }) => (
  <Switch
    size="small"
    color="success"
    checked={checked}
    disabled={disabled}
    onChange={onChange}
    onClick={(event) => event.stopPropagation()}
    slotProps={{
      input: {
        'aria-label': label,
        'aria-checked': partial ? 'mixed' : checked,
      },
    }}
    sx={(theme) => ({
      flex: 'none',
      ...(partial && {
        // Intermedio: pulgar verde a mitad de recorrido sobre pista tenue.
        '& .MuiSwitch-thumb': {
          transform: 'translateX(5px)',
          backgroundColor: theme.palette.success.main,
        },
        '& .MuiSwitch-track': {
          opacity: '0.22 !important',
          backgroundColor: `${theme.palette.success.main} !important`,
        },
      }),
    })}
  />
);

// Fila «Mostrar todos/todas» bajo el buscador.
export const ShowAllRow = ({ label, detail, checked, partial, disabled, onChange }) => (
  <Box
    sx={(theme) => ({
      mx: 2,
      mt: 1,
      mb: 0.5,
      py: 0.75,
      pl: 1.5,
      pr: 0.5,
      borderRadius: '12px',
      display: 'flex',
      alignItems: 'center',
      gap: 1,
      backgroundColor: theme.palette.action.hover,
    })}
  >
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography variant="body2" fontWeight={600} noWrap>
        {label}
      </Typography>
      {detail && (
        <Typography variant="caption" color="text.secondary" noWrap component="div">
          {detail}
        </Typography>
      )}
    </Box>
    <VisibilitySwitch
      checked={checked}
      partial={partial}
      disabled={disabled}
      label={label}
      onChange={onChange}
    />
  </Box>
);

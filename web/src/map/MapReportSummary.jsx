import { Box, IconButton, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';

const tones = {
  warning: '#F97316',
};

// Tarjeta flotante sobre el mapa con indicadores del reporte. Se muestra u oculta con
// MapSummaryControl. items: [{ key, icon: Icon, label, value, unit, tone }].
const MapReportSummary = ({ title, subtitle, items, closeLabel, onClose }) => (
  <Box
    role="region"
    aria-label={title}
    sx={(theme) => ({
      position: 'absolute',
      zIndex: 2,
      top: 10,
      left: 10,
      width: 260,
      borderRadius: '14px',
      overflow: 'hidden',
      border: `1px solid ${theme.palette.divider}`,
      bgcolor: alpha(theme.palette.background.paper, 0.94),
      backdropFilter: 'blur(12px) saturate(1.3)',
      boxShadow:
        theme.palette.mode === 'dark'
          ? '0 2px 6px rgba(0,0,0,.4), 0 18px 44px rgba(0,0,0,.5)'
          : '0 2px 6px rgba(15,23,42,.06), 0 18px 44px rgba(15,23,42,.14)',
      [theme.breakpoints.down('sm')]: {
        top: 8,
        left: 8,
        right: 52,
        width: 'auto',
      },
      '@media print': { display: 'none' },
    })}
  >
    <Box
      sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, pt: 1, pr: 0.5, pb: 0.75, pl: 1.5 }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.35 }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography
            noWrap
            sx={{ fontSize: 11, color: 'text.secondary', display: { xs: 'none', sm: 'block' } }}
          >
            {subtitle}
          </Typography>
        )}
      </Box>
      <IconButton
        size="small"
        aria-label={closeLabel}
        onClick={onClose}
        sx={{ width: 24, height: 24, borderRadius: '7px' }}
      >
        <CloseIcon sx={{ fontSize: 15 }} />
      </IconButton>
    </Box>
    <Box
      sx={(theme) => ({
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        borderTop: `1px solid ${theme.palette.divider}`,
        '& > div:nth-of-type(odd)': { borderRight: `1px solid ${theme.palette.divider}` },
        '& > div:nth-of-type(-n+2)': { borderBottom: `1px solid ${theme.palette.divider}` },
        [theme.breakpoints.down('sm')]: {
          gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))`,
          '& > div': { border: '0 !important', px: 1, py: 0.75 },
          '& > div + div': { borderLeft: `1px solid ${theme.palette.divider} !important` },
          '& .summary-icon': { display: 'none' },
        },
      })}
    >
      {items.map(({ key, icon: Icon, label, value, unit, tone }) => (
        <Box key={key} sx={{ px: 1.5, py: 1, minWidth: 0 }}>
          <Typography
            noWrap
            component="div"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              fontSize: 11,
              color: 'text.secondary',
            }}
          >
            {Icon && (
              <Icon className="summary-icon" sx={{ fontSize: 13, color: 'text.disabled' }} />
            )}
            {label}
          </Typography>
          <Typography
            noWrap
            component="div"
            sx={{
              fontSize: { xs: 13, sm: 16 },
              fontWeight: 800,
              letterSpacing: '-.01em',
              fontVariantNumeric: 'tabular-nums',
              color: tones[tone] || 'text.primary',
            }}
          >
            {value}
            {unit && (
              <Box
                component="span"
                sx={{
                  fontSize: { xs: 10, sm: 11.5 },
                  fontWeight: 600,
                  color: 'text.secondary',
                  ml: 0.25,
                }}
              >
                {unit}
              </Box>
            )}
          </Typography>
        </Box>
      ))}
    </Box>
  </Box>
);

export default MapReportSummary;

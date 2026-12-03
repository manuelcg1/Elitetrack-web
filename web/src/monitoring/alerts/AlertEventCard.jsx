import { Box, ButtonBase, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';

const pendingColor = '#F97316';

// Alerta pendiente en «En tiempo real», con el mismo lenguaje visual que la ventana emergente.
const AlertEventCard = ({
  event,
  severity,
  icon,
  fact,
  location,
  time,
  ago,
  statusLabel,
  selected,
  onClick,
}) => (
  <ButtonBase
    component="div"
    role="button"
    tabIndex={0}
    aria-pressed={selected}
    onClick={onClick}
    onKeyDown={(keyEvent) => {
      if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
        keyEvent.preventDefault();
        onClick();
      }
    }}
    sx={(theme) => ({
      position: 'relative',
      display: 'flex',
      alignItems: 'flex-start',
      gap: 1.5,
      width: '100%',
      textAlign: 'left',
      flex: 'none',
      overflow: 'hidden',
      py: 1.5,
      pr: 1.75,
      pl: 2,
      borderRadius: '14px',
      border: '1px solid',
      borderColor: selected ? 'primary.main' : 'divider',
      bgcolor: 'background.paper',
      boxShadow: selected
        ? `0 0 0 3px ${alpha(theme.palette.primary.main, 0.14)}`
        : '0 1px 2px rgba(15,23,42,.05)',
      transition: 'border-color .15s, box-shadow .15s',
      '&::before': {
        content: '""',
        position: 'absolute',
        inset: '0 auto 0 0',
        width: 4,
        bgcolor: severity.color,
      },
      '&:hover': { borderColor: selected ? 'primary.main' : 'text.disabled' },
    })}
  >
    <Box
      sx={{
        width: 36,
        height: 36,
        borderRadius: '10px',
        display: 'grid',
        placeItems: 'center',
        flex: 'none',
        color: severity.color,
        bgcolor: alpha(severity.color, 0.13),
        '& svg': { fontSize: 20 },
      }}
    >
      {icon}
    </Box>
    <Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 0.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 14, fontWeight: 700 }}>
          {event.alertName}
        </Typography>
        <Typography
          component="span"
          sx={{
            fontSize: 10.5,
            fontWeight: 800,
            letterSpacing: '.05em',
            textTransform: 'uppercase',
            color: severity.color,
            flex: 'none',
          }}
        >
          {severity.label}
        </Typography>
      </Box>
      <Typography noWrap sx={{ fontSize: 12.5, color: 'text.secondary' }}>
        <Box component="b" sx={{ color: 'text.primary' }}>
          {event.deviceName}
        </Box>
        {event.driverName && event.driverName !== '-' ? ` · ${event.driverName}` : ''}
      </Typography>
      {fact && (
        <Box
          sx={{
            width: 'max-content',
            maxWidth: '100%',
            fontSize: 12.5,
            color: 'text.secondary',
            bgcolor: alpha(severity.color, 0.08),
            borderRadius: '8px',
            px: 1,
            py: 0.375,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            '& strong': { color: severity.color, fontSize: 14 },
          }}
        >
          {fact}
        </Box>
      )}
      <Typography
        noWrap
        sx={{
          display: { xs: 'none', sm: 'flex' },
          alignItems: 'center',
          gap: 0.5,
          fontSize: 12,
          color: 'text.disabled',
        }}
      >
        <PlaceOutlinedIcon sx={{ fontSize: 14 }} />
        {location}
      </Typography>
    </Box>
    <Box sx={{ display: 'grid', justifyItems: 'end', gap: 0.75, flex: 'none' }}>
      <Box sx={{ textAlign: 'right' }}>
        <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary' }}>
          {time}
        </Typography>
        <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>{ago}</Typography>
      </Box>
      <Box
        component="span"
        sx={{
          fontSize: 11,
          fontWeight: 700,
          color: pendingColor,
          bgcolor: alpha(pendingColor, 0.1),
          borderRadius: 999,
          px: 1,
          whiteSpace: 'nowrap',
        }}
      >
        {statusLabel}
      </Box>
      {!selected && (
        <Box
          component="span"
          sx={{
            display: 'flex',
            alignItems: 'center',
            fontSize: 12,
            fontWeight: 700,
            color: 'primary.main',
          }}
        >
          Atender
          <ChevronRightIcon sx={{ fontSize: 16 }} />
        </Box>
      )}
    </Box>
  </ButtonBase>
);

export default AlertEventCard;

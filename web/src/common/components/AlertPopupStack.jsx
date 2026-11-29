import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, IconButton, Paper, Slide, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';
import CheckIcon from '@mui/icons-material/Check';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import SpeedIcon from '@mui/icons-material/Speed';
import RotateRightIcon from '@mui/icons-material/RotateRight';
import CarCrashIcon from '@mui/icons-material/CarCrash';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import PowerIcon from '@mui/icons-material/Power';
import BatteryAlertIcon from '@mui/icons-material/BatteryAlert';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import WifiOffIcon from '@mui/icons-material/WifiOff';
import WifiIcon from '@mui/icons-material/Wifi';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import { useTranslation } from './LocalizationProvider';
import fallback from '../../resources/l10n/en.json';

export const severityColors = {
  critical: '#D32F2F',
  high: '#F57C00',
  medium: '#FBC02D',
  low: '#1976D2',
};

export const iconByType = {
  speed: SpeedIcon,
  deviceOverspeed: SpeedIcon,
  hardCornering: RotateRightIcon,
  hardBraking: CarCrashIcon,
  hardAcceleration: TrendingUpIcon,
  geofenceEnter: LocationOnIcon,
  geofenceExit: LocationOnIcon,
  ignitionOn: PowerIcon,
  ignitionOff: PowerIcon,
  batteryLow: BatteryAlertIcon,
  powerCut: PowerIcon,
  deviceMoving: DirectionsCarIcon,
  stoppedTooLong: DirectionsCarIcon,
  deviceStopped: DirectionsCarIcon,
  deviceOffline: WifiOffIcon,
  deviceOnline: WifiIcon,
};

const severityKeys = {
  critical: 'bellSeverityCritical',
  high: 'bellSeverityHigh',
  medium: 'bellSeverityMedium',
  low: 'bellSeverityLow',
};

const formatClock = (value) =>
  value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

const formatNumber = (value) => (Number.isInteger(value) ? value : Number(value).toFixed(1));

const buttonSx = {
  height: 30,
  px: 1.5,
  borderRadius: '8px',
  fontSize: 12.5,
  fontWeight: 700,
  textTransform: 'none',
  '& .MuiButton-startIcon > *:nth-of-type(1)': { fontSize: 15 },
};

const Dot = () => (
  <Box
    component="span"
    sx={{ width: 3, height: 3, borderRadius: '50%', bgcolor: 'text.disabled', flex: 'none' }}
  />
);

// Dato principal de la alerta en una franja: el valor frente al límite, o el mensaje.
const AlertFact = ({ notification, color, Icon, t }) => {
  const event = notification.alertEvent;
  const value = event?.value;
  const threshold = event?.threshold;
  const unit = event?.unit || (notification.type === 'speed' ? 'km/h' : '');
  let content;
  if (value) {
    const over = threshold > 0 ? Math.round((value / threshold - 1) * 100) : 0;
    content = (
      <>
        <Box component="span" sx={{ fontSize: 15, fontWeight: 800, color, whiteSpace: 'nowrap' }}>
          {formatNumber(value)}
          <Box component="span" sx={{ fontSize: 11, fontWeight: 600, ml: 0.25 }}>
            {unit}
          </Box>
        </Box>
        {threshold > 0 && (
          <>
            <Box sx={{ width: '1px', height: 16, bgcolor: 'divider', flex: 'none' }} />
            <Box component="span" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
              {t('alertPopupLimit')}{' '}
              <Box component="strong" sx={{ color: 'text.primary' }}>
                {`${formatNumber(threshold)} ${unit}`}
              </Box>
            </Box>
          </>
        )}
        {over > 0 && (
          <Box
            component="span"
            sx={{
              ml: 'auto',
              fontSize: 11,
              fontWeight: 800,
              color: '#fff',
              bgcolor: color,
              borderRadius: '6px',
              px: 0.75,
              py: '1px',
            }}
          >
            {`+${over}%`}
          </Box>
        )}
      </>
    );
  } else if (notification.message) {
    content = (
      <Box
        component="span"
        title={notification.message}
        sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
      >
        {notification.message}
      </Box>
    );
  } else {
    return null;
  }
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        minHeight: 32,
        minWidth: 0,
        px: 1.25,
        py: 0.5,
        borderRadius: '9px',
        bgcolor: alpha(color, 0.08),
        fontSize: 12.5,
      }}
    >
      <Icon sx={{ fontSize: 15, color, flex: 'none' }} />
      {content}
    </Box>
  );
};

const AlertPopup = ({
  notification,
  compact,
  autoClose,
  duration,
  onClose,
  onLocation,
  onAcknowledge,
}) => {
  const translate = useTranslation();
  const t = (key) => translate(key) || fallback[key] || key;
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const collapsed = compact && !expanded;
  const remainingRef = useRef(duration);
  const startedAtRef = useRef(0);
  const color = severityColors[notification.severity] || severityColors.medium;
  const AlertIcon = iconByType[notification.type] || NotificationsActiveIcon;
  const handleClose = useCallback(() => onClose(notification.key), [notification.key, onClose]);
  const handleLocation = useCallback(() => onLocation(notification), [notification, onLocation]);

  useEffect(() => {
    if (!autoClose || paused) {
      return undefined;
    }
    startedAtRef.current = Date.now();
    const timeout = setTimeout(handleClose, remainingRef.current);
    return () => {
      clearTimeout(timeout);
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - startedAtRef.current),
      );
    };
  }, [autoClose, handleClose, paused]);

  const severityLabel =
    severityKeys[notification.severity] && t(severityKeys[notification.severity]);
  const meta = [
    severityLabel && (
      <Box
        key="severity"
        component="span"
        sx={{
          fontSize: 10,
          fontWeight: 800,
          letterSpacing: '.05em',
          textTransform: 'uppercase',
          color,
        }}
      >
        {severityLabel}
      </Box>
    ),
    notification.deviceName && (
      <Box key="device" component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>
        {notification.deviceName}
      </Box>
    ),
    notification.driverName && (
      <Box key="driver" component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {notification.driverName}
      </Box>
    ),
  ].filter(Boolean);
  const showLocation = notification.deviceId > 0;
  const showAcknowledge = Boolean(onAcknowledge && notification.alertEvent?.id);

  return (
    <Slide direction="left" in mountOnEnter>
      <Paper
        elevation={0}
        role="alert"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        sx={(theme) => ({
          position: 'relative',
          width: { xs: 'calc(100vw - 24px)', sm: 344 },
          maxWidth: 380,
          borderRadius: '14px',
          overflow: 'hidden',
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: alpha(theme.palette.background.paper, 0.96),
          backdropFilter: 'blur(16px) saturate(1.3)',
          boxShadow:
            theme.palette.mode === 'dark'
              ? '0 2px 6px rgba(0,0,0,.4), 0 18px 44px rgba(0,0,0,.55)'
              : '0 2px 6px rgba(15,23,42,.06), 0 18px 44px rgba(15,23,42,.18)',
          '&::before': {
            content: '""',
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: 3,
            bgcolor: color,
          },
        })}
      >
        <Box
          onClick={collapsed ? () => setExpanded(true) : undefined}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.25,
            pt: 1.25,
            pr: 0.75,
            pl: 1.75,
            pb: collapsed ? 1.25 : 0,
            cursor: collapsed ? 'pointer' : 'default',
          }}
        >
          <Box
            sx={{
              display: 'grid',
              placeItems: 'center',
              width: 32,
              height: 32,
              flex: 'none',
              borderRadius: '10px',
              color,
              bgcolor: alpha(color, 0.14),
            }}
          >
            <AlertIcon sx={{ fontSize: 18 }} />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              noWrap
              title={notification.title}
              sx={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.3 }}
            >
              {notification.title}
            </Typography>
            {meta.length > 0 && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.75,
                  fontSize: 11.5,
                  color: 'text.secondary',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                }}
              >
                {meta.flatMap((item, index) =>
                  index ? [<Dot key={`dot-${item.key}`} />, item] : [item],
                )}
              </Box>
            )}
          </Box>
          {notification.eventTime && (
            <Typography
              title={notification.time}
              sx={{ fontSize: 11.5, color: 'text.disabled', alignSelf: 'flex-start', mt: '3px' }}
            >
              {formatClock(notification.eventTime)}
            </Typography>
          )}
          <IconButton
            size="small"
            aria-label="Cerrar"
            onClick={handleClose}
            sx={{ alignSelf: 'flex-start', width: 26, height: 26, borderRadius: '8px' }}
          >
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Box>
        {!collapsed && (
          <Box sx={{ display: 'grid', gap: 0.75, pt: 1, pr: 1.5, pl: 1.75 }}>
            <AlertFact notification={notification} color={color} Icon={AlertIcon} t={t} />
            {notification.address && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.75,
                  minWidth: 0,
                  fontSize: 12,
                  color: 'text.secondary',
                }}
              >
                <PlaceOutlinedIcon sx={{ fontSize: 14, color: 'text.disabled', flex: 'none' }} />
                <Box
                  component="span"
                  title={notification.address}
                  sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {notification.address}
                </Box>
              </Box>
            )}
          </Box>
        )}
        {!collapsed && (
          <Stack
            direction="row"
            spacing={0.75}
            justifyContent="flex-end"
            sx={{ pt: 1, pr: 1.25, pb: 1.25, pl: 1.75 }}
          >
            {showAcknowledge && (
              <Button
                size="small"
                color="inherit"
                startIcon={<CheckIcon />}
                onClick={() => onAcknowledge(notification)}
                sx={{ ...buttonSx, color: 'text.secondary' }}
              >
                {t('bellAcknowledge')}
              </Button>
            )}
            {showLocation && (
              <Button
                size="small"
                variant="contained"
                disableElevation
                startIcon={<LocationOnIcon />}
                onClick={handleLocation}
                sx={buttonSx}
              >
                {t('alertPopupShowLocation')}
              </Button>
            )}
          </Stack>
        )}
        {autoClose && (
          <Box sx={{ height: 2 }}>
            <Box
              sx={{
                height: '100%',
                bgcolor: color,
                opacity: 0.5,
                transformOrigin: 'left',
                animation: `alertPopupTimer ${duration}ms linear forwards`,
                animationPlayState: paused ? 'paused' : 'running',
                '@keyframes alertPopupTimer': {
                  from: { transform: 'scaleX(1)' },
                  to: { transform: 'scaleX(0)' },
                },
              }}
            />
          </Box>
        )}
      </Paper>
    </Slide>
  );
};

const AlertPopupStack = ({
  notifications,
  autoClose,
  duration,
  onClose,
  onLocation,
  onAcknowledge,
}) => (
  <Stack
    spacing={1}
    sx={{
      position: 'fixed',
      zIndex: (theme) => theme.zIndex.snackbar,
      top: { xs: 72, sm: 20 },
      right: { xs: 12, sm: 20 },
      pointerEvents: 'none',
      alignItems: 'flex-end',
    }}
  >
    {/* La más reciente arriba y completa; las anteriores, compactas (se abren con un clic). */}
    {[...notifications].reverse().map((notification, index) => (
      <Box key={notification.key} sx={{ pointerEvents: 'auto' }}>
        <AlertPopup
          notification={notification}
          compact={index > 0}
          autoClose={autoClose}
          duration={duration}
          onClose={onClose}
          onLocation={onLocation}
          onAcknowledge={onAcknowledge}
        />
      </Box>
    ))}
  </Stack>
);

export default AlertPopupStack;

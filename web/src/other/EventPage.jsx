import { useCallback, useState } from 'react';

import { Box, Chip, Paper, Typography, AppBar, Toolbar, IconButton } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { makeStyles } from 'tss-react/mui';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useEffectAsync } from '../reactHelper';
import { useTranslation } from '../common/components/LocalizationProvider';
import MapView from '../map/core/MapView';
import MapCamera from '../map/MapCamera';
import MapPositions from '../map/MapPositions';
import MapGeofence from '../map/MapGeofence';
import StatusCard from '../common/components/StatusCard';
import { formatNotificationTitle, formatTime } from '../common/util/formatter';
import MapScale from '../map/MapScale';
import BackIcon from '../common/components/BackIcon';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { severityColors } from '../common/components/AlertPopupStack';
import fallback from '../resources/l10n/en.json';

const useStyles = makeStyles()((theme) => ({
  root: {
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
  },
  toolbar: {
    zIndex: 1,
  },
  mapContainer: {
    position: 'relative',
    flexGrow: 1,
  },
  info: {
    position: 'absolute',
    zIndex: 2,
    top: theme.spacing(2),
    left: theme.spacing(2),
    maxWidth: 'min(360px, calc(100% - 32px))',
    padding: theme.spacing(1.5, 2),
    borderRadius: 14,
    border: `1px solid ${theme.palette.divider}`,
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.06), 0 4px 14px rgba(15, 23, 42, 0.1)',
  },
}));

const severityKeys = {
  critical: 'bellSeverityCritical',
  high: 'bellSeverityHigh',
  medium: 'bellSeverityMedium',
  low: 'bellSeverityLow',
};

// Página con el lugar exacto de un evento (/event/:id) o de una alerta del módulo Alertas
// (/alert-event/:id): marca la posición registrada en ese momento, no la actual del vehículo.
const EventPage = ({ alert: isAlert = false }) => {
  const { classes } = useStyles();
  const navigate = useNavigate();
  const location = useLocation();
  const translate = useTranslation();
  const t = (key) => translate(key) || fallback[key] || key;
  const devices = useSelector((state) => state.devices.items);

  const { id } = useParams();

  // La campana envía la alerta al navegar; sirve de respaldo si no se puede volver a leer.
  const [event, setEvent] = useState(isAlert ? location.state?.alert : undefined);
  const [alertName, setAlertName] = useState(location.state?.alert?.alertName);
  const [position, setPosition] = useState();
  const [showCard, setShowCard] = useState(false);
  const [positionLoaded, setPositionLoaded] = useState(false);

  const formatType = (item) =>
    formatNotificationTitle(t, {
      type: item.type,
      attributes: {
        alarms: item.attributes?.alarm,
      },
    });

  const onMarkerClick = useCallback(
    (positionId) => {
      setShowCard(Boolean(positionId));
    },
    [setShowCard],
  );

  useEffectAsync(async () => {
    if (!id) return;
    // Al pasar de un evento o alerta a otro, se parte de cero.
    setEvent(isAlert ? location.state?.alert : undefined);
    setAlertName(location.state?.alert?.alertName);
    setPosition(undefined);
    setPositionLoaded(false);
    setShowCard(false);
    try {
      const response = await fetchOrThrow(`/api/${isAlert ? 'alert-events' : 'events'}/${id}`);
      setEvent(await response.json());
    } catch (error) {
      if (!isAlert || !location.state?.alert) throw error;
    }
  }, [id, isAlert]);

  // El nombre de la alerta no se guarda con el evento: se busca si no vino de la campana.
  useEffectAsync(async () => {
    if (isAlert && event?.alertId && !event.alertName && !alertName) {
      try {
        const response = await fetchOrThrow(`/api/alerts/${event.alertId}`);
        setAlertName((await response.json()).name);
      } catch {
        // sin nombre: se muestra el mensaje de la alerta
      }
    }
  }, [isAlert, event?.alertId]);

  useEffectAsync(async () => {
    if (!event) return;
    if (event.positionId) {
      try {
        const response = await fetchOrThrow(`/api/positions?id=${event.positionId}`);
        const positions = await response.json();
        if (positions.length > 0) {
          setPosition(positions[0]);
          setPositionLoaded(true);
          return;
        }
      } catch (error) {
        if (!isAlert) throw error;
      }
    }
    // Sin posición guardada: se marca el punto con las coordenadas de la alerta.
    if (isAlert && event.latitude && event.longitude) {
      setPosition({
        id: 0,
        deviceId: event.deviceId,
        latitude: event.latitude,
        longitude: event.longitude,
        course: 0,
        fixTime: event.eventTime,
        attributes: {},
      });
    }
    setPositionLoaded(true);
  }, [event?.id, event?.positionId]);

  const deviceName = event && (devices[event.deviceId]?.name || event.deviceName);
  const name = event && (event.alertName || alertName || event.message);
  let title = event ? formatType(event) : '';
  if (isAlert && event) {
    title = [name, deviceName].filter(Boolean).join(' · ');
  }

  let detail = null;
  if (isAlert && event) {
    detail = event.message !== name ? event.message : null;
    if (event.type === 'speed' && event.value) {
      const unit = event.unit || 'km/h';
      detail = `${t('bellSpeed')}: ${event.value.toFixed(1)} ${unit}`;
      if (event.threshold) {
        detail += ` · ${t('bellLimit')} ${event.threshold} ${unit}`;
      }
    }
  }
  const severityColor = event && (severityColors[event.severity] || severityColors.medium);

  return (
    <div className={classes.root}>
      <AppBar color="inherit" position="static" className={classes.toolbar}>
        <Toolbar>
          <IconButton color="inherit" edge="start" sx={{ mr: 2 }} onClick={() => navigate('/')}>
            <BackIcon />
          </IconButton>
          <Typography variant="h6" noWrap>
            {title}
          </Typography>
        </Toolbar>
      </AppBar>
      <div className={classes.mapContainer}>
        <MapView>
          <MapGeofence />
          {position && (
            <MapPositions
              positions={[position]}
              onMarkerClick={onMarkerClick}
              titleField="fixTime"
            />
          )}
        </MapView>
        <MapScale />
        {position && <MapCamera latitude={position.latitude} longitude={position.longitude} />}
        {isAlert && event && (
          <Paper elevation={0} className={classes.info}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
              {event.severity && (
                <Chip
                  size="small"
                  label={t(severityKeys[event.severity] || 'bellSeverityMedium')}
                  sx={{
                    height: 20,
                    fontWeight: 700,
                    color: severityColor,
                    bgcolor: alpha(severityColor, 0.14),
                  }}
                />
              )}
              <Typography variant="caption" color="text.secondary">
                {formatTime(event.eventTime, 'seconds')}
              </Typography>
            </Box>
            {detail && (
              <Typography variant="body2" fontWeight={600}>
                {detail}
              </Typography>
            )}
            {event.address && (
              <Typography variant="caption" color="text.secondary" component="div">
                {event.address}
              </Typography>
            )}
            {positionLoaded && !position && (
              <Typography variant="caption" color="text.secondary" component="div">
                {t('bellNoLocation')}
              </Typography>
            )}
          </Paper>
        )}
        {position?.id > 0 && showCard && (
          <StatusCard
            deviceId={position.deviceId}
            position={position}
            onClose={() => setShowCard(false)}
            disableActions
          />
        )}
      </div>
    </div>
  );
};

export default EventPage;

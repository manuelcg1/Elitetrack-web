import { useCallback, useEffect } from 'react';
import { useTheme, alpha } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { Box, Button, Paper, Typography } from '@mui/material';

import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import MapView, { map } from '../map/core/MapView';
import MapSelectedDevice from '../map/main/MapSelectedDevice';
import MapAccuracy from '../map/main/MapAccuracy';
import MapGeofence from '../map/MapGeofence';
import MapCurrentLocation from '../map/MapCurrentLocation';
import PoiMap from '../map/main/PoiMap';
import MapPadding from '../map/MapPadding';
import { devicesActions } from '../store';
import MapDefaultCamera from '../map/main/MapDefaultCamera';
import MapLiveRoutes from '../map/main/MapLiveRoutes';
import MapPositions from '../map/MapPositions';
import MapOverlay from '../map/overlay/MapOverlay';
import MapGeocoder from '../map/geocoder/MapGeocoder';
import MapScale from '../map/MapScale';
import MapNotification from '../map/notification/MapNotification';
import useFeatures from '../common/util/useFeatures';
import { severityColors } from '../common/components/AlertPopupStack';

const MainMap = ({
  filteredPositions,
  selectedPosition,
  onEventsClick,
  desktopPadding,
  notificationLocation,
  hasVisibleDevices,
  mapStart = 0,
  onShowAllDevices,
}) => {
  const theme = useTheme();
  const dispatch = useDispatch();

  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  const hasDevices = useSelector((state) => Object.keys(state.devices.items).length > 0);
  const eventsAvailable = useSelector(
    (state) => !!state.events.items.length || !!state.bell.alerts.length,
  );
  // Sin ver: eventos y alertas posteriores a la última vez que se abrió la campana.
  const unseenEvents = useSelector(
    (state) =>
      state.events.items.filter((event) => (Date.parse(event.eventTime) || 0) > state.bell.seenAt)
        .length,
  );
  const unseenAlerts = useSelector(
    (state) =>
      state.bell.alerts.filter((alert) => (Date.parse(alert.eventTime) || 0) > state.bell.seenAt),
    shallowEqual,
  );
  const topSeverity = ['critical', 'high', 'medium', 'low'].find((severity) =>
    unseenAlerts.some((alert) => alert.severity === severity),
  );

  const features = useFeatures();

  useEffect(() => {
    if (notificationLocation) {
      map.easeTo({
        center: notificationLocation,
        zoom: Math.max(map.getZoom(), 15),
      });
    }
  }, [notificationLocation]);

  const onMarkerClick = useCallback(
    (_, deviceId) => {
      dispatch(devicesActions.selectId(deviceId));
    },
    [dispatch],
  );

  return (
    <>
      <MapView>
        <MapOverlay />
        <MapGeofence />
        <MapAccuracy positions={filteredPositions} />
        <MapLiveRoutes deviceIds={filteredPositions.map((p) => p.deviceId)} />
        <MapPositions
          positions={filteredPositions}
          onMarkerClick={onMarkerClick}
          selectedPosition={selectedPosition}
          showStatus
        />
        <MapDefaultCamera
          filteredPositions={filteredPositions}
          selectedPosition={selectedPosition}
        />
        {selectedPosition && <MapSelectedDevice />}
        <PoiMap />
      </MapView>
      {!hasVisibleDevices && (
        <Paper
          elevation={0}
          sx={(th) => ({
            position: 'fixed',
            zIndex: 4,
            top: { xs: 72, md: 16 },
            // Centrado en la parte del mapa que no tapan el menú ni la tarjeta.
            left: { xs: '50%', md: `calc((100% + ${mapStart}px) / 2)` },
            transform: 'translateX(-50%)',
            maxWidth: 'calc(100% - 32px)',
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            py: 1,
            pl: 1.5,
            pr: hasDevices ? 1 : 2,
            borderRadius: '14px',
            border: `1px solid ${th.palette.divider}`,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.06), 0 4px 14px rgba(15, 23, 42, 0.1)',
            backgroundColor: alpha(th.palette.background.paper, 0.92),
            backdropFilter: 'blur(12px)',
            transition: 'left .2s',
          })}
        >
          <Box
            sx={(th) => ({
              width: 30,
              height: 30,
              flex: 'none',
              borderRadius: '9px',
              display: 'grid',
              placeItems: 'center',
              color: th.palette.success.main,
              backgroundColor: alpha(th.palette.success.main, 0.12),
            })}
          >
            <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={700} noWrap>
              No hay vehículos visibles
            </Typography>
            <Typography variant="caption" color="text.secondary" component="div" noWrap>
              Actívalos en la lista o muéstralos todos.
            </Typography>
          </Box>
          {hasDevices && onShowAllDevices && (
            <Button
              size="small"
              variant="contained"
              color="success"
              disableElevation
              onClick={onShowAllDevices}
              sx={{ borderRadius: '10px', fontWeight: 700, flex: 'none', textTransform: 'none' }}
            >
              Mostrar todos
            </Button>
          )}
        </Paper>
      )}
      <MapScale />
      <MapCurrentLocation />
      <MapGeocoder />
      {!features.disableEvents && (
        <MapNotification
          enabled={eventsAvailable}
          count={unseenEvents + unseenAlerts.length}
          color={topSeverity ? severityColors[topSeverity] : theme.palette.primary.main}
          onClick={onEventsClick}
        />
      )}
      {desktop && (
        <MapPadding
          start={
            desktopPadding ??
            parseInt(theme.dimensions.drawerWidthDesktop, 10) + parseInt(theme.spacing(1.5), 10)
          }
        />
      )}
    </>
  );
};

export default MainMap;

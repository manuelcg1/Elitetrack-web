import { useCallback, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useTheme } from '@mui/material/styles';
import {
  Box,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import GpsFixedIcon from '@mui/icons-material/GpsFixed';
import LocationSearchingIcon from '@mui/icons-material/LocationSearching';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import { formatAddress, formatTime } from '../common/util/formatter';
import { speedFromKnots, speedUnitString } from '../common/util/converter';
import ReportFilter from './components/ReportFilter';
import { useAttributePreference, usePreference } from '../common/util/preferences';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import ReportsMenu from './components/ReportsMenu';
import { useCatch } from '../reactHelper';
import useReportStyles from './common/useReportStyles';
import MapView from '../map/core/MapView';
import MapCamera from '../map/MapCamera';
import MapPositions from '../map/MapPositions';
import MapGeofence from '../map/MapGeofence';
import MapScale from '../map/MapScale';
import AddressValue from '../common/components/AddressValue';
import TableShimmer from '../common/components/TableShimmer';
import fetchOrThrow from '../common/util/fetchOrThrow';
import exportExcel from '../common/util/exportExcel';
import ReportMapSplit from './components/ReportMapSplit';
import fallback from '../resources/l10n/en.json';

const DAY = 86400000;

const motionTones = {
  moving: '#22c55e',
  stopped: '#f59e0b',
  none: '#64748b',
};

// Margen al encuadrar los vehículos: deja sitio a las etiquetas y a los controles del mapa.
const positionsPadding = () => ({ top: 48, bottom: 56, left: 56, right: 96 });

const LatestPositionReportPage = () => {
  const { classes } = useReportStyles();
  const translate = useTranslation();
  const t = useCallback((key) => translate(key) || fallback[key], [translate]);
  const theme = useTheme();

  const groups = useSelector((state) => state.groups.items);
  const geofences = useSelector((state) => state.geofences.items);

  const speedUnit = useAttributePreference('speedUnit');
  const coordinateFormat = usePreference('coordinateFormat');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const tableBodyRef = useRef();

  // Duración corta: «35 m», «5 h 40 m» o «1 d 15 h».
  const formatSpan = useCallback(
    (value) => {
      const days = Math.floor(value / DAY);
      const hours = Math.floor((value % DAY) / 3600000);
      const minutes = Math.floor((value % 3600000) / 60000);
      const h = t('sharedHourAbbreviation');
      const m = t('sharedMinuteAbbreviation');
      if (days) {
        return `${days} ${t('reportLatestDayAbbreviation')} ${hours} ${h}`;
      }
      return hours ? `${hours} ${h} ${minutes} ${m}` : `${minutes} ${m}`;
    },
    [t],
  );

  const formatAgo = useCallback(
    (value) => {
      const elapsed = Math.max(now - new Date(value).getTime(), 0);
      if (elapsed < 3600000) {
        return `${t('reportLatestAgo')} ${Math.floor(elapsed / 60000)} ${t('sharedMinuteAbbreviation')}`;
      }
      if (elapsed < DAY) {
        return `${t('reportLatestAgo')} ${Math.floor(elapsed / 3600000)} ${t('sharedHourAbbreviation')}`;
      }
      return `${t('reportLatestAgo')} ${Math.floor(elapsed / DAY)} ${t('reportLatestDayAbbreviation')}`;
    },
    [now, t],
  );

  const motionState = (item) => {
    if (!item.position) {
      return 'none';
    }
    return item.motion ? 'moving' : 'stopped';
  };

  const motionText = (item) => {
    switch (motionState(item)) {
      case 'moving':
        return `${t('reportLatestMoving')} · ${Math.round(speedFromKnots(item.position.speed, speedUnit))} ${speedUnitString(speedUnit, t)}`;
      case 'stopped':
        return item.motionTime
          ? `${t('reportLatestStopped')} · ${formatSpan(Math.max(now - new Date(item.motionTime).getTime(), 0))}`
          : t('reportLatestStopped');
      default:
        return t('reportLatestNoPosition');
    }
  };

  const geofenceNames = (item) =>
    (item.position?.geofenceIds || []).map((id) => geofences[id]?.name).filter((name) => name);

  const positions = useMemo(
    () => items.filter((item) => item.position).map((item) => item.position),
    [items],
  );

  const selectItem = useCallback(
    (item) => {
      setSelectedItem(item);
      const row = items.indexOf(item);
      tableBodyRef.current
        ?.querySelector(`[data-index="${row}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    },
    [items],
  );

  const onMarkerClick = useCallback(
    (positionId, deviceId) => {
      const item = items.find((value) => value.deviceId === deviceId);
      if (item) {
        selectItem(item);
      }
    },
    [items, selectItem],
  );

  const onShow = useCatch(async ({ deviceIds, groupIds }) => {
    const query = new URLSearchParams();
    deviceIds.forEach((deviceId) => query.append('deviceId', deviceId));
    groupIds.forEach((groupId) => query.append('groupId', groupId));
    setSelectedItem(null);
    setLoading(true);
    try {
      const response = await fetchOrThrow(`/api/reports/latest?${query.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      setItems(await response.json());
      setNow(Date.now());
    } finally {
      setLoading(false);
    }
  });

  const onExport = useCatch(async () => {
    const rows = items.map((item) => {
      const names = geofenceNames(item);
      let location = '';
      if (item.position) {
        location = names.length ? names.join(', ') : formatAddress(item.position, coordinateFormat);
      }
      return {
        [t('sharedDevice')]: item.deviceName,
        [t('groupDialog')]: groups[item.groupId]?.name || '',
        [t('positionDeviceTime')]: item.position
          ? formatTime(item.position.deviceTime, 'seconds')
          : '',
        [t('sharedLocation')]: location,
        [t('positionMotion')]: motionText(item),
      };
    });
    if (rows.length) {
      await exportExcel(
        t('reportLatestPosition'),
        'latest.xlsx',
        new Map([[t('reportLatestPosition'), rows]]),
        theme,
      );
    }
  });

  const renderLocation = (item) => {
    if (!item.position) {
      return '—';
    }
    const names = geofenceNames(item);
    if (names.length) {
      return names.map((name) => (
        <Box
          key={name}
          component="span"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.25,
            mr: 0.75,
            px: 0.75,
            borderRadius: '6px',
            fontSize: 12.5,
            fontWeight: 600,
            color: '#7c3aed',
            bgcolor: 'rgba(167, 139, 250, 0.16)',
            whiteSpace: 'nowrap',
          }}
        >
          <PlaceOutlinedIcon sx={{ fontSize: 14 }} />
          {name}
        </Box>
      ));
    }
    return (
      <AddressValue
        latitude={item.position.latitude}
        longitude={item.position.longitude}
        originalAddress={item.position.address}
      />
    );
  };

  return (
    <PageLayout menu={<ReportsMenu />} breadcrumbs={['reportTitle', 'reportLatestPosition']}>
      <div className={classes.container}>
        <ReportMapSplit
          storageKey="reportLatestSplitHeight"
          mapPanel={
            positions.length ? (
              <div className={classes.containerMap}>
                <MapView>
                  <MapGeofence />
                  <MapPositions
                    positions={positions}
                    onMarkerClick={onMarkerClick}
                    selectedPosition={selectedItem?.position}
                  />
                </MapView>
                <MapScale />
                {selectedItem?.position ? (
                  <MapCamera
                    latitude={selectedItem.position.latitude}
                    longitude={selectedItem.position.longitude}
                  />
                ) : (
                  <MapCamera positions={positions} getPadding={positionsPadding} />
                )}
              </div>
            ) : null
          }
          contentPanel={
            <div className={classes.containerMain}>
              <div className={classes.header}>
                <ReportFilter
                  onShow={onShow}
                  onExport={onExport}
                  deviceType="multiple"
                  loading={loading}
                  noPeriod
                />
              </div>
              <Table className={classes.compactTable}>
                <TableHead>
                  <TableRow>
                    <TableCell className={classes.columnAction} />
                    <TableCell>{t('sharedDevice')}</TableCell>
                    <TableCell>{t('groupDialog')}</TableCell>
                    <TableCell>{t('positionDeviceTime')}</TableCell>
                    <TableCell>{t('sharedLocation')}</TableCell>
                    <TableCell>{t('positionMotion')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody ref={tableBodyRef}>
                  {!loading ? (
                    items.map((item, index) => {
                      const state = motionState(item);
                      const old =
                        item.position && now - new Date(item.position.deviceTime).getTime() > DAY;
                      return (
                        <TableRow
                          key={item.deviceId}
                          data-index={index}
                          hover={Boolean(item.position)}
                          selected={selectedItem === item}
                          onClick={() => item.position && setSelectedItem(item)}
                          sx={{ cursor: item.position ? 'pointer' : 'default' }}
                        >
                          <TableCell className={classes.columnAction} padding="none">
                            {item.position &&
                              (selectedItem === item ? (
                                <IconButton
                                  size="small"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setSelectedItem(null);
                                  }}
                                >
                                  <GpsFixedIcon fontSize="small" />
                                </IconButton>
                              ) : (
                                <IconButton size="small">
                                  <LocationSearchingIcon fontSize="small" />
                                </IconButton>
                              ))}
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>{item.deviceName}</TableCell>
                          <TableCell>{groups[item.groupId]?.name || '—'}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {item.position ? (
                              <>
                                <Box
                                  component="span"
                                  sx={old ? { color: '#d97706', fontWeight: 600 } : null}
                                >
                                  {formatTime(item.position.deviceTime, 'seconds')}
                                </Box>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ display: 'block', lineHeight: 1.2 }}
                                >
                                  {formatAgo(item.position.deviceTime)}
                                </Typography>
                              </>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                          <TableCell>{renderLocation(item)}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Box
                              component="span"
                              sx={{
                                display: 'inline-block',
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                mr: 0.75,
                                bgcolor: motionTones[state],
                              }}
                            />
                            {motionText(item)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableShimmer columns={6} startAction />
                  )}
                </TableBody>
              </Table>
            </div>
          }
        />
      </div>
    </PageLayout>
  );
};

export default LatestPositionReportPage;

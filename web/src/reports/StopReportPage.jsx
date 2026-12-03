import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { alpha, useTheme } from '@mui/material/styles';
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
import {
  formatAddress,
  formatDistance,
  formatVolume,
  formatTime,
  formatNumericHours,
} from '../common/util/formatter';
import ReportFilter from './components/ReportFilter';
import { useAttributePreference, usePreference } from '../common/util/preferences';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import ReportsMenu from './components/ReportsMenu';
import ColumnSelect from './components/ColumnSelect';
import usePersistedState from '../common/util/usePersistedState';
import { useCatch } from '../reactHelper';
import useReportStyles from './common/useReportStyles';
import MapStopPoints, { stopTone, stopTones } from '../map/MapStopPoints';
import MapSummaryControl from '../map/MapSummaryControl';
import MapView from '../map/core/MapView';
import MapCamera from '../map/MapCamera';
import AddressValue from '../common/components/AddressValue';
import TableShimmer from '../common/components/TableShimmer';
import MapGeofence from '../map/MapGeofence';
import scheduleReport from './common/scheduleReport';
import MapScale from '../map/MapScale';
import fetchOrThrow from '../common/util/fetchOrThrow';
import exportExcel from '../common/util/exportExcel';
import { deviceEquality } from '../common/util/deviceEquality';
import ReportMapSplit from './components/ReportMapSplit';
import fallback from '../resources/l10n/en.json';

const columnsArray = [
  ['startTime', 'reportStartTime'],
  ['startOdometer', 'positionOdometer'],
  ['address', 'positionAddress'],
  ['endTime', 'reportEndTime'],
  ['duration', 'reportDuration'],
  ['engineHours', 'reportEngineHours'],
  ['spentFuel', 'reportSpentFuel'],
];
const columnsMap = new Map(columnsArray);

const stopsIcon =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M18.9 6a1.5 1.5 0 0 0-1.4-1h-11a1.5 1.5 0 0 0-1.4 1L3 12v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h12v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-8zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11z"/></svg>';

// Margen al encuadrar las paradas: deja sitio a las etiquetas y a los controles del mapa.
const stopsPadding = () => ({ top: 40, bottom: 56, left: 48, right: 96 });

const StopDot = ({ duration }) => (
  <Box
    component="span"
    sx={{
      display: 'inline-block',
      width: 8,
      height: 8,
      borderRadius: '50%',
      mr: 0.75,
      bgcolor: stopTones[stopTone(duration)],
    }}
  />
);

const StopReportPage = () => {
  const navigate = useNavigate();
  const { classes } = useReportStyles();
  const translate = useTranslation();
  const t = (key) => translate(key) || fallback[key];
  const theme = useTheme();

  const devices = useSelector((state) => state.devices.items, deviceEquality(['id', 'name']));

  const distanceUnit = useAttributePreference('distanceUnit');
  const volumeUnit = useAttributePreference('volumeUnit');
  const coordinateFormat = usePreference('coordinateFormat');

  const [columns, setColumns] = usePersistedState('stopColumns', [
    'startTime',
    'endTime',
    'startOdometer',
    'address',
  ]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showAll, setShowAll] = usePersistedState('reportStopsShowAll', false);
  const tableBodyRef = useRef();

  // Tiempo detenido corto para la etiqueta del mapa: «23 m» o «1 h 12 m».
  const formatStopDuration = useCallback(
    (value) => {
      const hours = Math.floor(value / 3600000);
      const minutes = Math.floor((value % 3600000) / 60000);
      const m = `${minutes} ${translate('sharedMinuteAbbreviation')}`;
      return hours ? `${hours} ${translate('sharedHourAbbreviation')} ${m}` : m;
    },
    [translate],
  );

  const mapItems = useMemo(() => {
    if (showAll) {
      return items;
    }
    return selectedItem ? [selectedItem] : [];
  }, [items, showAll, selectedItem]);

  const mapStops = useMemo(
    () =>
      mapItems.map((item) => ({
        latitude: item.latitude,
        longitude: item.longitude,
        duration: item.duration,
        name: devices[item.deviceId]?.name || String(item.deviceId),
        label: formatStopDuration(item.duration),
      })),
    [mapItems, devices, formatStopDuration],
  );

  const onStopClick = useCallback(
    (index) => {
      const item = mapItems[index];
      setSelectedItem(item);
      const row = items.indexOf(item);
      tableBodyRef.current
        ?.querySelector(`[data-index="${row}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    },
    [mapItems, items],
  );

  const onShow = useCatch(async ({ deviceIds, groupIds, from, to }) => {
    const query = new URLSearchParams({ from, to });
    deviceIds.forEach((deviceId) => query.append('deviceId', deviceId));
    groupIds.forEach((groupId) => query.append('groupId', groupId));
    setSelectedItem(null);
    setLoading(true);
    try {
      const response = await fetchOrThrow(`/api/reports/stops?${query.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      setItems(await response.json());
    } finally {
      setLoading(false);
    }
  });

  const onExport = useCatch(async () => {
    const sheets = new Map();
    items.forEach((item) => {
      const deviceName = devices[item.deviceId].name;
      if (!sheets.has(deviceName)) {
        sheets.set(deviceName, []);
      }
      const row = {};
      columns.forEach((key) => {
        const header = t(columnsMap.get(key));
        if (key === 'address') {
          row[header] = formatAddress(item, coordinateFormat);
        } else {
          row[header] = formatValue(item, key);
        }
      });
      sheets.get(deviceName).push(row);
    });
    await exportExcel(t('reportStops'), 'stops.xlsx', sheets, theme);
  });

  const onSchedule = useCatch(async (deviceIds, groupIds, report) => {
    report.type = 'stops';
    await scheduleReport(deviceIds, groupIds, report);
    navigate('/reports/scheduled');
  });

  const formatValue = (item, key) => {
    const value = item[key];
    switch (key) {
      case 'deviceId':
        return devices[value].name;
      case 'startTime':
      case 'endTime':
        return formatTime(value, 'minutes');
      case 'startOdometer':
        return formatDistance(value, distanceUnit, t);
      case 'duration':
        return formatNumericHours(value, t);
      case 'engineHours':
        return value > 0 ? formatNumericHours(value, t) : null;
      case 'spentFuel':
        return value > 0 ? formatVolume(value, volumeUnit, t) : null;
      case 'address':
        return (
          <AddressValue
            latitude={item.latitude}
            longitude={item.longitude}
            originalAddress={value}
          />
        );
      default:
        return value;
    }
  };

  return (
    <PageLayout menu={<ReportsMenu />} breadcrumbs={['reportTitle', 'reportStops']}>
      <div className={classes.container}>
        <ReportMapSplit
          storageKey="reportStopsSplitHeight"
          mapPanel={
            items.length || selectedItem ? (
              <div className={classes.containerMap}>
                <MapView>
                  <MapGeofence />
                  <MapStopPoints
                    stops={mapStops}
                    selectedIndex={selectedItem ? mapItems.indexOf(selectedItem) : -1}
                    onClick={onStopClick}
                  />
                </MapView>
                <MapScale />
                <MapSummaryControl
                  open={showAll}
                  label={t('reportStopsShowAll')}
                  icon={stopsIcon}
                  badge={items.length || null}
                  onClick={() => setShowAll(!showAll)}
                />
                {selectedItem && (
                  <MapCamera latitude={selectedItem.latitude} longitude={selectedItem.longitude} />
                )}
                {!selectedItem && items.length > 0 && (
                  <MapCamera positions={items} getPadding={stopsPadding} />
                )}
                {showAll && items.length > 0 && (
                  <Box
                    sx={(theme) => ({
                      position: 'absolute',
                      zIndex: 2,
                      bottom: 36,
                      left: 10,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.25,
                      px: 1.25,
                      py: 0.5,
                      borderRadius: '10px',
                      border: `1px solid ${theme.palette.divider}`,
                      bgcolor: alpha(theme.palette.background.paper, 0.92),
                      boxShadow: theme.shadows[1],
                      fontSize: 11.5,
                      color: 'text.secondary',
                      '@media print': { display: 'none' },
                    })}
                  >
                    <Typography
                      component="span"
                      sx={{
                        fontSize: 'inherit',
                        fontWeight: 700,
                        color: 'text.primary',
                        display: { xs: 'none', sm: 'inline' },
                      }}
                    >
                      {t('reportStoppedTime')}
                    </Typography>
                    {[
                      ['short', `< 15 ${t('sharedMinuteAbbreviation')}`],
                      ['medium', `15–60 ${t('sharedMinuteAbbreviation')}`],
                      ['long', `> 1 ${t('sharedHourAbbreviation')}`],
                    ].map(([tone, text]) => (
                      <Box key={tone} component="span" sx={{ whiteSpace: 'nowrap' }}>
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-block',
                            width: 9,
                            height: 9,
                            borderRadius: '50%',
                            mr: 0.5,
                            bgcolor: stopTones[tone],
                          }}
                        />
                        {text}
                      </Box>
                    ))}
                  </Box>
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
                  onSchedule={onSchedule}
                  deviceType="multiple"
                  loading={loading}
                >
                  <ColumnSelect
                    columns={columns}
                    setColumns={setColumns}
                    columnsArray={columnsArray}
                  />
                </ReportFilter>
              </div>
              <Table className={classes.compactTable}>
                <TableHead>
                  <TableRow>
                    <TableCell className={classes.columnAction} />
                    <TableCell>{t('sharedDevice')}</TableCell>
                    {columns.map((key) => (
                      <TableCell key={key}>{t(columnsMap.get(key))}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody ref={tableBodyRef}>
                  {!loading ? (
                    items.map((item, index) => (
                      <TableRow
                        key={item.positionId}
                        data-index={index}
                        selected={selectedItem === item}
                      >
                        <TableCell className={classes.columnAction} padding="none">
                          {selectedItem === item ? (
                            <IconButton size="small" onClick={() => setSelectedItem(null)}>
                              <GpsFixedIcon fontSize="small" />
                            </IconButton>
                          ) : (
                            <IconButton size="small" onClick={() => setSelectedItem(item)}>
                              <LocationSearchingIcon fontSize="small" />
                            </IconButton>
                          )}
                        </TableCell>
                        <TableCell>{devices[item.deviceId].name}</TableCell>
                        {columns.map((key) => (
                          <TableCell key={key}>
                            {key === 'duration' && <StopDot duration={item.duration} />}
                            {formatValue(item, key)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : (
                    <TableShimmer columns={columns.length + 2} startAction />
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

export default StopReportPage;

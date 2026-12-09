import { useCallback, useMemo, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useTheme } from '@mui/material/styles';
import { Chip, IconButton, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import GpsFixedIcon from '@mui/icons-material/GpsFixed';
import LocationSearchingIcon from '@mui/icons-material/LocationSearching';
import { formatDistance, formatNumericHours, formatTime } from '../common/util/formatter';
import ReportFilter, { updateReportParams } from './components/ReportFilter';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import ReportsMenu from './components/ReportsMenu';
import ColumnSelect from './components/ColumnSelect';
import usePersistedState from '../common/util/usePersistedState';
import { useAttributePreference } from '../common/util/preferences';
import { useCatch, useEffectAsync } from '../reactHelper';
import useReportStyles from './common/useReportStyles';
import useGeofenceNames from './common/useGeofenceNames';
import useReadableGeofences from './common/useReadableGeofences';
import GeofenceVisibilityPanel from './components/GeofenceVisibilityPanel';
import TableShimmer from '../common/components/TableShimmer';
import fetchOrThrow from '../common/util/fetchOrThrow';
import SelectField from '../common/components/SelectField';
import exportExcel from '../common/util/exportExcel';
import { deviceEquality } from '../common/util/deviceEquality';
import MapView, { map } from '../map/core/MapView';
import MapGeofenceControl from '../map/MapGeofenceControl';
import { geofenceToFeature } from '../map/core/mapUtil';
import MapGeofence from '../map/MapGeofence';
import MapRoutePath from '../map/MapRoutePath';
import MapCamera from '../map/MapCamera';
import MapScale from '../map/MapScale';
import ReportMapSplit from './components/ReportMapSplit';
import fallback from '../resources/l10n/en.json';

const columnsArray = [
  ['geofenceId', 'sharedGeofence'],
  ['startTime', 'reportGeofenceEnterTime'],
  ['endTime', 'reportGeofenceExitTime'],
  ['duration', 'reportDuration'],
  ['distance', 'reportGeofenceDistance'],
  ['state', 'reportGeofenceState'],
];
const columnsMap = new Map(columnsArray);

const itemKey = (item) => `${item.deviceId}_${item.geofenceId}_${item.startTime}`;
const itemDuration = (item) => Date.parse(item.endTime) - Date.parse(item.startTime);

const GeofenceReportPage = () => {
  const { classes } = useReportStyles();
  const translate = useTranslation();
  const t = (key) => translate(key) || fallback[key];
  const theme = useTheme();
  const distanceUnit = useAttributePreference('distanceUnit');

  const [searchParams, setSearchParams] = useSearchParams();
  const geofenceIds = useMemo(() => searchParams.getAll('geofenceId').map(Number), [searchParams]);

  const devices = useSelector((state) => state.devices.items, deviceEquality(['id', 'name']));
  const geofenceNames = useGeofenceNames();

  const [columns, setColumns] = usePersistedState('geofenceVisitColumns', [
    'geofenceId',
    'startTime',
    'endTime',
    'duration',
    'state',
  ]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [route, setRoute] = useState(null);
  // Geocercas del mapa: las del resultado, elegidas o ninguna.
  const [geofenceMode, setGeofenceMode] = usePersistedState('reportGeofencesGeofenceMode', 'route');
  const [chosenGeofences, setChosenGeofences] = usePersistedState('reportGeofencesGeofenceIds', []);
  const [geofenceLabels, setGeofenceLabels] = usePersistedState(
    'reportGeofencesGeofenceLabels',
    true,
  );
  const [geofenceAnchor, setGeofenceAnchor] = useState(null);
  const readableGeofences = useReadableGeofences();

  const resultGeofenceIds = useMemo(() => new Set(items.map((item) => item.geofenceId)), [items]);

  const visibleGeofenceIds = useMemo(() => {
    if (geofenceMode === 'route') return resultGeofenceIds;
    if (geofenceMode === 'custom') return new Set(chosenGeofences);
    return new Set();
  }, [geofenceMode, resultGeofenceIds, chosenGeofences]);

  const visibleGeofences = useMemo(
    () => readableGeofences.geofences.filter((geofence) => visibleGeofenceIds.has(geofence.id)),
    [readableGeofences.geofences, visibleGeofenceIds],
  );

  const onChosenGeofences = useCallback(
    (ids) => {
      setChosenGeofences(ids);
      setGeofenceMode('custom');
    },
    [setChosenGeofences, setGeofenceMode],
  );

  const onGeofenceMode = useCallback(
    (value) => {
      // Al pasar a "Elegidas" se parte de lo que ya se veía si no había nada elegido.
      if (value === 'custom' && !chosenGeofences.length) {
        setChosenGeofences([...visibleGeofenceIds]);
      }
      setGeofenceMode(value);
    },
    [chosenGeofences, visibleGeofenceIds, setChosenGeofences, setGeofenceMode],
  );

  const fitBounds = (coordinates) => {
    if (coordinates.length) {
      const bounds = coordinates.reduce(
        (result, item) => result.extend(item),
        new maplibregl.LngLatBounds(coordinates[0], coordinates[0]),
      );
      const canvas = map.getCanvas();
      map.fitBounds(bounds, {
        padding: Math.min(canvas.clientWidth, canvas.clientHeight) * 0.12,
        maxZoom: 17,
      });
    }
  };

  const geofenceCoordinates = (geofence) => {
    const { geometry } = geofenceToFeature(theme, geofence);
    const flatten = (value) => (typeof value[0] === 'number' ? [value] : value.flatMap(flatten));
    return flatten(geometry.coordinates);
  };

  const onGeofenceZoom = (geofence) => fitBounds(geofenceCoordinates(geofence));

  // Con un recorrido seleccionado se encuadra el recorrido; si no, las geocercas del resultado.
  const onFitRoute = () => {
    if (route?.length) {
      fitBounds(route.map((position) => [position.longitude, position.latitude]));
    } else {
      fitBounds(
        readableGeofences.geofences
          .filter((geofence) => resultGeofenceIds.has(geofence.id))
          .flatMap(geofenceCoordinates),
      );
    }
  };

  const geofenceName = (item) =>
    item.geofenceName || geofenceNames[item.geofenceId] || `#${item.geofenceId}`;

  useEffectAsync(async () => {
    setRoute(null);
    if (selectedItem) {
      const query = new URLSearchParams({
        deviceId: selectedItem.deviceId,
        from: selectedItem.startTime,
        to: selectedItem.endTime,
      });
      const response = await fetchOrThrow(`/api/reports/route?${query.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      setRoute(await response.json());
    }
  }, [selectedItem]);

  const onShow = useCatch(async ({ deviceIds, groupIds, from, to }) => {
    const query = new URLSearchParams({ from, to });
    deviceIds.forEach((deviceId) => query.append('deviceId', deviceId));
    groupIds.forEach((groupId) => query.append('groupId', groupId));
    geofenceIds.forEach((geofenceId) => query.append('geofenceId', geofenceId));
    setSelectedItem(null);
    setLoading(true);
    try {
      const response = await fetchOrThrow(`/api/reports/geofences?${query.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      setItems(await response.json());
    } finally {
      setLoading(false);
    }
  });

  const stateText = (item) => {
    if (item.openStart) {
      return t('reportGeofenceOpenStart');
    }
    return t(item.openEnd ? 'reportGeofenceOpenEnd' : 'reportGeofenceComplete');
  };

  const formatText = (item, key) => {
    switch (key) {
      case 'geofenceId':
        return geofenceName(item);
      case 'startTime':
        return item.openStart ? t('reportGeofenceBefore') : formatTime(item.startTime, 'seconds');
      case 'endTime':
        return item.openEnd ? t('reportGeofenceInside') : formatTime(item.endTime, 'seconds');
      case 'duration':
        return `${item.openStart || item.openEnd ? '≥ ' : ''}${formatNumericHours(itemDuration(item), t)}`;
      case 'distance':
        return formatDistance(item.distance, distanceUnit, t);
      case 'state':
        return stateText(item);
      default:
        return item[key];
    }
  };

  const formatValue = (item, key) => {
    if ((key === 'startTime' && item.openStart) || (key === 'endTime' && item.openEnd)) {
      return (
        <Chip
          size="small"
          color={key === 'startTime' ? 'info' : 'warning'}
          label={formatText(item, key)}
        />
      );
    }
    if (key === 'state') {
      let color = 'success';
      if (item.openStart) {
        color = 'info';
      } else if (item.openEnd) {
        color = 'warning';
      }
      return <Chip size="small" variant="outlined" color={color} label={stateText(item)} />;
    }
    return formatText(item, key);
  };

  const onExport = useCatch(async () => {
    const sheets = new Map();
    items.forEach((item) => {
      const deviceName = devices[item.deviceId]?.name || item.deviceName || String(item.deviceId);
      if (!sheets.has(deviceName)) {
        sheets.set(deviceName, []);
      }
      const row = {};
      columns.forEach((key) => {
        row[t(columnsMap.get(key))] = formatText(item, key);
      });
      sheets.get(deviceName).push(row);
    });
    await exportExcel(t('sharedGeofences'), 'geofences.xlsx', sheets, theme);
  });

  return (
    <PageLayout menu={<ReportsMenu />} breadcrumbs={['reportTitle', 'sharedGeofences']}>
      <div className={classes.container}>
        <ReportMapSplit
          storageKey="reportGeofencesSplitHeight"
          mapPanel={
            items.length ? (
              <div className={classes.containerMap}>
                <MapView>
                  <MapGeofence items={visibleGeofences} labels={geofenceLabels} />
                  <MapGeofenceControl
                    count={visibleGeofenceIds.size}
                    open={Boolean(geofenceAnchor)}
                    label={t('reportGeofencesPanel')}
                    onClick={(element) =>
                      setGeofenceAnchor((current) => (current ? null : element))
                    }
                  />
                  {route && route.length > 0 && (
                    <>
                      <MapRoutePath positions={route} />
                      <MapCamera positions={route} />
                    </>
                  )}
                </MapView>
                <MapScale />
                <GeofenceVisibilityPanel
                  open={Boolean(geofenceAnchor)}
                  anchorEl={geofenceAnchor}
                  onClose={() => setGeofenceAnchor(null)}
                  loaded={readableGeofences.loaded}
                  folders={readableGeofences.folders}
                  geofences={readableGeofences.geofences}
                  routeIds={resultGeofenceIds}
                  mode={geofenceMode}
                  onMode={onGeofenceMode}
                  visibleIds={visibleGeofenceIds}
                  onChosen={onChosenGeofences}
                  labels={geofenceLabels}
                  onLabels={setGeofenceLabels}
                  onZoom={onGeofenceZoom}
                  onFitRoute={onFitRoute}
                />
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
                >
                  <div className={classes.filterGeofence}>
                    <SelectField
                      label={t('sharedGeofences')}
                      value={geofenceIds}
                      onChange={(e) =>
                        updateReportParams(
                          searchParams,
                          setSearchParams,
                          'geofenceId',
                          e.target.value,
                        )
                      }
                      endpoint="/api/geofences"
                      multiple
                      singleLine
                      fullWidth
                    />
                  </div>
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
                <TableBody>
                  {!loading ? (
                    items.map((item) => (
                      <TableRow
                        key={itemKey(item)}
                        hover
                        selected={selectedItem === item}
                        onClick={() => setSelectedItem(selectedItem === item ? null : item)}
                        sx={{ cursor: 'pointer' }}
                      >
                        <TableCell className={classes.columnAction} padding="none">
                          <IconButton
                            size="small"
                            aria-label={t('reportGeofenceShowRoute')}
                            aria-pressed={selectedItem === item}
                          >
                            {selectedItem === item ? (
                              <GpsFixedIcon fontSize="small" />
                            ) : (
                              <LocationSearchingIcon fontSize="small" />
                            )}
                          </IconButton>
                        </TableCell>
                        <TableCell>
                          {devices[item.deviceId]?.name || item.deviceName || item.deviceId}
                        </TableCell>
                        {columns.map((key) => (
                          <TableCell key={key}>{formatValue(item, key)}</TableCell>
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

export default GeofenceReportPage;

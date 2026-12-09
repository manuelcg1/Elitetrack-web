import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Chip,
  Dialog,
  DialogActions,
  DialogTitle,
  Table,
  TableRow,
  TableCell,
  TableHead,
  TableBody,
  Button,
  TableFooter,
  FormControlLabel,
  Snackbar,
  Switch,
} from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import StorageIcon from '@mui/icons-material/Storage';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import { useTheme } from '@mui/material/styles';
import { useCatch, useEffectAsync, useScrollToLoad, pageSize } from '../reactHelper';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import CollectionFab from './components/CollectionFab';
import CollectionActions from './components/CollectionActions';
import TableShimmer from '../common/components/TableShimmer';
import SearchHeader from './components/SearchHeader';
import { formatAddress, formatStatus, formatTime } from '../common/util/formatter';
import { useDeviceReadonly, useManager } from '../common/util/permissions';
import { usePreference } from '../common/util/preferences';
import useSettingsStyles from './common/useSettingsStyles';
import DeviceUsersValue from './components/DeviceUsersValue';
import usePersistedState from '../common/util/usePersistedState';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { devicesActions } from '../store';
import AddressValue from '../common/components/AddressValue';
import exportExcel from '../common/util/exportExcel';

const DevicesPage = () => {
  const { classes } = useSettingsStyles();
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const t = useTranslation();
  const dispatch = useDispatch();

  const groups = useSelector((state) => state.groups.items);

  const manager = useManager();
  const deviceReadonly = useDeviceReadonly();
  const coordinateFormat = usePreference('coordinateFormat');

  const positions = useSelector((state) => state.session.positions);

  const [timestamp, setTimestamp] = useState(Date.now());
  const [items, setItems] = useState([]);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [showAll, setShowAll] = usePersistedState('showAllDevices', false);
  const [loading, setLoading] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState(location.state?.snackbarMessage || '');
  const [stateFilter, setStateFilter] = usePersistedState('devicesStateFilter', 'active');
  const [counts, setCounts] = useState({ active: 0, disabled: 0 });
  const [toggling, setToggling] = useState(null);

  const loadItems = async (offset) => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ all: showAll, limit: pageSize, offset });
      if (searchKeyword) {
        query.append('keyword', searchKeyword);
      }
      if (stateFilter !== 'all') {
        query.append('disabled', stateFilter === 'disabled');
      }
      const response = await fetchOrThrow(`/api/devices?${query.toString()}`);
      const data = await response.json();
      setItems((previous) => (offset ? [...previous, ...data] : data));
      setHasMore(data.length >= pageSize);
    } finally {
      setLoading(false);
    }
  };

  const { sentinelRef, hasMore, setHasMore } = useScrollToLoad(() => loadItems(items.length));

  useEffectAsync(async () => {
    setItems([]);
    await loadItems(0);
  }, [timestamp, showAll, searchKeyword, stateFilter]);

  useEffectAsync(async () => {
    const query = new URLSearchParams({ all: showAll, excludeAttributes: true });
    if (searchKeyword) {
      query.append('keyword', searchKeyword);
    }
    const response = await fetchOrThrow(`/api/devices?${query.toString()}`);
    const list = await response.json();
    const disabled = list.filter((item) => item.disabled).length;
    setCounts({ active: list.length - disabled, disabled });
  }, [timestamp, showAll, searchKeyword]);

  const handleToggle = useCatch(async () => {
    const item = toggling;
    setToggling(null);
    const response = await fetchOrThrow(`/api/devices/${item.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...item, disabled: !item.disabled }),
    });
    dispatch(devicesActions.update([await response.json()]));
    setSnackbarMessage(
      t(item.disabled ? 'deviceEnabledDone' : 'deviceDisabledDone').replace('{name}', item.name),
    );
    setTimestamp(Date.now());
  });

  const toggleAction = (item) => ({
    key: 'toggle',
    title: t(item.disabled ? 'deviceEnable' : 'deviceDisable'),
    icon: (
      <PowerSettingsNewIcon
        fontSize="small"
        sx={{ color: item.disabled ? 'success.main' : 'text.secondary' }}
      />
    ),
    handler: () => setToggling(item),
  });

  const handleExport = async () => {
    const data = items.map((item) => ({
      [t('sharedName')]: item.name,
      [t('deviceIdentifier')]: item.uniqueId,
      [t('groupParent')]: item.groupId ? groups[item.groupId]?.name : null,
      [t('sharedPhone')]: item.phone,
      [t('deviceModel')]: item.model,
      [t('deviceContact')]: item.contact,
      [t('userExpirationTime')]: formatTime(item.expirationTime, 'date'),
      [t('deviceStatus')]: formatStatus(item.status, t),
      [t('deviceLastUpdate')]: formatTime(item.lastUpdate, 'minutes'),
      [t('positionAddress')]: positions[item.id]
        ? formatAddress(positions[item.id], coordinateFormat)
        : '',
    }));
    const sheets = new Map();
    sheets.set(t('deviceTitle'), data);
    await exportExcel(t('deviceTitle'), 'devices.xlsx', sheets, theme);
  };

  const actionConnections = {
    key: 'connections',
    title: t('sharedConnections'),
    icon: <LinkIcon fontSize="small" />,
    handler: (deviceId) => navigate(`/settings/device/${deviceId}/connections`),
  };

  const actionForwardServers = {
    key: 'servers',
    title: 'Servidor',
    icon: <StorageIcon fontSize="small" />,
    handler: (deviceId) => navigate(`/settings/device/${deviceId}/servers`),
  };

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'deviceTitle']}>
      <SearchHeader keyword={searchKeyword} setKeyword={setSearchKeyword} />
      <Box sx={{ display: 'flex', gap: 1, px: 2, pb: 2, position: 'sticky', left: 0 }}>
        {[
          ['active', 'deviceFilterActive', counts.active],
          ['disabled', 'deviceFilterDisabled', counts.disabled],
          ['all', 'deviceFilterAll', counts.active + counts.disabled],
        ].map(([key, label, count]) => (
          <Chip
            key={key}
            label={`${t(label)} ${count}`}
            color={stateFilter === key ? 'primary' : 'default'}
            variant={stateFilter === key ? 'filled' : 'outlined'}
            onClick={() => setStateFilter(key)}
          />
        ))}
      </Box>
      <Table className={classes.table}>
        <TableHead>
          <TableRow>
            <TableCell>{t('sharedName')}</TableCell>
            <TableCell>{t('deviceStatus')}</TableCell>
            <TableCell>{t('deviceIdentifier')}</TableCell>
            <TableCell>{t('groupParent')}</TableCell>
            <TableCell>{t('sharedPhone')}</TableCell>
            <TableCell>{t('deviceModel')}</TableCell>
            <TableCell>{t('deviceContact')}</TableCell>
            <TableCell>{t('userExpirationTime')}</TableCell>
            <TableCell>{t('positionAddress')}</TableCell>
            {manager && <TableCell>{t('settingsUsers')}</TableCell>}
            <TableCell className={classes.columnAction} />
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => (
            <TableRow
              key={item.id}
              sx={item.disabled ? { '& td': { color: 'text.disabled' } } : null}
            >
              <TableCell>{item.name}</TableCell>
              <TableCell>
                <Chip
                  size="small"
                  label={t(item.disabled ? 'sharedDisabled' : 'deviceActive')}
                  color={item.disabled ? 'default' : 'success'}
                  variant="outlined"
                />
              </TableCell>
              <TableCell>{item.uniqueId}</TableCell>
              <TableCell>{item.groupId ? groups[item.groupId]?.name : null}</TableCell>
              <TableCell>{item.phone}</TableCell>
              <TableCell>{item.model}</TableCell>
              <TableCell>{item.contact}</TableCell>
              <TableCell>{formatTime(item.expirationTime, 'date')}</TableCell>
              <TableCell>
                {positions[item.id] && (
                  <AddressValue
                    latitude={positions[item.id].latitude}
                    longitude={positions[item.id].longitude}
                    originalAddress={positions[item.id]?.address}
                  />
                )}
              </TableCell>
              {manager && (
                <TableCell>
                  <DeviceUsersValue deviceId={item.id} />
                </TableCell>
              )}
              <TableCell className={classes.columnAction} padding="none">
                <CollectionActions
                  itemId={item.id}
                  editPath="/settings/device"
                  endpoint="devices"
                  setTimestamp={setTimestamp}
                  customActions={
                    manager && !deviceReadonly
                      ? [actionConnections, actionForwardServers, toggleAction(item)]
                      : [actionConnections, actionForwardServers]
                  }
                  readonly={deviceReadonly}
                />
              </TableCell>
            </TableRow>
          ))}
          {loading && <TableShimmer columns={manager ? 10 : 9} endAction />}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>
              <Button onClick={handleExport} variant="text">
                {t('reportExport')}
              </Button>
            </TableCell>
            <TableCell colSpan={manager ? 10 : 9} align="right">
              <FormControlLabel
                control={
                  <Switch
                    checked={showAll}
                    onChange={(e) => setShowAll(e.target.checked)}
                    size="small"
                  />
                }
                label={t('notificationAlways')}
                labelPlacement="start"
                disabled={!manager}
              />
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
      {hasMore && !loading && <div ref={sentinelRef} />}
      <CollectionFab editPath="/settings/device" />
      <Dialog open={Boolean(toggling)} onClose={() => setToggling(null)}>
        <DialogTitle>
          {toggling &&
            t(toggling.disabled ? 'deviceEnableConfirm' : 'deviceDisableConfirm').replace(
              '{name}',
              toggling.name,
            )}
        </DialogTitle>
        <DialogActions>
          <Button onClick={() => setToggling(null)}>{t('sharedCancel')}</Button>
          <Button
            variant="contained"
            disableElevation
            color={toggling?.disabled ? 'primary' : 'error'}
            onClick={handleToggle}
          >
            {toggling && t(toggling.disabled ? 'deviceEnable' : 'deviceDisable')}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={Boolean(snackbarMessage)}
        autoHideDuration={4000}
        onClose={() => setSnackbarMessage('')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity="success" variant="filled" onClose={() => setSnackbarMessage('')}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </PageLayout>
  );
};

export default DevicesPage;

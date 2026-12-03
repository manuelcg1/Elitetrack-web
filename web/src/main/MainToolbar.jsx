import { useState, useRef } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  IconButton,
  OutlinedInput,
  InputAdornment,
  Popover,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormGroup,
  FormControlLabel,
  Checkbox,
  Badge,
  ListItemButton,
  ListItemText,
  Tooltip,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import { alpha, useTheme } from '@mui/material/styles';
import AddIcon from '@mui/icons-material/Add';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import SearchIcon from '@mui/icons-material/Search';
import TuneIcon from '@mui/icons-material/Tune';
import { useTranslation } from '../common/components/LocalizationProvider';
import { useDeviceEdit, useDeviceReadonly } from '../common/util/permissions';
import DeviceRow from './DeviceRow';
import { PanelHeader } from './components/PanelHeader';

const useStyles = makeStyles()((theme) => ({
  toolbar: {
    position: 'relative',
    backgroundColor: theme.palette.background.paper,
  },
  searchRow: {
    padding: theme.spacing(0, 2, 0.5),
  },
  addButton: {
    color: theme.palette.common.white,
    backgroundColor: theme.palette.success.main,
    boxShadow: `0 4px 12px ${alpha(theme.palette.success.main, 0.35)}`,
    '&:hover': { backgroundColor: theme.palette.success.dark },
    '&.Mui-disabled': { backgroundColor: theme.palette.action.disabledBackground },
  },
  filterPanel: {
    display: 'flex',
    flexDirection: 'column',
    padding: theme.spacing(2),
    gap: theme.spacing(2),
    width: theme.dimensions.drawerWidthTablet,
    maxWidth: 'calc(100vw - 32px)',
  },
}));

const MainToolbar = ({
  filteredDevices,
  devicesOpen,
  setDevicesOpen,
  keyword,
  setKeyword,
  filter,
  setFilter,
  filterSort,
  setFilterSort,
  filterMap,
  setFilterMap,
}) => {
  const { classes } = useStyles();
  const theme = useTheme();
  const navigate = useNavigate();
  const t = useTranslation();

  const deviceEdit = useDeviceEdit();
  const deviceReadonly = useDeviceReadonly() || !deviceEdit;
  const groups = useSelector((state) => state.groups.items);
  const devices = useSelector((state) => state.devices.items);

  const toolbarRef = useRef();
  const inputRef = useRef();
  const [filterAnchorEl, setFilterAnchorEl] = useState(null);
  const [devicesAnchorEl, setDevicesAnchorEl] = useState(null);

  const deviceStatusCount = (status) =>
    Object.values(devices).filter((device) => device.status === status).length;

  const hasActiveFilter =
    filter.statuses.length > 0 || filter.groups.length > 0 || filterMap || !!filterSort;
  const visibleById = useSelector((state) => state.deviceVisibility.byId);
  const deviceIds = Object.keys(devices);
  const visibleCount = deviceIds.filter((id) => visibleById[id] === true).length;

  return (
    <Box ref={toolbarRef} className={classes.toolbar}>
      <PanelHeader
        icon={<DirectionsCarIcon sx={{ fontSize: 20 }} />}
        title="Vehículos"
        subtitle={`${visibleCount} de ${deviceIds.length} visibles en el mapa`}
      >
        <Tooltip title="Filtros">
          <IconButton
            size="small"
            aria-label="Filtros"
            onClick={() => setFilterAnchorEl(inputRef.current)}
          >
            <Badge color="info" variant="dot" invisible={!hasActiveFilter}>
              <TuneIcon fontSize="small" />
            </Badge>
          </IconButton>
        </Tooltip>
        <Tooltip
          open={!deviceReadonly && deviceIds.length === 0}
          title={t('deviceRegisterFirst')}
          arrow
        >
          <span>
            <IconButton
              size="small"
              aria-label={t('sharedAdd')}
              onClick={() => navigate('/settings/device')}
              disabled={deviceReadonly}
              className={classes.addButton}
            >
              <AddIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </PanelHeader>
      <div className={classes.searchRow}>
        <OutlinedInput
          ref={inputRef}
          placeholder={t('sharedSearchDevices')}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onFocus={() => setDevicesAnchorEl(toolbarRef.current)}
          onBlur={() => setDevicesAnchorEl(null)}
          startAdornment={
            <InputAdornment position="start">
              <SearchIcon fontSize="small" color="disabled" />
            </InputAdornment>
          }
          size="small"
          fullWidth
          sx={(th) => ({
            borderRadius: '12px',
            height: 34,
            minHeight: 34,
            '& .MuiInputBase-input': { py: 0.75 },
            fontSize: '0.9rem',
            '&.Mui-focused': { boxShadow: `0 0 0 4px ${alpha(th.palette.success.main, 0.12)}` },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: 'success.main' },
          })}
        />
      </div>

      <Popover
        open={!!devicesAnchorEl && !devicesOpen}
        anchorEl={devicesAnchorEl}
        onClose={() => setDevicesAnchorEl(null)}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: Number(theme.spacing(2).slice(0, -2)),
        }}
        marginThreshold={0}
        slotProps={{
          paper: {
            style: {
              width: `calc(${toolbarRef.current?.clientWidth}px - ${theme.spacing(4)})`,
            },
          },
        }}
        elevation={1}
        disableAutoFocus
        disableEnforceFocus
      >
        {filteredDevices.slice(0, 3).map((_, index) => (
          <DeviceRow key={filteredDevices[index].id} devices={filteredDevices} index={index} />
        ))}
        {filteredDevices.length > 3 && (
          <ListItemButton alignItems="center" onClick={() => setDevicesOpen(true)}>
            <ListItemText primary={t('notificationAlways')} style={{ textAlign: 'center' }} />
          </ListItemButton>
        )}
      </Popover>

      <Popover
        open={!!filterAnchorEl}
        anchorEl={filterAnchorEl}
        onClose={() => setFilterAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <div className={classes.filterPanel}>
          <FormControl>
            <InputLabel>{t('deviceStatus')}</InputLabel>
            <Select
              label={t('deviceStatus')}
              value={filter.statuses}
              onChange={(event) => setFilter({ ...filter, statuses: event.target.value })}
              multiple
            >
              <MenuItem value="online">
                {`${t('deviceStatusOnline')} (${deviceStatusCount('online')})`}
              </MenuItem>
              <MenuItem value="offline">
                {`${t('deviceStatusOffline')} (${deviceStatusCount('offline')})`}
              </MenuItem>
              <MenuItem value="unknown">
                {`${t('deviceStatusUnknown')} (${deviceStatusCount('unknown')})`}
              </MenuItem>
            </Select>
          </FormControl>
          <FormControl>
            <InputLabel>{t('settingsGroups')}</InputLabel>
            <Select
              label={t('settingsGroups')}
              value={filter.groups}
              onChange={(event) => setFilter({ ...filter, groups: event.target.value })}
              multiple
            >
              {Object.values(groups)
                .sort((first, second) => first.name.localeCompare(second.name))
                .map((group) => (
                  <MenuItem key={group.id} value={group.id}>
                    {group.name}
                  </MenuItem>
                ))}
            </Select>
          </FormControl>
          <FormControl>
            <InputLabel>{t('sharedSortBy')}</InputLabel>
            <Select
              label={t('sharedSortBy')}
              value={filterSort}
              onChange={(event) => setFilterSort(event.target.value)}
              displayEmpty
            >
              <MenuItem value="">{'\u00a0'}</MenuItem>
              <MenuItem value="name">{t('sharedName')}</MenuItem>
              <MenuItem value="lastUpdate">{t('deviceLastUpdate')}</MenuItem>
            </Select>
          </FormControl>
          <FormGroup>
            <FormControlLabel
              control={
                <Checkbox
                  checked={filterMap}
                  onChange={(event) => setFilterMap(event.target.checked)}
                />
              }
              label={t('sharedFilterMap')}
            />
          </FormGroup>
        </div>
      </Popover>
    </Box>
  );
};

export default MainToolbar;

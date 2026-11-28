import { useDispatch, useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';
import { alpha, useTheme } from '@mui/material/styles';
import {
  IconButton,
  Tooltip,
  Avatar,
  ListItemAvatar,
  ListItemText,
  ListItemButton,
  Typography,
  Switch,
} from '@mui/material';
import BatteryFullIcon from '@mui/icons-material/BatteryFull';
import BatteryChargingFullIcon from '@mui/icons-material/BatteryChargingFull';
import Battery60Icon from '@mui/icons-material/Battery60';
import BatteryCharging60Icon from '@mui/icons-material/BatteryCharging60';
import Battery20Icon from '@mui/icons-material/Battery20';
import BatteryCharging20Icon from '@mui/icons-material/BatteryCharging20';
import ErrorIcon from '@mui/icons-material/Error';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { devicesActions, deviceVisibilityActions } from '../store';
import {
  formatAlarm,
  formatBoolean,
  formatPercentage,
  formatStatus,
  getStatusColor,
} from '../common/util/formatter';
import { useTranslation } from '../common/components/LocalizationProvider';
import { mapIconKey, mapIcons } from '../map/core/preloadImages';
import { useAdministrator } from '../common/util/permissions';
import EngineIcon from '../resources/images/data/engine.svg?react';
import { useAttributePreference } from '../common/util/preferences';
import GeofencesValue from '../common/components/GeofencesValue';
import DriverValue from '../common/components/DriverValue';
import MotionBar from './components/MotionBar';

dayjs.extend(relativeTime);

const useStyles = makeStyles()((theme) => ({
  icon: {
    width: '24px',
    height: '24px',
    filter:
      theme.palette.mode === 'dark'
        ? 'brightness(0) invert(1) opacity(0.75)'
        : 'brightness(0) opacity(0.55)',
  },
  iconSelected: {
    filter: 'brightness(0) invert(1)',
  },
  batteryText: {
    fontSize: '0.75rem',
    fontWeight: 'normal',
    lineHeight: '0.875rem',
  },
  success: {
    color: theme.palette.success.main,
  },
  warning: {
    color: theme.palette.warning.main,
  },
  error: {
    color: theme.palette.error.main,
  },
  neutral: {
    color: theme.palette.neutral.main,
  },
  selected: {
    backgroundColor: `${alpha(theme.palette.success.main, 0.1)} !important`,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    height: 'calc(100% - 4px)',
    margin: theme.spacing(0.25, 1),
    padding: theme.spacing(0.5, 0.75),
    gap: theme.spacing(0.75),
    borderRadius: 12,
    transition: theme.transitions.create('background-color', { duration: 120 }),
    '&:hover': {
      backgroundColor: theme.palette.action.hover,
    },
  },
  rowButton: {
    alignSelf: 'stretch',
    flex: 1,
    minWidth: 0,
    padding: 0,
    gap: theme.spacing(0.75),
    borderRadius: 'inherit',
    '&:hover': { backgroundColor: 'transparent' },
  },
  avatarWrap: {
    position: 'relative',
    display: 'inline-flex',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.palette.action.hover,
    border: `1px solid ${theme.palette.divider}`,
  },
  selectedAvatar: {
    backgroundColor: theme.palette.success.main,
    borderColor: theme.palette.success.main,
  },
  statusDot: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 12,
    height: 12,
    borderRadius: '50%',
    border: `2.5px solid ${theme.palette.background.paper}`,
  },
  statusLabel: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
    fontSize: '0.72rem',
    fontWeight: 600,
    whiteSpace: 'nowrap',
  },
  statusDotInline: {
    width: 6,
    height: 6,
    borderRadius: '50%',
    backgroundColor: 'currentColor',
  },
  dotSeparator: {
    width: 3,
    height: 3,
    borderRadius: '50%',
    flexShrink: 0,
    backgroundColor: theme.palette.text.disabled,
  },
  primaryLine: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    minWidth: 0,
  },
  primaryValue: {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  secondaryLine: {
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.75),
    width: '100%',
    minWidth: 0,
  },
  secondaryValue: {
    flex: '0 0 auto',
    maxWidth: '100%',
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  ignitionIndicator: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: 20,
    height: 20,
  },
  visibilitySwitch: {
    flexShrink: 0,
    marginLeft: theme.spacing(0.25),
  },
}));

const DeviceRow = ({ devices, index, style }) => {
  const { classes } = useStyles();
  const theme = useTheme();
  const dispatch = useDispatch();
  const t = useTranslation();

  const admin = useAdministrator();
  const selectedDeviceId = useSelector((state) => state.devices.selectedId);

  const item = devices[index];
  const visible = useSelector((state) => state.deviceVisibility.byId[item.id] === true);
  const position = useSelector((state) => state.session.positions[item.id]);

  const devicePrimary = useAttributePreference('devicePrimary', 'name');
  const deviceSecondary = useAttributePreference('deviceSecondary', '');

  const resolveFieldValue = (field) => {
    if (field === 'geofenceIds') {
      const geofenceIds = position?.geofenceIds;
      return geofenceIds?.length ? <GeofencesValue geofenceIds={geofenceIds} /> : null;
    }
    if (field === 'driverUniqueId') {
      const driverUniqueId = position?.attributes?.driverUniqueId;
      return driverUniqueId ? <DriverValue driverUniqueId={driverUniqueId} /> : null;
    }
    if (field === 'motion') {
      return <MotionBar deviceId={item.id} />;
    }
    return item[field];
  };

  const primaryValue = resolveFieldValue(devicePrimary);
  const secondaryValue = resolveFieldValue(deviceSecondary);

  const statusColor = getStatusColor(item.status);
  const statusLabel = formatStatus(item.status, t);
  const lastUpdate = item.lastUpdate ? dayjs(item.lastUpdate).fromNow() : null;
  const selected = selectedDeviceId === item.id;

  const primaryText = () => (
    <span className={classes.primaryLine}>
      <span className={classes.primaryValue}>{primaryValue}</span>
      <span
        className={`${classes.statusLabel} ${classes[statusColor]}`}
        title={lastUpdate || statusLabel}
      >
        <span className={classes.statusDotInline} />
        {statusLabel}
      </span>
    </span>
  );

  const secondaryText = () => (
    <span className={classes.secondaryLine}>
      {secondaryValue && <span className={classes.secondaryValue}>{secondaryValue}</span>}
      {position?.attributes?.hasOwnProperty('ignition') && (
        <Tooltip
          title={`${t('positionIgnition')}: ${formatBoolean(position.attributes.ignition, t)}`}
        >
          <span className={classes.ignitionIndicator}>
            <EngineIcon
              width={17}
              height={17}
              className={position.attributes.ignition ? classes.success : classes.neutral}
            />
          </span>
        </Tooltip>
      )}
    </span>
  );

  return (
    <div style={style}>
      <div className={`${classes.row} ${selected ? classes.selected : ''}`}>
        <ListItemButton
          key={item.id}
          onClick={() => dispatch(devicesActions.selectId(item.id))}
          disabled={!admin && item.disabled}
          selected={selected}
          className={classes.rowButton}
        >
          <ListItemAvatar sx={{ minWidth: 52 }}>
            <span className={classes.avatarWrap}>
              <Avatar
                variant="rounded"
                className={`${classes.avatar} ${selected ? classes.selectedAvatar : ''}`}
              >
                <img
                  className={`${classes.icon} ${selected ? classes.iconSelected : ''}`}
                  src={mapIcons[mapIconKey(item.category)]}
                  alt=""
                />
              </Avatar>
              <span
                className={classes.statusDot}
                style={{ backgroundColor: theme.palette[statusColor]?.main }}
              />
            </span>
          </ListItemAvatar>
          <ListItemText
            primary={primaryText()}
            secondary={
              secondaryValue || position?.attributes?.hasOwnProperty('ignition')
                ? secondaryText()
                : null
            }
            slots={{
              primary: Typography,
              secondary: Typography,
            }}
            slotProps={{
              primary: {
                noWrap: true,
                fontWeight: 700,
                fontSize: '0.92rem',
                lineHeight: 1.2,
              },
              secondary: {
                component: 'div',
                fontSize: '0.78rem',
                lineHeight: 1.4,
                overflow: 'visible',
              },
            }}
            sx={{ minWidth: 0, mr: 0.5 }}
          />
          {position && (
            <>
              {position.attributes.hasOwnProperty('alarm') && (
                <Tooltip title={`${t('eventAlarm')}: ${formatAlarm(position.attributes.alarm, t)}`}>
                  <IconButton size="small">
                    <ErrorIcon fontSize="small" className={classes.error} />
                  </IconButton>
                </Tooltip>
              )}
              {position.attributes.hasOwnProperty('batteryLevel') && (
                <Tooltip
                  title={`${t('positionBatteryLevel')}: ${formatPercentage(position.attributes.batteryLevel)}`}
                >
                  <IconButton size="small">
                    {(position.attributes.batteryLevel > 70 &&
                      (position.attributes.charge ? (
                        <BatteryChargingFullIcon fontSize="small" className={classes.success} />
                      ) : (
                        <BatteryFullIcon fontSize="small" className={classes.success} />
                      ))) ||
                      (position.attributes.batteryLevel > 30 &&
                        (position.attributes.charge ? (
                          <BatteryCharging60Icon fontSize="small" className={classes.warning} />
                        ) : (
                          <Battery60Icon fontSize="small" className={classes.warning} />
                        ))) ||
                      (position.attributes.charge ? (
                        <BatteryCharging20Icon fontSize="small" className={classes.error} />
                      ) : (
                        <Battery20Icon fontSize="small" className={classes.error} />
                      ))}
                  </IconButton>
                </Tooltip>
              )}
            </>
          )}
        </ListItemButton>
        <Switch
          className={classes.visibilitySwitch}
          size="small"
          color="success"
          checked={visible}
          slotProps={{ input: { 'aria-label': `Mostrar ${item.name} en el mapa` } }}
          onClick={(event) => event.stopPropagation()}
          onChange={() => dispatch(deviceVisibilityActions.toggle(item.id))}
        />
      </div>
    </div>
  );
};

export default DeviceRow;

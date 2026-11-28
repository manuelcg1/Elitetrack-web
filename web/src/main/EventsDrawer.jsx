import { memo, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Box,
  Button,
  Chip,
  Drawer,
  IconButton,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { makeStyles } from 'tss-react/mui';
import CloseIcon from '@mui/icons-material/Close';
import DeleteSweepOutlinedIcon from '@mui/icons-material/DeleteSweepOutlined';
import NotificationsIcon from '@mui/icons-material/Notifications';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import { formatNotificationTitle, formatTime } from '../common/util/formatter';
import { useTranslation } from '../common/components/LocalizationProvider';
import { bellActions, devicesActions, errorsActions, eventsActions } from '../store';
import {
  dismissAllRecentEvents,
  dismissRecentAlert,
  dismissRecentEvent,
  writeBellSeen,
} from '../common/util/recentEvents';
import { iconByType, severityColors } from '../common/components/AlertPopupStack';
import { useMenuAccess, useRestriction } from '../common/util/permissions';
import fetchOrThrow from '../common/util/fetchOrThrow';
import fallback from '../resources/l10n/en.json';

const time = (value) => Date.parse(value) || 0;

const severityKeys = {
  critical: 'bellSeverityCritical',
  high: 'bellSeverityHigh',
  medium: 'bellSeverityMedium',
  low: 'bellSeverityLow',
};

const useStyles = makeStyles()((theme) => ({
  paper: {
    width: 400,
    maxWidth: '100%',
    display: 'flex',
    flexDirection: 'column',
    [theme.breakpoints.down('sm')]: {
      width: '100%',
    },
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    padding: theme.spacing(1.5, 1, 1, 2),
  },
  title: {
    flexGrow: 1,
    minWidth: 0,
  },
  filters: {
    padding: theme.spacing(0, 2, 1.25),
    borderBottom: `1px solid ${theme.palette.divider}`,
  },
  list: {
    flex: 1,
    overflowY: 'auto',
    borderTop: `1px solid ${theme.palette.divider}`,
  },
  section: {
    padding: theme.spacing(1.25, 2, 0.5),
    fontSize: '0.6875rem',
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: theme.palette.text.secondary,
  },
  row: {
    position: 'relative',
    display: 'flex',
    gap: theme.spacing(1.25),
    padding: theme.spacing(1.25, 0.5, 1.25, 2),
    borderBottom: `1px solid ${theme.palette.divider}`,
    cursor: 'pointer',
    '&:hover': {
      backgroundColor: theme.palette.action.hover,
    },
    '&:hover .bell-hide': {
      opacity: 1,
    },
  },
  unseen: {
    '&::before': {
      content: '""',
      position: 'absolute',
      left: 6,
      top: 22,
      width: 6,
      height: 6,
      borderRadius: '50%',
      backgroundColor: theme.palette.primary.main,
    },
  },
  avatar: {
    flex: 'none',
    width: 34,
    height: 34,
    borderRadius: '50%',
    display: 'grid',
    placeItems: 'center',
    color: '#fff',
    '& svg': {
      fontSize: 18,
    },
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontWeight: 600,
    fontSize: '0.875rem',
    lineHeight: 1.3,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  meta: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing(0.5, 0.75),
    marginTop: 2,
    fontSize: '0.75rem',
    color: theme.palette.text.secondary,
  },
  chip: {
    height: 18,
    fontSize: '0.65625rem',
    fontWeight: 700,
    '& .MuiChip-label': {
      paddingLeft: 7,
      paddingRight: 7,
    },
  },
  actions: {
    display: 'flex',
    gap: theme.spacing(0.75),
    marginTop: theme.spacing(0.75),
  },
  action: {
    minWidth: 0,
    padding: theme.spacing(0.125, 1.125),
    fontSize: '0.75rem',
    textTransform: 'none',
    fontWeight: 600,
  },
  hide: {
    alignSelf: 'flex-start',
    opacity: 0.55,
    '@media (hover: none)': {
      opacity: 1,
    },
  },
  empty: {
    padding: theme.spacing(5, 3),
    textAlign: 'center',
    color: theme.palette.text.secondary,
  },
  footer: {
    borderTop: `1px solid ${theme.palette.divider}`,
    padding: theme.spacing(0.75, 1),
  },
}));

const EventsDrawer = ({ open, onClose }) => {
  const { classes, cx } = useStyles();
  const theme = useTheme();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const translate = useTranslation();
  const t = (key) => translate(key) || fallback[key] || key;

  const devices = useSelector((state) => state.devices.items);
  const userId = useSelector((state) => state.session.user?.id);
  const events = useSelector((state) => state.events.items);
  const alerts = useSelector((state) => state.bell.alerts);
  const seenAt = useSelector((state) => state.bell.seenAt);
  const alertsAccess = useMenuAccess('alerts');
  const readonly = useRestriction('readonly');

  const [filter, setFilter] = useState('all');
  // Lo que era nuevo al abrir se sigue marcando mientras la campana está abierta.
  const [highlightAfter, setHighlightAfter] = useState(0);

  useEffect(() => {
    if (open) {
      setHighlightAfter(seenAt);
      const now = Date.now();
      dispatch(bellActions.setSeen(now));
      writeBellSeen(userId, now);
    }
  }, [open]);

  const items = useMemo(
    () =>
      [
        ...alerts.map((alert) => ({ kind: 'alert', key: `alert-${alert.key}`, data: alert })),
        ...events.map((event) => ({
          kind: 'event',
          key: `event-${event.id || `${event.deviceId}-${event.type}-${event.eventTime}`}`,
          data: event,
        })),
      ].sort((a, b) => time(b.data.eventTime) - time(a.data.eventTime)),
    [alerts, events],
  );

  const alertCount = items.filter((item) => item.kind === 'alert').length;
  const eventCount = items.length - alertCount;
  const activeFilter = alertCount ? filter : 'all';
  const shown = items.filter((item) => activeFilter === 'all' || item.kind === activeFilter);
  const isOpenAlert = (item) => item.kind === 'alert' && item.data.status === 'open';
  const openAlerts = shown.filter(isOpenAlert);
  const rest = shown.filter((item) => !isOpenAlert(item));
  // Nuevos: lo que llegó desde la vez anterior que se abrió la campana.
  const unseen = items.filter((item) => time(item.data.eventTime) > highlightAfter).length;

  const formatEventType = (event) =>
    formatNotificationTitle(t, {
      type: event.type,
      attributes: {
        alarms: event.attributes.alarm,
      },
    });

  const showOnMap = (alert) => {
    const hasLocation = Number.isFinite(alert.latitude) && Number.isFinite(alert.longitude);
    dispatch(devicesActions.selectId(alert.deviceId));
    navigate('/', {
      state: {
        notificationDeviceId: alert.deviceId,
        notificationLocation: hasLocation ? [alert.longitude, alert.latitude] : null,
      },
    });
    onClose();
  };

  const acknowledge = async (alert) => {
    try {
      await Promise.all(
        alert.ids.map((id) =>
          fetchOrThrow(`/api/alert-events/${id}/acknowledge`, { method: 'PUT' }),
        ),
      );
      dispatch(bellActions.setAlertStatus({ key: alert.key, status: 'acknowledged' }));
    } catch (error) {
      dispatch(errorsActions.push(error.message));
    }
  };

  const hide = (item) => {
    if (item.kind === 'alert') {
      dismissRecentAlert(userId, item.data);
      dispatch(bellActions.removeAlert(item.data.key));
    } else {
      dismissRecentEvent(userId, item.data);
      dispatch(eventsActions.delete(item.data));
    }
  };

  const hideAll = () => {
    dismissAllRecentEvents(userId);
    dispatch(eventsActions.deleteAll());
    dispatch(bellActions.removeAllAlerts());
  };

  const hideButton = (item) => (
    <Tooltip title={t('bellHide')}>
      <IconButton
        size="small"
        className={cx(classes.hide, 'bell-hide')}
        aria-label={t('bellHide')}
        onClick={(click) => {
          click.stopPropagation();
          hide(item);
        }}
      >
        <CloseIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  );

  const timeLabel = (value) => (
    <Tooltip title={formatTime(value, 'seconds')}>
      <span>{dayjs(value).fromNow()}</span>
    </Tooltip>
  );

  const renderAlert = (item) => {
    const alert = item.data;
    const color = severityColors[alert.severity] || severityColors.medium;
    const Icon = iconByType[alert.type] || NotificationsActiveIcon;
    const deviceName = devices[alert.deviceId]?.name || alert.deviceName;
    const unit = alert.unit || 'km/h';
    const value = alert.count > 1 ? alert.maxValue : alert.value;
    let detail = alert.message !== alert.alertName ? alert.message : null;
    if (alert.type === 'speed' && value) {
      detail = `${t(alert.count > 1 ? 'bellMaximum' : 'bellSpeed')}: ${value.toFixed(1)} ${unit}`;
      if (alert.threshold) {
        detail += ` · ${t('bellLimit')} ${alert.threshold} ${unit}`;
      }
    }
    const spanMinutes = Math.max(
      1,
      Math.round((time(alert.eventTime) - time(alert.firstTime)) / 60000),
    );
    const statusColor =
      alert.status === 'open' ? theme.palette.error.main : theme.palette.info.main;
    return (
      <div
        key={item.key}
        className={cx(classes.row, time(alert.eventTime) > highlightAfter && classes.unseen)}
        onClick={() => showOnMap(alert)}
        role="button"
        tabIndex={0}
        onKeyDown={(key) => key.key === 'Enter' && showOnMap(alert)}
      >
        <div className={classes.avatar} style={{ backgroundColor: color }}>
          <Icon />
        </div>
        <div className={classes.body}>
          <div
            className={classes.name}
          >{`${deviceName} · ${alert.alertName || alert.message}`}</div>
          {detail && <Typography variant="body2">{detail}</Typography>}
          <div className={classes.meta}>
            <Chip
              size="small"
              className={classes.chip}
              label={t(alert.status === 'open' ? 'bellStatusOpen' : 'bellStatusAcknowledged')}
              sx={{ color: statusColor, bgcolor: alpha(statusColor, 0.12) }}
            />
            <Chip
              size="small"
              className={classes.chip}
              label={t(severityKeys[alert.severity] || 'bellSeverityMedium')}
              sx={{ color, bgcolor: alpha(color, 0.14) }}
            />
            {alert.count > 1 && (
              <Tooltip title={t('bellRepeatedHint')}>
                <Chip
                  size="small"
                  className={classes.chip}
                  label={t('bellRepeated').replace('{0}', alert.count).replace('{1}', spanMinutes)}
                  sx={{
                    color: 'primary.dark',
                    bgcolor: alpha(theme.palette.primary.main, 0.14),
                  }}
                />
              </Tooltip>
            )}
            {timeLabel(alert.eventTime)}
            {alert.address && <span>{`· ${alert.address}`}</span>}
          </div>
          <div className={classes.actions}>
            <Button
              size="small"
              variant="outlined"
              className={classes.action}
              onClick={(click) => {
                click.stopPropagation();
                showOnMap(alert);
              }}
            >
              {t('bellShowOnMap')}
            </Button>
            {alertsAccess && !readonly && alert.status === 'open' && (
              <Button
                size="small"
                variant="outlined"
                className={classes.action}
                onClick={(click) => {
                  click.stopPropagation();
                  acknowledge(alert);
                }}
              >
                {t('bellAcknowledge')}
              </Button>
            )}
          </div>
        </div>
        {hideButton(item)}
      </div>
    );
  };

  const renderEvent = (item) => {
    const event = item.data;
    const openEvent = () => event.id && navigate(`/event/${event.id}`);
    return (
      <div
        key={item.key}
        className={cx(classes.row, time(event.eventTime) > highlightAfter && classes.unseen)}
        onClick={openEvent}
        role="button"
        tabIndex={0}
        onKeyDown={(key) => key.key === 'Enter' && openEvent()}
      >
        <div className={classes.avatar} style={{ backgroundColor: theme.palette.grey[500] }}>
          <NotificationsIcon />
        </div>
        <div className={classes.body}>
          <div className={classes.name}>
            {`${devices[event.deviceId]?.name} · ${formatEventType(event)}`}
          </div>
          <div className={classes.meta}>
            <Chip
              size="small"
              className={classes.chip}
              label={t('bellEvent')}
              sx={{
                color: 'text.secondary',
                bgcolor: alpha(theme.palette.text.secondary, 0.12),
              }}
            />
            {timeLabel(event.eventTime)}
          </div>
        </div>
        {hideButton(item)}
      </div>
    );
  };

  const renderItem = (item) => (item.kind === 'alert' ? renderAlert(item) : renderEvent(item));
  const filterSx = { px: 1.5, py: 0.25, textTransform: 'none' };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { className: classes.paper } }}
    >
      <div className={classes.header}>
        <div className={classes.title}>
          <Typography variant="h6" sx={{ lineHeight: 1.3 }}>
            {t('bellTitle')}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {`${t('bellUnseen').replace('{0}', unseen)} · ${t('bellLastHours')}`}
          </Typography>
        </div>
        <Tooltip title={t('bellHideAll')}>
          <span>
            <IconButton size="small" onClick={hideAll} disabled={!items.length}>
              <DeleteSweepOutlinedIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <IconButton size="small" onClick={onClose} aria-label={t('sharedHide')}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </div>
      {alertCount > 0 && (
        <div className={classes.filters}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={activeFilter}
            onChange={(_, value) => value && setFilter(value)}
          >
            <ToggleButton value="all" sx={filterSx}>
              {`${t('bellAll')} ${items.length}`}
            </ToggleButton>
            <ToggleButton value="alert" sx={filterSx}>
              {`${t('bellAlerts')} ${alertCount}`}
            </ToggleButton>
            <ToggleButton value="event" sx={filterSx}>
              {`${t('bellEvents')} ${eventCount}`}
            </ToggleButton>
          </ToggleButtonGroup>
        </div>
      )}
      <Box className={classes.list}>
        {!shown.length && <Typography className={classes.empty}>{t('bellEmpty')}</Typography>}
        {openAlerts.length > 0 && (
          <>
            <div className={classes.section}>{`${t('bellOpenAlerts')} · ${openAlerts.length}`}</div>
            {openAlerts.map(renderItem)}
          </>
        )}
        {rest.length > 0 && (
          <>
            {openAlerts.length > 0 && <div className={classes.section}>{t('bellEarlier')}</div>}
            {rest.map(renderItem)}
          </>
        )}
      </Box>
      {alertsAccess && (
        <div className={classes.footer}>
          <Button
            size="small"
            sx={{ textTransform: 'none', fontWeight: 600 }}
            onClick={() => {
              onClose();
              navigate('/monitoring/alerts');
            }}
          >
            {t('bellGoAlerts')}
          </Button>
        </div>
      )}
    </Drawer>
  );
};

export default memo(EventsDrawer);

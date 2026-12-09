import { Fragment, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Avatar,
  AvatarGroup,
  Box,
  Button,
  IconButton,
  InputBase,
  Snackbar,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import SendIcon from '@mui/icons-material/Send';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import ScheduleIcon from '@mui/icons-material/Schedule';
import MailOutlineIcon from '@mui/icons-material/MailOutlined';
import { useCatch, useEffectAsync } from '../reactHelper';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import ReportsMenu from './components/ReportsMenu';
import ReportTableCard from './components/ReportTableCard';
import ReportEmpty from './components/ReportEmpty';
import TableShimmer from '../common/components/TableShimmer';
import RemoveDialog from '../common/components/RemoveDialog';
import fetchOrThrow from '../common/util/fetchOrThrow';
import useReportStyles from './common/useReportStyles';
import ScheduledReportDialog from './components/ScheduledReportDialog';
import {
  isCustom,
  nextSlot,
  rangeLabel,
  reportType,
  toForm,
  toReport,
} from './common/scheduleUtil';

const STATUS = {
  ok: { label: 'scheduledStatusOk', color: 'success.main' },
  partial: { label: 'scheduledStatusPartial', color: 'warning.main' },
  failed: { label: 'scheduledStatusFailed', color: 'error.main' },
  none: { label: 'scheduledStatusNone', color: 'text.disabled' },
};

const AVATAR_COLORS = ['#7c3aed', '#ea580c', '#0f766e', '#0891b2', '#be123c', '#4f46e5'];

const smallText = { fontSize: 11.5, color: 'text.disabled' };

const lineSx = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  fontSize: 12.5,
  color: 'text.secondary',
};

const initials = (name) =>
  (name || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

const formatDate = (value) => (value ? dayjs(value).format('DD/MM/YYYY HH:mm') : '');
const formatShort = (value) => (value ? dayjs(value).format('DD/MM HH:mm') : '');

const StatusPill = ({ status, time }) => {
  const t = useTranslation();
  const config = STATUS[status] || STATUS.none;
  return (
    <Box sx={{ whiteSpace: 'nowrap' }}>
      <Box
        component="span"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.6,
          fontSize: 12,
          fontWeight: 700,
          borderRadius: 999,
          px: 1,
          py: 0.25,
          color: config.color,
          bgcolor: 'action.hover',
          '&::before': {
            content: '""',
            width: 7,
            height: 7,
            borderRadius: '50%',
            bgcolor: 'currentColor',
          },
        }}
      >
        {t(config.label)}
      </Box>
      {time && <Typography sx={{ ...smallText, mt: 0.25 }}>{time}</Typography>}
    </Box>
  );
};

const TypeTile = ({ type }) => {
  const config = reportType(type);
  const Icon = config.icon;
  return (
    <Box
      sx={{
        width: 32,
        height: 32,
        flex: 'none',
        borderRadius: '9px',
        display: 'grid',
        placeItems: 'center',
        color: config.color,
        bgcolor: `${config.color}22`,
      }}
    >
      <Icon sx={{ fontSize: 18 }} />
    </Box>
  );
};

const ScheduledPage = () => {
  const t = useTranslation();
  const theme = useTheme();
  const { classes } = useReportStyles();
  const navigate = useNavigate();
  const phone = useMediaQuery(theme.breakpoints.down('md'));
  const [searchParams] = useSearchParams();

  const devices = useSelector((state) => state.devices.items);
  const groups = useSelector((state) => state.groups.items);
  const calendars = useSelector((state) => state.calendars.items);

  const [timestamp, setTimestamp] = useState(() => Date.now());
  const [items, setItems] = useState([]);
  const [deliveries, setDeliveries] = useState({});
  const [users, setUsers] = useState({});
  const [loading, setLoading] = useState(false);
  const [removingId, setRemovingId] = useState();
  const [expanded, setExpanded] = useState(() => new Set());
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffectAsync(async () => {
    setLoading(true);
    try {
      const [reportsResponse, usersResponse] = await Promise.all([
        fetchOrThrow('/api/reports'),
        fetchOrThrow('/api/users'),
      ]);
      const reports = await reportsResponse.json();
      const userList = await usersResponse.json();
      setUsers(Object.fromEntries(userList.map((user) => [user.id, user])));
      const lists = await Promise.all(
        reports.map((report) =>
          fetchOrThrow(`/api/reports/${report.id}/deliveries`)
            .then((response) => response.json())
            .catch(() => []),
        ),
      );
      setDeliveries(Object.fromEntries(reports.map((report, index) => [report.id, lists[index]])));
      setItems(reports);
    } finally {
      setLoading(false);
    }
  }, [timestamp]);

  // «Programar» desde un reporte: abre el editor con el tipo y los vehículos de ese reporte.
  useEffectAsync(async () => {
    const type = searchParams.get('new');
    if (type) {
      const form = toForm({
        type,
        description: t(reportType(type).label),
        attributes: {
          deviceIds: searchParams.getAll('deviceId').join(','),
          groupIds: searchParams.getAll('groupId').join(','),
          types: searchParams.get('types') || undefined,
          alarms: searchParams.get('alarms') || undefined,
          daily: searchParams.get('daily') === 'true',
        },
      });
      setEditing({ ...form, base: null });
      navigate('/reports/scheduled', { replace: true });
    }
  }, [searchParams]);

  const rows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return items.filter(
      (item) =>
        !keyword ||
        `${item.description} ${t(reportType(item.type).label)}`.toLowerCase().includes(keyword),
    );
  }, [items, search, t]);

  const toggleExpanded = (id) =>
    setExpanded((current) => {
      const result = new Set(current);
      if (result.has(id)) {
        result.delete(id);
      } else {
        result.add(id);
      }
      return result;
    });

  const onToggle = useCatch(async (item) => {
    const form = toForm(item);
    const response = await fetchOrThrow(`/api/reports/${item.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toReport({ ...form, disabled: !form.disabled })),
    });
    const updated = await response.json();
    setItems((current) => current.map((it) => (it.id === updated.id ? updated : it)));
  });

  const onSendNow = useCatch(async (item) => {
    setBusyId(item.id);
    try {
      const response = await fetchOrThrow(`/api/reports/${item.id}/send`, { method: 'POST' });
      const delivery = await response.json();
      setDeliveries((current) => ({
        ...current,
        [item.id]: [delivery, ...(current[item.id] || [])].slice(0, 20),
      }));
      setMessage(
        delivery.status === 'ok'
          ? t('scheduledSent')
          : `${t('scheduledStatusFailed')}: ${delivery.error || ''}`,
      );
    } finally {
      setBusyId(null);
    }
  });

  const describeVehicles = (item) => {
    if (!isCustom(item)) {
      return { main: '—', sub: '' };
    }
    const form = toForm(item);
    const names = [
      ...form.groupIds.map((id) => groups[id]?.name),
      ...form.deviceIds.map((id) => devices[id]?.name),
    ].filter(Boolean);
    if (!names.length) {
      return { main: t('scheduledAllVehicles'), sub: '' };
    }
    return { main: names[0], sub: names.length > 1 ? `+ ${names.length - 1}` : '' };
  };

  const describeFrequency = (item) => {
    if (!isCustom(item)) {
      return {
        main: `${t('scheduledCalendar')} · ${calendars[item.calendarId]?.name || '—'}`,
        sub: '',
      };
    }
    const form = toForm(item);
    const dayNames = t('scheduledDayNames').split(',');
    const dayText = form.days.map((day) => dayNames[day - 1]).join(', ');
    let when;
    if (form.frequency === 'monthly') {
      when = `${t('scheduledMonthly')} · ${t('scheduledMonthDay').toLowerCase()} ${form.monthDay}`;
    } else if (form.frequency === 'weekly') {
      when = `${t('scheduledWeekly')} · ${dayText}`;
    } else {
      when = form.days.length === 7 ? t('scheduledDaily') : `${t('scheduledDaily')} · ${dayText}`;
    }
    const next = !form.disabled ? nextSlot(form) : null;
    const nextText = next ? ` · ${t('scheduledNext')} ${formatShort(next)}` : '';
    return {
      main: `${when} · ${form.time}`,
      sub: `${t(rangeLabel(form.range))}${nextText}`,
    };
  };

  const recipients = (item) => {
    if (!isCustom(item)) {
      return <Typography sx={{ fontSize: 12 }}>—</Typography>;
    }
    const form = toForm(item);
    const people = form.userIds.map((id) => users[id]?.name || `#${id}`);
    const formats = [form.xlsx && 'XLSX', form.link && t('scheduledLinkShort')].filter(Boolean);
    return (
      <Box sx={{ display: 'grid', gap: 0.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          {people.length > 0 && (
            <AvatarGroup
              max={4}
              sx={{
                '& .MuiAvatar-root': { width: 26, height: 26, fontSize: 10.5, fontWeight: 800 },
              }}
            >
              {people.map((name, index) => (
                <Tooltip key={`${name}-${index}`} title={name}>
                  <Avatar sx={{ bgcolor: AVATAR_COLORS[index % AVATAR_COLORS.length] }}>
                    {initials(name)}
                  </Avatar>
                </Tooltip>
              ))}
            </AvatarGroup>
          )}
          {form.emails.length > 0 && (
            <Tooltip title={form.emails.join(', ')}>
              <Typography sx={{ fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                {`+${form.emails.length} ${t('scheduledEmailsCount')}`}
              </Typography>
            </Tooltip>
          )}
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          {formats.map((format) => (
            <Box
              key={format}
              component="span"
              sx={{
                fontSize: 11,
                fontWeight: 700,
                border: 1,
                borderColor: 'divider',
                borderRadius: '6px',
                px: 0.75,
                color: 'text.secondary',
              }}
            >
              {format}
            </Box>
          ))}
        </Box>
      </Box>
    );
  };

  const lastDelivery = (item) => {
    const last = deliveries[item.id]?.[0];
    return last ? (
      <StatusPill status={last.status} time={formatShort(last.time)} />
    ) : (
      <StatusPill status="none" />
    );
  };

  const actions = (item) => (
    <Box sx={{ display: 'flex', gap: 0.25, justifyContent: 'flex-end' }}>
      <Tooltip title={t('scheduledSendNow')}>
        <span>
          <IconButton
            size="small"
            disabled={busyId === item.id}
            onClick={(event) => {
              event.stopPropagation();
              onSendNow(item);
            }}
          >
            <SendIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title={t('sharedEdit')}>
        <IconButton
          size="small"
          onClick={(event) => {
            event.stopPropagation();
            setEditing(toForm(item));
          }}
        >
          <EditIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title={t('sharedRemove')}>
        <IconButton
          size="small"
          onClick={(event) => {
            event.stopPropagation();
            setRemovingId(item.id);
          }}
        >
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Box>
  );

  const activeSwitch = (item) =>
    isCustom(item) ? (
      <Switch
        size="small"
        checked={!item.attributes?.disabled}
        onClick={(event) => event.stopPropagation()}
        onChange={() => onToggle(item)}
        slotProps={{ input: { 'aria-label': t('scheduledActive') } }}
      />
    ) : null;

  const history = (item) => {
    const list = deliveries[item.id] || [];
    return (
      <Box
        sx={{
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
          borderRadius: '12px',
          px: 1.75,
          py: 1.25,
          maxWidth: 880,
        }}
      >
        <Typography
          sx={{
            fontSize: 12,
            fontWeight: 700,
            textTransform: 'uppercase',
            color: 'text.disabled',
            mb: 0.5,
          }}
        >
          {t('scheduledDeliveries')}
        </Typography>
        {list.length ? (
          <Table size="small" sx={{ '& td, & th': { fontSize: 12.5, px: 1.25 } }}>
            <TableHead>
              <TableRow>
                <TableCell>{t('scheduledDate')}</TableCell>
                <TableCell>{t('scheduledPeriod')}</TableCell>
                <TableCell>{t('scheduledRecipients')}</TableCell>
                <TableCell>{t('scheduledStatus')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((delivery) => (
                <TableRow key={delivery.id || delivery.time}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(delivery.time)}</TableCell>
                  <TableCell>
                    {delivery.fromTime
                      ? `${formatDate(delivery.fromTime)} – ${formatDate(delivery.toTime)}`
                      : ''}
                  </TableCell>
                  <TableCell>{delivery.recipients}</TableCell>
                  <TableCell>
                    <StatusPill status={delivery.status} />
                    {delivery.error && (
                      <Typography sx={{ fontSize: 12, color: 'error.main', mt: 0.25 }}>
                        {delivery.error}
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Typography sx={{ fontSize: 13, color: 'text.disabled' }}>—</Typography>
        )}
      </Box>
    );
  };

  const reportCell = (item) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 160 }}>
      <TypeTile type={item.type} />
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{item.description}</Typography>
        <Typography sx={smallText}>{t(reportType(item.type).label)}</Typography>
      </Box>
    </Box>
  );

  const paused = (item) => isCustom(item) && item.attributes?.disabled;

  let content;
  if (loading) {
    content = (
      <Table>
        <TableBody>
          <TableShimmer columns={7} />
        </TableBody>
      </Table>
    );
  } else if (!rows.length) {
    content = <ReportEmpty title={t('sharedNoData')} />;
  } else if (phone) {
    content = (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, p: 1 }}>
        {rows.map((item) => {
          const vehicles = describeVehicles(item);
          const frequency = describeFrequency(item);
          return (
            <Box
              key={item.id}
              sx={{
                border: 1,
                borderColor: 'divider',
                borderRadius: '14px',
                p: 1.5,
                display: 'grid',
                gap: 1,
                '& > :not(:first-of-type)': { opacity: paused(item) ? 0.55 : 1 },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>{reportCell(item)}</Box>
                {activeSwitch(item)}
              </Box>
              <Box sx={lineSx}>
                <DirectionsCarIcon sx={{ fontSize: 15, color: 'text.disabled' }} />
                {`${vehicles.main} ${vehicles.sub}`}
              </Box>
              <Box sx={lineSx}>
                <ScheduleIcon sx={{ fontSize: 15, color: 'text.disabled' }} />
                {`${frequency.main}${frequency.sub ? ` · ${frequency.sub}` : ''}`}
              </Box>
              <Box sx={lineSx}>
                <MailOutlineIcon sx={{ fontSize: 15, color: 'text.disabled' }} />
                {recipients(item)}
              </Box>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  borderTop: 1,
                  borderColor: 'divider',
                  pt: 1,
                }}
              >
                <Box sx={{ cursor: 'pointer' }} onClick={() => toggleExpanded(item.id)}>
                  {lastDelivery(item)}
                </Box>
                <Box sx={{ ml: 'auto' }}>{actions(item)}</Box>
              </Box>
              {expanded.has(item.id) && history(item)}
            </Box>
          );
        })}
      </Box>
    );
  } else {
    content = (
      <Table
        stickyHeader
        size="small"
        sx={{
          '& th': {
            fontSize: 11.5,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '.03em',
            color: 'text.secondary',
            whiteSpace: 'nowrap',
          },
          '& td': { fontSize: 13, py: 1.25 },
        }}
      >
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox" />
            <TableCell>{t('scheduledActive')}</TableCell>
            <TableCell>{t('scheduledReport')}</TableCell>
            <TableCell>{t('scheduledVehicles')}</TableCell>
            <TableCell>{t('scheduledFrequency')}</TableCell>
            <TableCell>{t('scheduledRecipients')}</TableCell>
            <TableCell>{t('scheduledLastSend')}</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((item) => {
            const open = expanded.has(item.id);
            const vehicles = describeVehicles(item);
            const frequency = describeFrequency(item);
            const dim = paused(item) ? { opacity: 0.55 } : {};
            return (
              <Fragment key={item.id}>
                <TableRow
                  hover
                  onClick={() => toggleExpanded(item.id)}
                  sx={{
                    cursor: 'pointer',
                    '& > td': open
                      ? { bgcolor: 'action.selected', borderBottomColor: 'transparent' }
                      : {},
                  }}
                >
                  <TableCell padding="checkbox">
                    <ChevronRightIcon
                      sx={{
                        color: open ? 'primary.main' : 'text.disabled',
                        transform: open ? 'rotate(90deg)' : 'none',
                        transition: 'transform .15s',
                      }}
                    />
                  </TableCell>
                  <TableCell>{activeSwitch(item)}</TableCell>
                  <TableCell sx={dim}>{reportCell(item)}</TableCell>
                  <TableCell sx={dim}>
                    {vehicles.main}
                    {vehicles.sub && <Typography sx={smallText}>{vehicles.sub}</Typography>}
                  </TableCell>
                  <TableCell sx={{ ...dim, minWidth: 170 }}>
                    {frequency.main}
                    <Typography sx={smallText}>{frequency.sub}</Typography>
                  </TableCell>
                  <TableCell sx={dim}>{recipients(item)}</TableCell>
                  <TableCell sx={dim}>{lastDelivery(item)}</TableCell>
                  <TableCell sx={{ px: 0.5 }}>{actions(item)}</TableCell>
                </TableRow>
                {open && (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      sx={{ bgcolor: 'action.hover', pl: 6.5, pt: 0.5, pb: 1.75 }}
                    >
                      {history(item)}
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    );
  }

  return (
    <PageLayout menu={<ReportsMenu />} breadcrumbs={['reportTitle', 'reportScheduled']}>
      <div className={classes.containerMainCard}>
        <ReportTableCard
          title={t('scheduledTitle')}
          count={!loading && rows.length ? rows.length : null}
          actions={
            <>
              <Box
                sx={{
                  display: { xs: 'none', sm: 'flex' },
                  alignItems: 'center',
                  gap: 1,
                  height: 34,
                  width: 220,
                  px: 1.25,
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: '9px',
                  color: 'text.disabled',
                  '&:focus-within': { borderColor: 'primary.main' },
                }}
              >
                <SearchIcon sx={{ fontSize: 17 }} />
                <InputBase
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => event.key === 'Escape' && setSearch('')}
                  placeholder={t('sharedSearch')}
                  slotProps={{ input: { 'aria-label': t('sharedSearch') } }}
                  sx={{ flex: 1, fontSize: 13 }}
                />
              </Box>
              <Button
                variant="contained"
                size="small"
                disableElevation
                startIcon={<AddIcon />}
                onClick={() => setEditing(toForm(null))}
              >
                {t('scheduledNew')}
              </Button>
            </>
          }
        >
          {content}
        </ReportTableCard>
      </div>
      {editing && (
        <ScheduledReportDialog
          open
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setTimestamp(Date.now());
          }}
          onMessage={setMessage}
        />
      )}
      <RemoveDialog
        style={{ transform: 'none' }}
        open={!!removingId}
        endpoint="reports"
        itemId={removingId}
        onResult={(removed) => {
          setRemovingId(null);
          if (removed) {
            setTimestamp(Date.now());
          }
        }}
      />
      <Snackbar
        open={Boolean(message)}
        autoHideDuration={5000}
        onClose={() => setMessage(null)}
        message={message}
      />
    </PageLayout>
  );
};

export default ScheduledPage;

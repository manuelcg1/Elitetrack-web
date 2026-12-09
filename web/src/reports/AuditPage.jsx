import { Fragment, useCallback, useMemo, useState } from 'react';
import {
  Box,
  Button,
  InputBase,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import SearchIcon from '@mui/icons-material/Search';
import LoginIcon from '@mui/icons-material/Login';
import LogoutIcon from '@mui/icons-material/Logout';
import BlockIcon from '@mui/icons-material/Block';
import DescriptionIcon from '@mui/icons-material/Description';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import LinkIcon from '@mui/icons-material/Link';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import TerminalIcon from '@mui/icons-material/Terminal';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { formatTime } from '../common/util/formatter';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import ReportsMenu from './components/ReportsMenu';
import ReportFilter from './components/ReportFilter';
import ReportTableCard from './components/ReportTableCard';
import ReportEmpty from './components/ReportEmpty';
import { reportActionButtonSx } from './components/ColumnSelect';
import SelectField from '../common/components/SelectField';
import { useCatch } from '../reactHelper';
import useReportStyles from './common/useReportStyles';
import TableShimmer from '../common/components/TableShimmer';
import fetchOrThrow from '../common/util/fetchOrThrow';
import exportExcel from '../common/util/exportExcel';
import fallback from '../resources/l10n/en.json';

const ACTIONS = {
  login: { key: 'auditLogin', color: '#0ea5e9', icon: LoginIcon },
  logout: { key: 'auditLogout', color: '#0ea5e9', icon: LogoutIcon },
  denied: { key: 'auditDenied', color: '#e11d48', icon: BlockIcon },
  report: { key: 'auditReport', color: '#6366f1', icon: DescriptionIcon },
  create: { key: 'auditCreate', color: '#16a34a', icon: AddIcon },
  edit: { key: 'auditEdit', color: '#d97706', icon: EditIcon },
  remove: { key: 'auditRemove', color: '#dc2626', icon: DeleteIcon },
  link: { key: 'auditLink', color: '#7c3aed', icon: LinkIcon },
  unlink: { key: 'auditUnlink', color: '#7c3aed', icon: LinkOffIcon },
  command: { key: 'auditCommand', color: '#0891b2', icon: TerminalIcon },
  accumulators: { key: 'auditAccumulators', color: '#0891b2', icon: RestartAltIcon },
};

const OBJECT_TYPES = {
  device: 'sharedDevice',
  group: 'groupDialog',
  geofence: 'sharedGeofence',
  geofenceFolder: 'auditGeofenceFolder',
  user: 'auditUser',
  managedUser: 'auditUser',
  notification: 'sharedNotification',
  driver: 'sharedDriver',
  calendar: 'sharedCalendar',
  attribute: 'sharedComputedAttribute',
  maintenance: 'sharedMaintenance',
  command: 'sharedSavedCommand',
  server: 'settingsServer',
  token: 'userToken',
};

const REPORT_TYPES = {
  combined: 'reportCombined',
  route: 'reportPositions',
  events: 'reportEvents',
  geofences: 'sharedGeofences',
  trips: 'reportTrips',
  stops: 'reportStops',
  summary: 'reportSummary',
  chart: 'reportChart',
  latest: 'reportLatestPosition',
};

const FIELDS = {
  name: 'sharedName',
  uniqueId: 'deviceIdentifier',
  phone: 'sharedPhone',
  model: 'deviceModel',
  contact: 'deviceContact',
  category: 'deviceCategory',
  groupId: 'groupParent',
  disabled: 'sharedDisabled',
  email: 'userEmail',
  readonly: 'serverReadonly',
  administrator: 'userAdmin',
  expirationTime: 'userExpirationTime',
  deviceLimit: 'userDeviceLimit',
  userLimit: 'userUserLimit',
  description: 'sharedDescription',
  area: 'sharedArea',
  type: 'sharedType',
  calendarId: 'sharedCalendar',
  'attributes.color': 'auditColor',
};

// «Chrome · Windows» a partir del User-Agent guardado al iniciar sesión.
const clientOf = (agent) => {
  if (!agent) {
    return null;
  }
  const browser = [
    [/Edg\//, 'Edge'],
    [/OPR\//, 'Opera'],
    [/Chrome\//, 'Chrome'],
    [/Firefox\//, 'Firefox'],
    [/Safari\//, 'Safari'],
    [/okhttp|Dart/i, 'App'],
  ].find(([pattern]) => pattern.test(agent));
  const system = [
    [/Android/, 'Android'],
    [/iPhone|iPad/, 'iOS'],
    [/Windows/, 'Windows'],
    [/Mac OS/, 'macOS'],
    [/Linux/, 'Linux'],
  ].find(([pattern]) => pattern.test(agent));
  return [browser?.[1], system?.[1]].filter(Boolean).join(' · ') || null;
};

// Los registros antiguos guardan «2026-12-08 20:39» en la hora del servidor (UTC).
const reportTime = (value) => {
  if (!value) {
    return null;
  }
  const iso = /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(value) ? `${value.replace(' ', 'T')}:00Z` : value;
  return formatTime(iso, 'minutes');
};

const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const initials = (name) =>
  name
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

const Tone = ({ color, children }) => (
  <Box
    component="span"
    sx={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 0.75,
      py: 0.25,
      pl: 0.875,
      pr: 1.25,
      borderRadius: 999,
      fontSize: 12,
      fontWeight: 700,
      whiteSpace: 'nowrap',
      color,
      bgcolor: alpha(color, 0.12),
      '& .MuiSvgIcon-root': { fontSize: 15 },
    }}
  >
    {children}
  </Box>
);

const Caption = ({ children }) => (
  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>
    {children}
  </Typography>
);

const AuditPage = () => {
  const { classes } = useReportStyles();
  const theme = useTheme();
  const translate = useTranslation();
  const t = useCallback((key) => translate(key) || fallback[key] || key, [translate]);
  const phone = useMediaQuery(theme.breakpoints.down('sm'));

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [userId, setUserId] = useState(0);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(() => new Set());

  const onShow = useCatch(async ({ from, to }) => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ from, to });
      const response = await fetchOrThrow(`/api/audit?${query.toString()}`);
      // Lo más reciente primero.
      setItems((await response.json()).reverse());
      setOpen(new Set());
      setLoaded(true);
    } finally {
      setLoading(false);
    }
  });

  const typeLabel = useCallback((type) => (OBJECT_TYPES[type] ? t(OBJECT_TYPES[type]) : type), [t]);

  const fieldLabel = useCallback(
    (field) => (FIELDS[field] ? t(FIELDS[field]) : field.replace(/^attributes\./, '')),
    [t],
  );

  const formatValue = useCallback(
    (field, value) => {
      if (value == null || value === '') {
        return '—';
      }
      if (field === 'area') {
        const [shape, size] = value.split(':');
        if (shape === 'polygon') return `${t('auditPolygon')} · ${size} ${t('auditPoints')}`;
        if (shape === 'circle') return `${t('auditCircle')} · ${size} m`;
        if (shape === 'line') return `${t('auditLine')} · ${size} ${t('auditPoints')}`;
      }
      if (value === 'true') return t('sharedYes');
      if (value === 'false') return t('sharedNo');
      if (/^\d{4}-\d\d-\d\dT/.test(value)) return formatTime(value, 'minutes');
      return value;
    },
    [t],
  );

  const reportName = useCallback(
    (type) => (REPORT_TYPES[type] ? t(REPORT_TYPES[type]) : type),
    [t],
  );

  // Texto de la columna Detalle y datos del panel desplegable.
  const describe = useCallback(
    (item) => {
      const a = item.attributes || {};
      switch (item.actionType) {
        case 'login':
          return { text: clientOf(a.userAgent) || '', details: [[t('auditClient'), a.userAgent]] };
        case 'denied':
          return {
            text: a.email ? `${t('auditAttemptWith')} ${a.email}` : '',
            details: [
              [t('userEmail'), a.email],
              [t('auditClient'), a.userAgent],
            ],
          };
        case 'report': {
          const devices = (item.deviceNames || []).join(', ');
          const groups = (item.groupNames || []).join(', ');
          const from = reportTime(a.from);
          const to = reportTime(a.to);
          const period = from === to ? from : `${from} – ${to}`;
          return {
            text: [a.from && period, devices, groups].filter(Boolean).join(' · '),
            details: [
              [t('sharedType'), reportName(a.type)],
              [t('auditFrom'), from],
              [t('auditTo'), from === to ? null : to],
              [t('sharedDevice'), devices],
              [t('groupDialog'), groups],
              [t('reportScheduled'), a.scheduled ? t('sharedYes') : null],
            ],
          };
        }
        case 'edit': {
          const changes = a.changes || [];
          const names = changes.slice(0, 3).map((change) => fieldLabel(change.field).toLowerCase());
          const more = changes.length > 3 ? ` +${changes.length - 3}` : '';
          return {
            text: changes.length ? `${t('auditChanged')} ${names.join(', ')}${more}` : '',
            changes,
          };
        }
        case 'remove': {
          const snapshot = Object.entries(a.snapshot || {});
          return {
            text: snapshot
              .filter(([field]) => field !== 'name')
              .slice(0, 2)
              .map(([field, value]) => `${fieldLabel(field)} ${formatValue(field, value)}`)
              .join(' · '),
            details: snapshot.map(([field, value]) => [
              fieldLabel(field),
              formatValue(field, value),
            ]),
          };
        }
        case 'link':
        case 'unlink': {
          const owner = `${typeLabel(a.ownerType)} · ${item.ownerName || `#${a.ownerId}`}`;
          const verb = t(item.actionType === 'link' ? 'auditAssignedTo' : 'auditRemovedFrom');
          return { text: `${verb} ${owner}`, details: [] };
        }
        case 'command': {
          const result = a.result && t(a.result === 'queued' ? 'auditQueued' : 'auditSent');
          return { text: [a.type, result].filter(Boolean).join(' · '), details: [] };
        }
        default:
          return { text: '', details: [] };
      }
    },
    [t, fieldLabel, formatValue, typeLabel, reportName],
  );

  const elementOf = useCallback(
    (item) => {
      if (item.actionType === 'report') {
        return { type: t('auditReportType'), name: reportName(item.attributes?.type) };
      }
      if (!item.objectType) {
        return null;
      }
      return {
        type: typeLabel(item.objectType),
        name: item.objectName || (item.objectId ? `#${item.objectId}` : ''),
        removed: item.actionType === 'remove',
      };
    },
    [t, typeLabel, reportName],
  );

  const actionLabel = useCallback(
    (item) => (ACTIONS[item.actionType] ? t(ACTIONS[item.actionType].key) : item.actionType),
    [t],
  );

  const rows = useMemo(() => {
    const query = normalize(search.trim());
    return items
      .filter((item) => !userId || item.userId === userId)
      .map((item) => ({ item, info: describe(item), element: elementOf(item) }))
      .filter(
        ({ item, info, element }) =>
          !query ||
          normalize(
            [
              item.userName,
              item.userEmail,
              actionLabel(item),
              element?.type,
              element?.name,
              info.text,
              item.address,
            ].join(' '),
          ).includes(query),
      );
  }, [items, userId, search, describe, elementOf, actionLabel]);

  const toggle = (id) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

  const onExport = useCatch(async () => {
    const sheet = rows.map(({ item, info, element }) => ({
      [t('auditTime')]: formatTime(item.actionTime, 'seconds'),
      [t('auditUser')]: item.userName || '',
      [t('userEmail')]: item.userEmail || '',
      [t('auditAction')]: actionLabel(item),
      [t('auditElement')]: element ? `${element.type} · ${element.name}` : '',
      [t('auditDetail')]: [
        info.text,
        ...(info.changes || []).map(
          (change) =>
            `${fieldLabel(change.field)}: ${formatValue(change.field, change.old)} → ${formatValue(change.field, change.new)}`,
        ),
      ]
        .filter(Boolean)
        .join('\n'),
      [t('auditAddress')]: item.address || '',
    }));
    if (sheet.length) {
      await exportExcel(
        t('reportAudit'),
        'auditoria.xlsx',
        new Map([[t('reportAudit'), sheet]]),
        theme,
      );
    }
  });

  const renderAction = (item) => {
    const action = ACTIONS[item.actionType];
    if (!action) {
      return <Tone color={theme.palette.text.secondary}>{item.actionType}</Tone>;
    }
    const Icon = action.icon;
    return (
      <Tone color={action.color}>
        <Icon />
        {t(action.key)}
      </Tone>
    );
  };

  const renderUser = (item) => {
    if (!item.userId) {
      return <Typography color="text.disabled">—</Typography>;
    }
    const name = item.userName || item.userEmail || `#${item.userId}`;
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        <Box
          sx={{
            width: 28,
            height: 28,
            flex: 'none',
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            fontSize: 11,
            fontWeight: 800,
            color: '#fff',
            bgcolor: `hsl(${(item.userId * 67) % 360} 55% 45%)`,
          }}
        >
          {initials(name)}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ whiteSpace: 'nowrap' }}>{name}</Box>
          {item.userName && item.userEmail && <Caption>{item.userEmail}</Caption>}
        </Box>
      </Box>
    );
  };

  const renderElement = (element) => {
    if (!element) {
      return <Typography color="text.disabled">—</Typography>;
    }
    return (
      <Box>
        <Caption>{element.type}</Caption>
        <Box component="span" sx={{ fontWeight: 600 }}>
          {element.name}
        </Box>
        {element.removed && (
          <Box
            component="span"
            sx={{
              ml: 0.75,
              px: 0.625,
              fontSize: 10.5,
              fontWeight: 700,
              color: 'error.main',
              border: 1,
              borderColor: 'currentColor',
              borderRadius: '5px',
              whiteSpace: 'nowrap',
            }}
          >
            {t('auditRemoved')}
          </Box>
        )}
      </Box>
    );
  };

  const detailsOf = (info) => (info.details || []).filter(([, value]) => value);
  const expandable = (info) => detailsOf(info).length > 0 || (info.changes || []).length > 0;

  const renderChange = (change) => {
    const before = formatValue(change.field, change.old);
    const after = formatValue(change.field, change.new);
    const same = before === after;
    return (
      <TableRow key={change.field}>
        <TableCell>{fieldLabel(change.field)}</TableCell>
        <TableCell>
          <Box
            component="span"
            sx={{
              px: 0.875,
              borderRadius: '6px',
              color: 'error.main',
              bgcolor: alpha(theme.palette.error.main, 0.1),
              textDecoration: same ? 'none' : 'line-through',
            }}
          >
            {before}
          </Box>
        </TableCell>
        <TableCell>
          <Box
            component="span"
            sx={{
              px: 0.875,
              borderRadius: '6px',
              fontWeight: 600,
              color: 'success.main',
              bgcolor: alpha(theme.palette.success.main, 0.12),
            }}
          >
            {same ? t('auditModified') : after}
          </Box>
        </TableCell>
      </TableRow>
    );
  };

  const renderDetails = (info) => {
    const details = detailsOf(info);
    const changes = info.changes || [];
    return (
      <Box
        sx={{
          display: 'grid',
          gap: 1.25,
          maxWidth: 760,
          p: 1.5,
          border: 1,
          borderColor: 'divider',
          borderRadius: '12px',
          bgcolor: 'background.paper',
        }}
      >
        {details.length > 0 && (
          <Box
            component="dl"
            sx={{
              m: 0,
              display: 'grid',
              gridTemplateColumns: { xs: '110px 1fr', sm: '150px 1fr' },
              gap: '6px 14px',
              fontSize: 13,
              '& dt': { color: 'text.secondary', fontWeight: 600 },
              '& dd': { m: 0, wordBreak: 'break-word' },
            }}
          >
            {details.map(([label, value]) => (
              <Fragment key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </Fragment>
            ))}
          </Box>
        )}
        {changes.length > 0 && (
          <Table
            size="small"
            sx={{ width: 'auto', '& td, & th': { px: 1.25, py: 0.75, fontSize: 12.5 } }}
          >
            <TableHead>
              <TableRow>
                <TableCell>{t('auditField')}</TableCell>
                <TableCell>{t('auditBefore')}</TableCell>
                <TableCell>{t('auditAfter')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>{changes.map(renderChange)}</TableBody>
          </Table>
        )}
      </Box>
    );
  };

  const renderCards = () => (
    <Box sx={{ display: 'grid', gap: 1, p: 1 }}>
      {rows.map(({ item, info, element }) => (
        <Box
          key={item.id}
          onClick={() => expandable(info) && toggle(item.id)}
          sx={{
            display: 'grid',
            gap: 0.75,
            p: 1.25,
            border: 1,
            borderColor: 'divider',
            borderRadius: '14px',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {renderAction(item)}
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ ml: 'auto', whiteSpace: 'nowrap' }}
            >
              {formatTime(item.actionTime, 'minutes')}
            </Typography>
          </Box>
          {element && renderElement(element)}
          {info.text && <Box sx={{ fontSize: 13, color: 'text.secondary' }}>{info.text}</Box>}
          <Typography variant="caption" color="text.secondary">
            {[item.userName || item.userEmail, item.address].filter(Boolean).join(' · ')}
          </Typography>
          {open.has(item.id) && renderDetails(info)}
        </Box>
      ))}
    </Box>
  );

  const renderTable = () => (
    <Table className={classes.compactTable}>
      <TableHead>
        <TableRow>
          <TableCell sx={{ width: 28, pr: 0 }} />
          <TableCell>{t('auditTime')}</TableCell>
          <TableCell>{t('auditUser')}</TableCell>
          <TableCell>{t('auditAction')}</TableCell>
          <TableCell>{t('auditElement')}</TableCell>
          <TableCell>{t('auditDetail')}</TableCell>
          <TableCell>{t('auditAddress')}</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map(({ item, info, element }) => {
          const canOpen = expandable(info);
          const isOpen = open.has(item.id);
          return (
            <Fragment key={item.id}>
              <TableRow
                hover={canOpen}
                selected={isOpen}
                onClick={() => canOpen && toggle(item.id)}
                sx={{ cursor: canOpen ? 'pointer' : 'default', '& td': { verticalAlign: 'top' } }}
              >
                <TableCell sx={{ pr: 0 }}>
                  {canOpen && (
                    <ChevronRightIcon
                      fontSize="small"
                      sx={{
                        display: 'block',
                        color: isOpen ? 'primary.main' : 'text.disabled',
                        transform: isOpen ? 'rotate(90deg)' : 'none',
                        transition: 'transform .15s',
                      }}
                    />
                  )}
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {formatTime(item.actionTime, 'seconds')}
                </TableCell>
                <TableCell>{renderUser(item)}</TableCell>
                <TableCell>{renderAction(item)}</TableCell>
                <TableCell>{renderElement(element)}</TableCell>
                <TableCell sx={{ color: 'text.secondary', maxWidth: 420 }}>{info.text}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>
                  {item.address}
                </TableCell>
              </TableRow>
              {isOpen && (
                <TableRow>
                  <TableCell colSpan={7} sx={{ pl: 6, pb: 2, bgcolor: 'action.hover' }}>
                    {renderDetails(info)}
                  </TableCell>
                </TableRow>
              )}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );

  let content;
  if (loading) {
    content = (
      <Table className={classes.compactTable}>
        <TableBody>
          <TableShimmer columns={7} />
        </TableBody>
      </Table>
    );
  } else if (rows.length) {
    content = phone ? renderCards() : renderTable();
  } else {
    content = <ReportEmpty title={t(loaded ? 'reportNoResults' : 'auditEmptyTitle')} />;
  }

  return (
    <PageLayout menu={<ReportsMenu />} breadcrumbs={['reportTitle', 'reportAudit']}>
      <div className={classes.containerMainCard}>
        <div className={classes.header}>
          <ReportFilter onShow={onShow} deviceType="none" loading={loading}>
            <div className={classes.filterItem}>
              <SelectField
                value={userId || null}
                emptyValue={0}
                placeholder={t('auditAllUsers')}
                onChange={(event) => setUserId(Number(event.target.value) || 0)}
                endpoint="/api/users"
                label={t('auditUser')}
                fullWidth
              />
            </div>
          </ReportFilter>
        </div>
        <ReportTableCard
          title={t('reportAudit')}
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
                variant="outlined"
                size="small"
                color="inherit"
                disabled={!rows.length || loading}
                startIcon={<FileDownloadOutlinedIcon />}
                onClick={onExport}
                sx={reportActionButtonSx}
              >
                <span className="report-action-label">Excel</span>
              </Button>
            </>
          }
        >
          {content}
        </ReportTableCard>
      </div>
    </PageLayout>
  );
};

export default AuditPage;

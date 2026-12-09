import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FormControl,
  IconButton,
  InputLabel,
  ListItemIcon,
  ListItemText,
  Menu,
  Select,
  MenuItem,
  Button,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { useSelector } from 'react-redux';
import dayjs from 'dayjs';
import { useTranslation } from '../../common/components/LocalizationProvider';
import useReportStyles from '../common/useReportStyles';
import SelectField from '../../common/components/SelectField';
import { useRestriction } from '../../common/util/permissions';
import { deviceEquality } from '../../common/util/deviceEquality';

export const updateReportParams = (searchParams, setSearchParams, key, values) => {
  const newParams = new URLSearchParams(searchParams);
  newParams.delete(key);
  newParams.delete('from');
  newParams.delete('to');
  values.forEach((value) => newParams.append(key, value));
  setSearchParams(newParams, { replace: true });
};

const ReportFilter = ({
  children,
  onShow,
  onExport,
  onSchedule,
  deviceType,
  loading,
  wrap,
  vertical,
  noPeriod,
}) => {
  const { classes, cx } = useReportStyles();
  const t = useTranslation();
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();

  const readonly = useRestriction('readonly');
  const disableReports = useRestriction('disableReports');

  const devices = useSelector((state) => state.devices.items, deviceEquality(['id', 'name']));
  const groups = useSelector((state) => state.groups.items);
  const deviceList = useMemo(
    () => Object.values(devices).sort((a, b) => a.name.localeCompare(b.name)),
    [devices],
  );
  const groupList = useMemo(
    () => Object.values(groups).sort((a, b) => a.name.localeCompare(b.name)),
    [groups],
  );

  const deviceIds = useMemo(() => searchParams.getAll('deviceId').map(Number), [searchParams]);
  const groupIds = useMemo(() => searchParams.getAll('groupId').map(Number), [searchParams]);
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  const [period, setPeriod] = useState('today');
  const [customFrom, setCustomFrom] = useState(() =>
    dayjs().subtract(1, 'hour').locale('en').format('YYYY-MM-DDTHH:mm'),
  );
  const [customTo, setCustomTo] = useState(() => dayjs().locale('en').format('YYYY-MM-DDTHH:mm'));
  const [selectedOption, setSelectedOption] = useState('json');
  const [menuAnchor, setMenuAnchor] = useState(null);

  const onShowRef = useRef(onShow);

  const evaluateDisabled = () => {
    if (deviceType === 'single' && !deviceIds.length) {
      return true;
    }
    return loading;
  };
  const disabled = evaluateDisabled();
  const loaded = from && to && !loading;

  // Acciones del menú «⋮»: el botón principal muestra el reporte.
  const evaluateOptions = () => {
    const result = [];
    if (selectedOption !== 'json') {
      result.push(['json', t('reportShow'), SearchIcon]);
    }
    if (onExport && loaded) {
      result.push(['export', t('reportExport'), FileDownloadOutlinedIcon]);
      result.push(['print', t('reportPrint'), PrintOutlinedIcon]);
    }
    if (onSchedule && !readonly) {
      result.push(['schedule', t('reportSchedule'), ScheduleIcon]);
    }
    return result;
  };
  const options = evaluateOptions();

  useEffect(() => {
    onShowRef.current = onShow;
  }, [onShow]);

  useEffect(() => {
    if (disableReports) {
      navigate('/', { replace: true });
    } else if (from && to) {
      onShowRef.current({ deviceIds, groupIds, from, to });
    }
  }, [deviceIds, disableReports, groupIds, from, navigate, to]);

  if (disableReports) {
    return null;
  }

  const showReport = () => {
    if (noPeriod) {
      // Sin período: cada consulta usa el momento actual, así «Mostrar» siempre refresca.
      const newParams = new URLSearchParams(searchParams);
      const now = dayjs().toISOString();
      newParams.set('from', now);
      newParams.set('to', now);
      setSearchParams(newParams, { replace: true });
      return;
    }
    let selectedFrom;
    let selectedTo;
    switch (period) {
      case 'today':
        selectedFrom = dayjs().startOf('day');
        selectedTo = dayjs().endOf('day');
        break;
      case 'yesterday':
        selectedFrom = dayjs().subtract(1, 'day').startOf('day');
        selectedTo = dayjs().subtract(1, 'day').endOf('day');
        break;
      case 'thisWeek':
        selectedFrom = dayjs().startOf('week');
        selectedTo = dayjs().endOf('week');
        break;
      case 'previousWeek':
        selectedFrom = dayjs().subtract(1, 'week').startOf('week');
        selectedTo = dayjs().subtract(1, 'week').endOf('week');
        break;
      case 'thisMonth':
        selectedFrom = dayjs().startOf('month');
        selectedTo = dayjs().endOf('month');
        break;
      case 'previousMonth':
        selectedFrom = dayjs().subtract(1, 'month').startOf('month');
        selectedTo = dayjs().subtract(1, 'month').endOf('month');
        break;
      default:
        selectedFrom = dayjs(customFrom, 'YYYY-MM-DDTHH:mm');
        selectedTo = dayjs(customTo, 'YYYY-MM-DDTHH:mm');
        break;
    }

    const newParams = new URLSearchParams(searchParams);
    newParams.set('from', selectedFrom.toISOString());
    newParams.set('to', selectedTo.toISOString());
    setSearchParams(newParams, { replace: true });
  };

  const onSelected = (type) => {
    switch (type) {
      case 'export':
        onExport({ deviceIds, groupIds, from, to });
        break;
      case 'print':
        window.print();
        break;
      case 'schedule':
        onSchedule(deviceIds, groupIds);
        break;
      default:
        setSelectedOption(type);
        break;
    }
  };

  const onClick = () => showReport();

  return (
    <div
      className={cx(
        classes.filter,
        vertical && classes.filterVertical,
        wrap && classes.filterWrap,
        wrap && period === 'custom' && classes.filterWrapAlways,
      )}
    >
      {deviceType !== 'none' && (
        <div className={classes.filterDevice}>
          <SelectField
            label={t(deviceType === 'multiple' ? 'deviceTitle' : 'reportDevice')}
            data={deviceList}
            value={deviceType === 'multiple' ? deviceIds : deviceIds.find(() => true)}
            placeholder={
              deviceType === 'multiple' && !groupIds.length ? t('notificationAlways') : null
            }
            onChange={(e) => {
              const values =
                deviceType === 'multiple' ? e.target.value : [e.target.value].filter((id) => id);
              updateReportParams(searchParams, setSearchParams, 'deviceId', values);
            }}
            multiple={deviceType === 'multiple'}
            singleLine={deviceType === 'multiple'}
            fullWidth
          />
        </div>
      )}
      {deviceType === 'multiple' && (
        <div className={classes.filterGroup}>
          <SelectField
            label={t('settingsGroups')}
            data={groupList}
            value={groupIds}
            onChange={(e) => {
              const values = e.target.value;
              updateReportParams(searchParams, setSearchParams, 'groupId', values);
            }}
            multiple
            singleLine
            fullWidth
          />
        </div>
      )}
      {!noPeriod && (
        <>
          <div className={classes.filterPeriod}>
            <FormControl fullWidth size="small">
              <InputLabel>{t('reportPeriod')}</InputLabel>
              <Select
                size="small"
                label={t('reportPeriod')}
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <MenuItem value="today">{t('reportToday')}</MenuItem>
                <MenuItem value="yesterday">{t('reportYesterday')}</MenuItem>
                <MenuItem value="thisWeek">{t('reportThisWeek')}</MenuItem>
                <MenuItem value="previousWeek">{t('reportPreviousWeek')}</MenuItem>
                <MenuItem value="thisMonth">{t('reportThisMonth')}</MenuItem>
                <MenuItem value="previousMonth">{t('reportPreviousMonth')}</MenuItem>
                <MenuItem value="custom">{t('reportCustom')}</MenuItem>
              </Select>
            </FormControl>
          </div>
          {period === 'custom' && (
            <div className={classes.filterDate}>
              <TextField
                label={t('reportFrom')}
                type="datetime-local"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                fullWidth
              />
            </div>
          )}
          {period === 'custom' && (
            <div className={classes.filterDate}>
              <TextField
                label={t('reportTo')}
                type="datetime-local"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                fullWidth
              />
            </div>
          )}
        </>
      )}
      {children}
      <div className={classes.filterAction}>
        <Button
          fullWidth
          variant="contained"
          disableElevation
          disabled={disabled}
          startIcon={<SearchIcon />}
          onClick={onClick}
        >
          <Typography variant="button" noWrap>
            {t(loading ? 'sharedLoading' : 'reportShow')}
          </Typography>
        </Button>
        {options.length > 0 && (
          <Tooltip title={t('sharedMore') || '…'}>
            <IconButton
              className={classes.filterMore}
              aria-label={t('sharedMore') || '…'}
              aria-haspopup="menu"
              aria-expanded={Boolean(menuAnchor)}
              onClick={(event) => setMenuAnchor(event.currentTarget)}
            >
              <MoreVertIcon />
            </IconButton>
          </Tooltip>
        )}
        <Menu
          open={Boolean(menuAnchor)}
          anchorEl={menuAnchor}
          onClose={() => setMenuAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          {options.map(([key, label, Icon]) => (
            <MenuItem
              key={key}
              onClick={() => {
                setMenuAnchor(null);
                onSelected(key);
              }}
            >
              <ListItemIcon>
                <Icon fontSize="small" />
              </ListItemIcon>
              <ListItemText>{label}</ListItemText>
            </MenuItem>
          ))}
        </Menu>
      </div>
    </div>
  );
};

export default ReportFilter;

import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import dayjs from 'dayjs';
import {
  Autocomplete,
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';
import SendIcon from '@mui/icons-material/Send';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { useTranslation, useTranslationKeys } from '../../common/components/LocalizationProvider';
import SelectField from '../../common/components/SelectField';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import { prefixString, unprefixString } from '../../common/util/stringUtils';
import { useCatch, useEffectAsync } from '../../reactHelper';
import {
  REPORT_TYPES,
  RANGES,
  rangeLabel,
  defaultRange,
  reportType,
  nextSlot,
  previewPeriod,
  isEmail,
  toReport,
} from '../common/scheduleUtil';

const sectionLabel = {
  fontSize: 11.5,
  fontWeight: 700,
  color: 'text.secondary',
  textTransform: 'uppercase',
  letterSpacing: '.04em',
  mb: 1,
};

const Section = ({ label, children }) => (
  <Box>
    <Typography sx={sectionLabel}>{label}</Typography>
    {children}
  </Box>
);

const ScheduledReportDialog = ({ open, initial, onClose, onSaved, onMessage }) => {
  const t = useTranslation();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('md'));
  const user = useSelector((state) => state.session.user);
  const devices = useSelector((state) => state.devices.items);
  const groups = useSelector((state) => state.groups.items);

  const [form, setForm] = useState(initial);
  const [eventTypes, setEventTypes] = useState([]);
  const [emailInput, setEmailInput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffectAsync(async () => {
    if (open && !eventTypes.length) {
      const response = await fetchOrThrow('/api/notifications/types');
      const types = await response.json();
      setEventTypes(types.map((item) => item.type));
    }
  }, [open]);

  const alarms = useTranslationKeys((it) => it.startsWith('alarm')).map((it) => ({
    id: unprefixString('alarm', it),
    name: t(it),
  }));

  const deviceList = useMemo(
    () => Object.values(devices).sort((a, b) => a.name.localeCompare(b.name)),
    [devices],
  );
  const groupList = useMemo(
    () => Object.values(groups).sort((a, b) => a.name.localeCompare(b.name)),
    [groups],
  );
  const eventTypeList = useMemo(
    () => eventTypes.map((type) => ({ id: type, name: t(prefixString('event', type)) })),
    [eventTypes, t],
  );

  const update = (changes) => setForm((current) => ({ ...current, ...changes }));

  const dayLetters = t('scheduledDays').split('');
  const dayNames = t('scheduledDayNames').split(',');

  const next = nextSlot(form);
  const whenText = (() => {
    if (form.frequency === 'monthly') {
      return t('scheduledDayOfMonth').replace('{day}', form.monthDay);
    }
    if (form.frequency === 'daily' && form.days.length === 7) {
      return t('scheduledEveryDay');
    }
    return [...form.days]
      .sort()
      .map((day) => dayNames[day - 1])
      .join(', ');
  })();
  const summaryText = t('scheduledSummaryText')
    .replace('{when}', whenText)
    .replace('{time}', form.time)
    .replace('{range}', t(rangeLabel(form.range)))
    .replace('{next}', next ? next.format('DD/MM HH:mm') : '—');

  const type = reportType(form.type);
  const typeLabel = t(type.label);
  const period = previewPeriod(form, next || dayjs());
  const periodText =
    form.type === 'latest'
      ? (next || dayjs()).format('DD/MM/YYYY HH:mm')
      : `${period[0].format('DD/MM/YYYY HH:mm')} – ${period[1].format('DD/MM/YYYY HH:mm')}`;
  const vehiclesText =
    [
      ...form.groupIds.map((id) => groups[id]?.name),
      ...form.deviceIds.map((id) => devices[id]?.name),
    ]
      .filter(Boolean)
      .join(', ') || t('scheduledAllVehicles');
  const fileName = `${typeLabel.toLowerCase().replace(/\s+/g, '-')}-${period[0].format('YYYY-MM-DD')}.xlsx`;

  const pendingEmail = emailInput.trim();
  const emails =
    pendingEmail && isEmail(pendingEmail) && !form.emails.includes(pendingEmail)
      ? [...form.emails, pendingEmail]
      : form.emails;

  const valid =
    form.description.trim() &&
    (form.frequency === 'monthly' || form.days.length) &&
    /^\d{1,2}:\d{2}$/.test(form.time) &&
    (form.xlsx || form.link) &&
    (form.userIds.length || emails.length);

  const body = () => toReport({ ...form, emails });

  const onSave = useCatch(async () => {
    setSaving(true);
    try {
      const report = body();
      const response = await fetchOrThrow(
        report.id ? `/api/reports/${report.id}` : '/api/reports',
        {
          method: report.id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(report),
        },
      );
      onSaved(await response.json());
    } finally {
      setSaving(false);
    }
  });

  const onTest = useCatch(async () => {
    setSaving(true);
    try {
      const response = await fetchOrThrow('/api/reports/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body()),
      });
      const delivery = await response.json();
      onMessage(
        delivery.status === 'ok'
          ? t('scheduledTestSent')
          : `${t('scheduledStatusFailed')}: ${delivery.error || ''}`,
      );
    } finally {
      setSaving(false);
    }
  });

  const addEmail = (value) => {
    const email = value.trim().replace(/[,;]$/, '');
    if (isEmail(email) && !form.emails.includes(email)) {
      update({ emails: [...form.emails, email] });
    }
    setEmailInput('');
  };

  const formContent = (
    <Box sx={{ display: 'grid', gap: 2.25, alignContent: 'start' }}>
      <Section label={t('scheduledReport')}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' },
            gap: 1,
          }}
        >
          {REPORT_TYPES.map((item) => {
            const Icon = item.icon;
            const selected = form.type === item.key;
            return (
              <ButtonBase
                key={item.key}
                aria-pressed={selected}
                onClick={() => update({ type: item.key })}
                sx={{
                  justifyContent: 'flex-start',
                  gap: 1,
                  p: 1,
                  borderRadius: '11px',
                  border: 1,
                  borderColor: selected ? 'primary.main' : 'divider',
                  bgcolor: selected ? 'action.selected' : 'transparent',
                  boxShadow: selected ? `inset 0 0 0 1px ${theme.palette.primary.main}` : 'none',
                  fontSize: 13,
                  fontWeight: 600,
                  textAlign: 'left',
                }}
              >
                <Box
                  sx={{
                    width: 26,
                    height: 26,
                    flex: 'none',
                    borderRadius: '7px',
                    display: 'grid',
                    placeItems: 'center',
                    color: item.color,
                    bgcolor: `${item.color}22`,
                  }}
                >
                  <Icon sx={{ fontSize: 16 }} />
                </Box>
                {t(item.label)}
              </ButtonBase>
            );
          })}
        </Box>
      </Section>

      {form.type === 'events' && (
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <SelectField
            multiple
            fullWidth
            label={t('scheduledEventTypes')}
            placeholder={t('eventAll')}
            data={eventTypeList}
            value={form.types}
            onChange={(event) => update({ types: event.target.value })}
          />
          {form.types.includes('alarm') && (
            <SelectField
              multiple
              fullWidth
              label={t('scheduledAlarms')}
              data={alarms}
              value={form.alarms}
              onChange={(event) => update({ alarms: event.target.value })}
            />
          )}
        </Box>
      )}

      {form.type === 'summary' && (
        <FormControlLabel
          control={
            <Checkbox
              checked={form.daily}
              onChange={(event) => update({ daily: event.target.checked })}
            />
          }
          label={t('scheduledDailySummary')}
        />
      )}

      <TextField
        label={t('scheduledName')}
        value={form.description}
        onChange={(event) => update({ description: event.target.value })}
        fullWidth
        required
      />

      <Section label={t('scheduledDevices')}>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <SelectField
            multiple
            fullWidth
            label={t('deviceTitle')}
            placeholder={!form.groupIds.length ? t('scheduledAllVehicles') : null}
            data={deviceList}
            value={form.deviceIds}
            onChange={(event) => update({ deviceIds: event.target.value })}
          />
          <SelectField
            multiple
            fullWidth
            label={t('settingsGroups')}
            data={groupList}
            value={form.groupIds}
            onChange={(event) => update({ groupIds: event.target.value })}
          />
        </Box>
      </Section>

      <Section label={t('scheduledFrequency')}>
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            color="primary"
            value={form.frequency}
            onChange={(_, value) => {
              if (value) {
                update({
                  frequency: value,
                  days: value === 'weekly' ? [1] : [1, 2, 3, 4, 5],
                  range: defaultRange(value),
                });
              }
            }}
            sx={{ width: 'max-content' }}
          >
            <ToggleButton value="daily">{t('scheduledDaily')}</ToggleButton>
            <ToggleButton value="weekly">{t('scheduledWeekly')}</ToggleButton>
            <ToggleButton value="monthly">{t('scheduledMonthly')}</ToggleButton>
          </ToggleButtonGroup>
          {form.frequency !== 'monthly' && (
            <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
              {dayLetters.map((letter, index) => {
                const day = index + 1;
                const selected = form.days.includes(day);
                return (
                  <ButtonBase
                    key={day}
                    aria-pressed={selected}
                    aria-label={dayNames[index]}
                    onClick={() =>
                      update({
                        days: selected
                          ? form.days.filter((item) => item !== day)
                          : [...form.days, day].sort(),
                      })
                    }
                    sx={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      border: 1,
                      borderColor: selected ? 'primary.main' : 'divider',
                      bgcolor: selected ? 'primary.main' : 'transparent',
                      color: selected ? 'primary.contrastText' : 'text.secondary',
                      fontSize: 12.5,
                      fontWeight: 700,
                    }}
                  >
                    {letter}
                  </ButtonBase>
                );
              })}
            </Box>
          )}
          <Box
            sx={{
              display: 'grid',
              gap: 1.5,
              gridTemplateColumns: {
                xs: '1fr',
                sm: form.frequency === 'monthly' ? '1fr 1fr 1fr' : '1fr 1fr',
              },
            }}
          >
            {form.frequency === 'monthly' && (
              <TextField
                label={t('scheduledMonthDay')}
                type="number"
                value={form.monthDay}
                onChange={(event) =>
                  update({
                    monthDay: Math.max(1, Math.min(31, Number(event.target.value) || 1)),
                  })
                }
                slotProps={{ htmlInput: { min: 1, max: 31 } }}
              />
            )}
            <TextField
              label={t('scheduledTime')}
              type="time"
              value={form.time}
              onChange={(event) => update({ time: event.target.value })}
            />
            <FormControl fullWidth>
              <InputLabel>{t('scheduledRange')}</InputLabel>
              <Select
                label={t('scheduledRange')}
                value={form.range}
                onChange={(event) => update({ range: event.target.value })}
              >
                {RANGES.map((range) => (
                  <MenuItem key={range} value={range}>
                    {t(rangeLabel(range))}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              fontSize: 13,
              color: 'text.secondary',
              bgcolor: 'action.hover',
              border: 1,
              borderColor: 'divider',
              borderRadius: '10px',
              px: 1.5,
              py: 1,
            }}
          >
            <ScheduleIcon sx={{ fontSize: 18, color: 'primary.main' }} />
            {summaryText}
          </Box>
        </Box>
      </Section>

      <Section label={t('scheduledRecipients')}>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <SelectField
            multiple
            fullWidth
            label={t('scheduledUsers')}
            endpoint="/api/users"
            value={form.userIds}
            onChange={(event) => update({ userIds: event.target.value })}
          />
          <Autocomplete
            multiple
            freeSolo
            options={[]}
            value={form.emails}
            inputValue={emailInput}
            onInputChange={(_, value, reason) => {
              if (reason === 'input' && /[,;\s]$/.test(value)) {
                addEmail(value);
              } else {
                setEmailInput(value);
              }
            }}
            onChange={(_, value) => update({ emails: value.filter(isEmail) })}
            onBlur={() => emailInput && addEmail(emailInput)}
            renderValue={(value, getItemProps) =>
              value.map((option, index) => {
                const { key, ...itemProps } = getItemProps({ index });
                return <Chip key={key} size="small" label={option} {...itemProps} />;
              })
            }
            renderInput={(params) => (
              <TextField {...params} label={t('scheduledEmails')} type="email" />
            )}
          />
        </Box>
      </Section>

      <Section label={t('scheduledFormat')}>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <FormControlLabel
            control={
              <Checkbox
                checked={form.xlsx}
                onChange={(event) => update({ xlsx: event.target.checked })}
              />
            }
            label={t('scheduledExcel')}
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={form.link}
                onChange={(event) => update({ link: event.target.checked })}
              />
            }
            label={t('scheduledLink')}
          />
        </Box>
      </Section>
    </Box>
  );

  const preview = (
    <Box sx={{ display: 'grid', gap: 1.25, alignContent: 'start' }}>
      <Typography sx={sectionLabel}>{t('scheduledPreview')}</Typography>
      <Box
        sx={{
          bgcolor: '#fff',
          color: '#0f172a',
          borderRadius: '12px',
          boxShadow: '0 1px 2px rgba(15,23,42,.06), 0 4px 14px rgba(15,23,42,.06)',
          overflow: 'hidden',
          fontSize: 13,
        }}
      >
        <Box sx={{ px: 1.75, py: 1.25, borderBottom: '1px solid #e6ebf1' }}>
          <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
            {`${t('scheduledReportOf')} ${typeLabel} · ${form.description || '—'} · ${period[0].format('DD/MM/YYYY')}`}
          </Typography>
        </Box>
        <Box sx={{ bgcolor: '#00a844', color: '#fff', px: 1.75, py: 1.5, fontWeight: 800 }}>
          EliteTrack
        </Box>
        <Box sx={{ p: 1.75, display: 'grid', gap: 1.25 }}>
          <span>
            {`${t('scheduledHello')} `}
            <b>{user?.name}</b>
            {`, ${t('scheduledMailIntro')}`}
          </span>
          <Box
            component="dl"
            sx={{
              m: 0,
              display: 'grid',
              gridTemplateColumns: '90px 1fr',
              gap: '4px 10px',
              fontSize: 12.5,
              '& dt': { color: '#64748b' },
              '& dd': { m: 0, fontWeight: 600 },
            }}
          >
            <dt>{t('scheduledReport')}</dt>
            <dd>{typeLabel}</dd>
            <dt>{t('scheduledPeriod')}</dt>
            <dd>{periodText}</dd>
            <dt>{t('scheduledVehicles')}</dt>
            <dd>{vehiclesText}</dd>
          </Box>
          {form.xlsx && (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.25,
                border: '1px solid #e6ebf1',
                borderRadius: '10px',
                px: 1.25,
                py: 1,
              }}
            >
              <Box
                sx={{
                  width: 30,
                  height: 30,
                  borderRadius: '7px',
                  bgcolor: '#16a34a',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 10,
                  fontWeight: 800,
                }}
              >
                XLS
              </Box>
              <b>{fileName}</b>
            </Box>
          )}
          {form.link && (
            <Box
              sx={{
                justifySelf: 'start',
                bgcolor: '#00a844',
                color: '#fff',
                borderRadius: '9px',
                px: 1.75,
                py: 1,
                fontWeight: 700,
                fontSize: 12.5,
              }}
            >
              {t('scheduledViewIn')}
            </Box>
          )}
        </Box>
        <Box
          sx={{
            px: 1.75,
            py: 1.25,
            borderTop: '1px solid #e6ebf1',
            color: '#94a3b8',
            fontSize: 11,
          }}
        >
          {`${t('scheduledOwner')} ${user?.name}`}
        </Box>
      </Box>
    </Box>
  );

  return (
    <Dialog open={open} onClose={onClose} fullScreen={phone} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1 }}>
        <Box sx={{ flex: 1, fontWeight: 700 }}>
          {t(form.id ? 'scheduledEdit' : 'scheduledCreate')}
        </Box>
        <IconButton onClick={onClose} aria-label={t('sharedHide')}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1fr 340px' },
            minHeight: '100%',
          }}
        >
          <Box sx={{ p: 2.25 }}>{formContent}</Box>
          <Box
            sx={{
              p: 2,
              bgcolor: 'action.hover',
              borderLeft: { md: 1 },
              borderTop: { xs: 1, md: 0 },
              borderColor: { xs: 'divider', md: 'divider' },
            }}
          >
            {preview}
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 2.25, py: 1.5 }}>
        <Button
          variant="outlined"
          color="inherit"
          startIcon={<SendIcon />}
          disabled={!valid || saving}
          onClick={onTest}
        >
          {t('scheduledSendTest')}
        </Button>
        <Button variant="contained" disableElevation disabled={!valid || saving} onClick={onSave}>
          {t('sharedSave')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ScheduledReportDialog;

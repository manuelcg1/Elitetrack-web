import { useState } from 'react';
import {
  Button,
  Checkbox,
  FormControl,
  InputLabel,
  ListItemText,
  Menu,
  MenuItem,
  Select,
} from '@mui/material';
import ViewColumnOutlinedIcon from '@mui/icons-material/ViewColumnOutlined';
import { useTranslation } from '../../common/components/LocalizationProvider';
import useReportStyles from '../common/useReportStyles';

export const reportActionButtonSx = {
  height: 34,
  px: 1.25,
  borderRadius: '9px',
  fontSize: 12.5,
  fontWeight: 700,
  textTransform: 'none',
  whiteSpace: 'nowrap',
  color: 'text.secondary',
  borderColor: 'divider',
  '&:hover': { color: 'text.primary', borderColor: 'divider' },
  // En el celular solo se ve el ícono.
  minWidth: { xs: 34, sm: 64 },
  '& .MuiButton-startIcon': { mr: { xs: 0, sm: 1 }, ml: { xs: 0, sm: -0.5 } },
  '& .report-action-label': { display: { xs: 'none', sm: 'inline' } },
};

// Columnas visibles. variant="button": botón compacto para la cabecera de ReportTableCard.
const ColumnSelect = ({ columns, setColumns, columnsArray, rawValues, disabled, variant }) => {
  const { classes } = useReportStyles();
  const t = useTranslation();
  const [anchor, setAnchor] = useState(null);

  if (variant === 'button') {
    const toggle = (key) =>
      setColumns(columns.includes(key) ? columns.filter((it) => it !== key) : [...columns, key]);
    return (
      <>
        <Button
          variant="outlined"
          size="small"
          color="inherit"
          disabled={disabled}
          startIcon={<ViewColumnOutlinedIcon />}
          aria-haspopup="menu"
          aria-expanded={Boolean(anchor)}
          onClick={(event) => setAnchor(event.currentTarget)}
          sx={reportActionButtonSx}
        >
          <span className="report-action-label">{`${t('sharedColumns')} · ${columns.length}`}</span>
        </Button>
        <Menu
          open={Boolean(anchor)}
          anchorEl={anchor}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { maxHeight: 420 } } }}
        >
          {columnsArray.map(([key, string]) => (
            <MenuItem key={key} dense onClick={() => toggle(key)}>
              <Checkbox size="small" checked={columns.includes(key)} sx={{ p: 0, mr: 1 }} />
              <ListItemText>{rawValues ? string : t(string)}</ListItemText>
            </MenuItem>
          ))}
        </Menu>
      </>
    );
  }

  return (
    <div className={classes.filterColumns}>
      <FormControl fullWidth size="small">
        <InputLabel>{t('sharedColumns')}</InputLabel>
        <Select
          size="small"
          label={t('sharedColumns')}
          value={columns}
          onChange={(e) => setColumns(e.target.value)}
          multiple
          disabled={disabled}
        >
          {columnsArray.map(([key, string]) => (
            <MenuItem key={key} value={key}>
              {rawValues ? string : t(string)}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    </div>
  );
};

export default ColumnSelect;

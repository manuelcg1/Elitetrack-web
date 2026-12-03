import { Box, Button, CircularProgress, Paper } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';

const controlHeight = 40;

// Barra de filtros: los campos van como hijos y la consulta se hace solo al pulsar «Mostrar».
// columns: cantidad de campos en escritorio. pending resalta «Mostrar» si hay cambios sin consultar.
const FilterBar = ({
  children,
  columns = 4,
  onShow,
  onClear,
  loading = false,
  pending = false,
  showLabel = 'Mostrar',
  clearLabel = 'Limpiar',
  sx,
}) => (
  <Paper
    elevation={0}
    sx={{
      p: 1.75,
      borderRadius: '12px',
      border: '1px solid',
      borderColor: 'divider',
      display: 'grid',
      gap: 1.25,
      alignItems: 'center',
      gridTemplateColumns: {
        xs: '1fr',
        sm: 'repeat(2, minmax(0, 1fr))',
        lg: `repeat(${columns}, minmax(0, 1fr)) auto`,
      },
      '& .MuiFormControl-root': { minWidth: 0 },
      '& .MuiOutlinedInput-root': { height: controlHeight, fontSize: 13.5 },
      '& .MuiAutocomplete-inputRoot': {
        height: `${controlHeight}px !important`,
        flexWrap: 'nowrap',
        py: '0 !important',
      },
      ...sx,
    }}
  >
    {children}
    <Box
      sx={{
        display: 'flex',
        gap: 1,
        justifyContent: 'flex-end',
        gridColumn: { xs: '1 / -1', lg: 'auto' },
      }}
    >
      {onClear && (
        <Button
          color="inherit"
          onClick={onClear}
          disabled={loading}
          sx={{ color: 'text.secondary' }}
        >
          {clearLabel}
        </Button>
      )}
      <Button
        variant={pending ? 'contained' : 'outlined'}
        disableElevation
        onClick={onShow}
        disabled={loading}
        startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <SearchIcon />}
        sx={{ height: controlHeight, px: 2, fontWeight: 700, whiteSpace: 'nowrap' }}
      >
        {showLabel}
      </Button>
    </Box>
  </Paper>
);

export default FilterBar;

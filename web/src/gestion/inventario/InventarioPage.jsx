import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Badge,
  Box,
  ButtonBase,
  CircularProgress,
  Fab,
  FormControlLabel,
  InputAdornment,
  MenuItem,
  Snackbar,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import VerifiedIcon from '@mui/icons-material/Verified';
import HourglassIcon from '@mui/icons-material/HourglassEmpty';
import BuildIcon from '@mui/icons-material/BuildOutlined';
import PageLayout from '../../common/components/PageLayout';
import useCompactTableStyles from '../../common/theme/compactTableStyles';
import GestionMenu from '../GestionMenu';
import { gestionFetch, obtenerYo, query } from './gestionApi';
import { ESTADOS, EstadoChip } from './estados';
import EquipoPanel from './EquipoPanel';
import IngresoDialog from './IngresoDialog';

const ET = { green: '#00E65B' };

const TARJETAS = [
  { clave: 'instalados', titulo: 'Instalados', filtro: { estado: 'INSTALADO' }, color: '#00B848' },
  { clave: 'en_almacen', titulo: 'En almacén', filtro: { estado: 'ALMACEN' } },
  { clave: 'en_custodia', titulo: 'En custodia', filtro: { estado: 'CUSTODIA' }, color: '#CC9200' },
  {
    clave: 'en_revision',
    titulo: 'En revisión',
    filtro: { estado: 'EN_REVISION' },
    color: '#1565C0',
  },
  {
    clave: 'pendientes_verificacion',
    titulo: 'Por verificar',
    filtro: { verificacion: 'PENDIENTE' },
    color: '#CC9200',
  },
  {
    clave: 'por_regularizar',
    titulo: 'Por regularizar',
    filtro: { porRegularizar: true },
    color: '#CC9200',
  },
  { clave: 'sin_reportar_24h', titulo: 'Sin reportar >24 h', filtro: null, color: '#CC2640' },
  { clave: 'de_baja', titulo: 'De baja', filtro: { estado: 'BAJA' }, color: '#8A9099' },
];

const FILTROS_VACIOS = {
  q: '',
  estado: '',
  propietario: '',
  verificacion: '',
  porRegularizar: false,
  sinSim: false,
};

const Tarjeta = ({ titulo, valor, color, activa, onClick }) => (
  <ButtonBase
    onClick={onClick}
    disabled={!onClick}
    sx={{
      display: 'block',
      textAlign: 'left',
      p: 1.5,
      borderRadius: 1,
      border: '1px solid',
      borderColor: activa ? 'primary.main' : 'divider',
      bgcolor: 'background.paper',
      minWidth: 0,
    }}
  >
    <Typography variant="caption" color="text.secondary" noWrap component="div">
      {titulo}
    </Typography>
    <Typography variant="h5" sx={{ fontWeight: 700, color: valor ? color : 'text.disabled' }}>
      {valor ?? '—'}
    </Typography>
  </ButtonBase>
);

/**
 * Inventario GPS (módulo de gestión). Lee y registra todo a través de /gestion/api:
 * los estados solo cambian con movimientos, y la API aplica las reglas.
 */
const InventarioPage = () => {
  const { classes: tableClasses } = useCompactTableStyles();
  const [params, setParams] = useSearchParams();
  const [yo, setYo] = useState(null);
  const [resumen, setResumen] = useState(null);
  // ?sin_sim=1 llega desde Líneas SIM: GPS instalados que aún no tienen SIM
  const [filtros, setFiltros] = useState(() =>
    params.get('sin_sim')
      ? { ...FILTROS_VACIOS, estado: 'INSTALADO', sinSim: true }
      : FILTROS_VACIOS,
  );
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const [datos, setDatos] = useState({ total: 0, items: [] });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [ingresoAbierto, setIngresoAbierto] = useState(false);
  const [aviso, setAviso] = useState(null);

  const equipoId = params.get('equipo') ? Number(params.get('equipo')) : null;
  const abrirEquipo = (id) => setParams(id ? { equipo: String(id) } : {}, { replace: true });
  const avisar = (mensaje, severidad = 'success') => setAviso({ mensaje, severidad });

  useEffect(() => {
    obtenerYo()
      .then(setYo)
      .catch((e) => setError(e.message));
  }, []);

  // La búsqueda espera a que el usuario deje de escribir
  useEffect(() => {
    const t = setTimeout(() => {
      setFiltros((f) => ({ ...f, q: busqueda.trim() }));
      setPagina(0);
    }, 300);
    return () => clearTimeout(t);
  }, [busqueda]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [lista, numeros] = await Promise.all([
        gestionFetch(
          `/equipos${query({
            q: filtros.q,
            estado: filtros.estado,
            propietario: filtros.propietario,
            verificacion: filtros.verificacion,
            por_regularizar: filtros.porRegularizar ? 'true' : undefined,
            sin_sim: filtros.sinSim ? 'true' : undefined,
            limite: porPagina,
            desde: pagina * porPagina,
          })}`,
        ),
        gestionFetch('/equipos/resumen'),
      ]);
      setDatos(lista);
      setResumen(numeros);
    } catch (e) {
      setError(
        e.status === 401 ? 'Su sesión venció: vuelva a ingresar a la plataforma.' : e.message,
      );
    } finally {
      setCargando(false);
    }
  }, [filtros, pagina, porPagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const aplicarTarjeta = (filtro) => {
    setBusqueda('');
    setFiltros({ ...FILTROS_VACIOS, ...filtro });
    setPagina(0);
  };
  const tarjetaActiva = (filtro) =>
    filtro &&
    Object.entries(filtro).every(([k, v]) => filtros[k] === v) &&
    Object.keys(FILTROS_VACIOS)
      .filter((k) => !(k in filtro) && k !== 'q')
      .every((k) => !filtros[k]);

  const cambiarFiltro = (campo) => (e) => {
    setFiltros((f) => ({
      ...f,
      [campo]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
    }));
    setPagina(0);
  };

  return (
    <PageLayout menu={<GestionMenu />} breadcrumbs={['Gestión', 'Inventario GPS']}>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {/* Tarjetas de resumen: un clic filtra la tabla */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'repeat(2, 1fr)',
              sm: 'repeat(4, 1fr)',
              lg: 'repeat(8, 1fr)',
            },
            gap: 1.5,
            p: 2,
            pb: 0,
          }}
        >
          {TARJETAS.map((t) => (
            <Tarjeta
              key={t.clave}
              titulo={t.titulo}
              valor={resumen?.[t.clave]}
              color={t.color || 'text.primary'}
              activa={tarjetaActiva(t.filtro)}
              onClick={t.filtro ? () => aplicarTarjeta(t.filtro) : null}
            />
          ))}
        </Box>

        {/* Filtros */}
        <Box
          sx={{
            display: 'flex',
            gap: 1.5,
            p: 2,
            borderBottom: '1px solid',
            borderColor: 'divider',
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <TextField
            size="small"
            placeholder="IMEI, placa, cliente o ICCID"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            sx={{ minWidth: 260 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <TextField
            select
            size="small"
            label="Estado"
            value={filtros.estado}
            onChange={cambiarFiltro('estado')}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">Todos</MenuItem>
            {Object.entries(ESTADOS).map(([valor, meta]) => (
              <MenuItem key={valor} value={valor}>
                {meta.label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Propietario"
            value={filtros.propietario}
            onChange={cambiarFiltro('propietario')}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">Todos</MenuItem>
            <MenuItem value="ELITETRACK">EliteTrack</MenuItem>
            <MenuItem value="CLIENTE">GPS del cliente</MenuItem>
          </TextField>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={filtros.porRegularizar}
                onChange={cambiarFiltro('porRegularizar')}
              />
            }
            label={<Typography variant="body2">Solo por regularizar</Typography>}
          />
          <FormControlLabel
            control={
              <Switch size="small" checked={filtros.sinSim} onChange={cambiarFiltro('sinSim')} />
            }
            label={<Typography variant="body2">Sin SIM</Typography>}
          />
          <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto' }}>
            {datos.total} equipo{datos.total === 1 ? '' : 's'}
          </Typography>
        </Box>

        {/* Tabla */}
        <Box sx={{ flex: 1, overflowY: 'auto' }}>
          {error && (
            <Alert severity="error" sx={{ m: 2 }}>
              {error}
            </Alert>
          )}
          {cargando && !datos.items.length && (
            <Box sx={{ display: 'flex', justifyContent: 'center', pt: 4 }}>
              <CircularProgress size={32} />
            </Box>
          )}
          {!cargando && !error && datos.items.length === 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', pt: 6 }}>
              No hay equipos con estos filtros
            </Typography>
          )}
          {datos.items.length > 0 && (
            <Table size="small" stickyHeader className={tableClasses.table}>
              <TableHead>
                <TableRow>
                  <TableCell>IMEI</TableCell>
                  <TableCell>Modelo</TableCell>
                  <TableCell>Estado</TableCell>
                  <TableCell>Placa</TableCell>
                  <TableCell>Cliente</TableCell>
                  <TableCell>SIM</TableCell>
                  <TableCell align="center">Verificación</TableCell>
                  <TableCell align="center">Atenciones</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {datos.items.map((e) => (
                  <TableRow
                    key={e.id}
                    hover
                    selected={e.id === equipoId}
                    onClick={() => abrirEquipo(e.id)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell sx={{ fontWeight: 600, fontFamily: 'monospace' }}>
                      {e.imei}
                    </TableCell>
                    <TableCell>{e.modelo || (e.por_regularizar ? 'Por definir' : '—')}</TableCell>
                    <TableCell>
                      <EstadoChip estado={e.estado} />
                    </TableCell>
                    <TableCell>{e.placa || '—'}</TableCell>
                    <TableCell>
                      {e.cliente || (e.tecnico_custodia ? `Técnico: ${e.tecnico_custodia}` : '—')}
                    </TableCell>
                    <TableCell>{e.sim_numero || e.sim_iccid || '—'}</TableCell>
                    <TableCell align="center">
                      {e.verificacion === 'VERIFICADA' && (
                        <Tooltip title="Instalación verificada">
                          <VerifiedIcon fontSize="small" sx={{ color: '#00B848' }} />
                        </Tooltip>
                      )}
                      {e.verificacion === 'PENDIENTE' && (
                        <Tooltip title="Esperando la primera trama completa">
                          <HourglassIcon fontSize="small" sx={{ color: '#CC9200' }} />
                        </Tooltip>
                      )}
                    </TableCell>
                    <TableCell align="center">
                      {e.atenciones_abiertas > 0 && (
                        <Badge badgeContent={e.atenciones_abiertas} color="warning">
                          <BuildIcon fontSize="small" color="action" />
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Box>

        <TablePagination
          component="div"
          count={datos.total}
          page={pagina}
          onPageChange={(_, p) => setPagina(p)}
          rowsPerPage={porPagina}
          onRowsPerPageChange={(e) => {
            setPorPagina(Number(e.target.value));
            setPagina(0);
          }}
          rowsPerPageOptions={[25, 50, 100, 200]}
          labelRowsPerPage="Filas"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
          sx={{ borderTop: '1px solid', borderColor: 'divider' }}
        />

        {yo?.puede_escribir && (
          <Tooltip title="Ingresar equipo al almacén">
            <Fab
              size="medium"
              onClick={() => setIngresoAbierto(true)}
              sx={{
                position: 'fixed',
                bottom: 72,
                right: 32,
                background: `linear-gradient(135deg, ${ET.green} 0%, #00B848 100%)`,
                color: '#212529',
                '&:hover': { background: `linear-gradient(135deg, #1AFF70 0%, ${ET.green} 100%)` },
              }}
            >
              <AddIcon />
            </Fab>
          </Tooltip>
        )}
      </Box>

      <EquipoPanel
        equipoId={equipoId}
        yo={yo}
        onClose={() => abrirEquipo(null)}
        onCambio={cargar}
        avisar={avisar}
      />
      <IngresoDialog
        open={ingresoAbierto}
        onClose={() => setIngresoAbierto(false)}
        onHecho={(equipo) => {
          setIngresoAbierto(false);
          avisar(`Equipo ${equipo.imei} ingresado al almacén`);
          cargar();
          abrirEquipo(equipo.id);
        }}
      />
      <Snackbar
        open={Boolean(aviso)}
        autoHideDuration={5000}
        onClose={() => setAviso(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {aviso ? (
          <Alert severity={aviso.severidad} onClose={() => setAviso(null)} variant="filled">
            {aviso.mensaje}
          </Alert>
        ) : undefined}
      </Snackbar>
    </PageLayout>
  );
};

export default InventarioPage;

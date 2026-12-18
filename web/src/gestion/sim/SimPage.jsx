import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  ButtonBase,
  CircularProgress,
  Fab,
  InputAdornment,
  Link,
  MenuItem,
  Snackbar,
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
import PageLayout from '../../common/components/PageLayout';
import useCompactTableStyles from '../../common/theme/compactTableStyles';
import GestionMenu from '../GestionMenu';
import { gestionFetch, obtenerYo, query } from '../inventario/gestionApi';
import { ESTADOS_SIM, SimChip } from './estadosSim';
import SimPanel from './SimPanel';
import SimFormDialog from './SimFormDialog';

const TARJETAS = [
  { clave: 'activos', titulo: 'Activos', estado: 'ACTIVO', color: '#00B848' },
  { clave: 'en_almacen', titulo: 'En almacén', estado: 'ALMACEN' },
  { clave: 'suspendidos', titulo: 'Suspendidos', estado: 'SUSPENDIDO', color: '#CC9200' },
  { clave: 'de_baja', titulo: 'De baja', estado: 'BAJA', color: '#8A9099' },
  {
    clave: 'instalados_sin_sim',
    titulo: 'GPS instalados sin SIM',
    color: '#CC2640',
    inventario: true,
  },
];

const Tarjeta = ({ titulo, valor, color, activa, onClick }) => (
  <ButtonBase
    onClick={onClick}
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

/** Líneas SIM (módulo de gestión): inventario de chips con su ciclo y el equipo donde están. */
const SimPage = () => {
  const navigate = useNavigate();
  const { classes: tableClasses } = useCompactTableStyles();
  const [params, setParams] = useSearchParams();
  const [yo, setYo] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [estado, setEstado] = useState('');
  const [operador, setOperador] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const [datos, setDatos] = useState({ total: 0, items: [] });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [ingresoAbierto, setIngresoAbierto] = useState(false);
  const [aviso, setAviso] = useState(null);

  const simId = params.get('sim') ? Number(params.get('sim')) : null;
  const abrirSim = (id) => setParams(id ? { sim: String(id) } : {});
  const avisar = (mensaje, severidad = 'success') => setAviso({ mensaje, severidad });

  useEffect(() => {
    obtenerYo()
      .then(setYo)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(busqueda.trim());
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
          `/sims${query({ q, estado, operador, limite: porPagina, desde: pagina * porPagina })}`,
        ),
        gestionFetch('/sims/resumen'),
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
  }, [q, estado, operador, pagina, porPagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const clicTarjeta = (t) => {
    if (t.inventario) {
      // Los GPS sin SIM se ven en el inventario: ahí se les asigna uno
      navigate('/gestion/inventario?sin_sim=1');
      return;
    }
    setEstado(estado === t.estado ? '' : t.estado);
    setPagina(0);
  };

  return (
    <PageLayout menu={<GestionMenu />} breadcrumbs={['Gestión', 'Líneas SIM']}>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(5, 1fr)' },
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
              activa={Boolean(t.estado) && estado === t.estado}
              onClick={() => clicTarjeta(t)}
            />
          ))}
        </Box>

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
            placeholder="Número, ICCID, IMEI o placa"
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
            value={estado}
            onChange={(e) => {
              setEstado(e.target.value);
              setPagina(0);
            }}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">Todos</MenuItem>
            {Object.entries(ESTADOS_SIM).map(([valor, meta]) => (
              <MenuItem key={valor} value={valor}>
                {meta.label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Operador"
            value={operador}
            onChange={(e) => {
              setOperador(e.target.value);
              setPagina(0);
            }}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">Todos</MenuItem>
            {(resumen?.operadores || []).map((o) => (
              <MenuItem key={o} value={o}>
                {o}
              </MenuItem>
            ))}
          </TextField>
          <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto' }}>
            {datos.total} línea{datos.total === 1 ? '' : 's'}
          </Typography>
        </Box>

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
              {q || estado || operador
                ? 'No hay líneas con estos filtros'
                : 'Aún no hay líneas SIM registradas. Use el botón + para ingresar la primera.'}
            </Typography>
          )}
          {datos.items.length > 0 && (
            <Table size="small" stickyHeader className={tableClasses.table}>
              <TableHead>
                <TableRow>
                  <TableCell>Número</TableCell>
                  <TableCell>ICCID</TableCell>
                  <TableCell>Operador</TableCell>
                  <TableCell>Plan</TableCell>
                  <TableCell>Estado</TableCell>
                  <TableCell>Equipo</TableCell>
                  <TableCell>Placa</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {datos.items.map((s) => (
                  <TableRow
                    key={s.id}
                    hover
                    selected={s.id === simId}
                    onClick={() => abrirSim(s.id)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell sx={{ fontWeight: 600 }}>{s.numero || '—'}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace' }}>{s.iccid}</TableCell>
                    <TableCell>{s.operador}</TableCell>
                    <TableCell>{s.plan || '—'}</TableCell>
                    <TableCell>
                      <SimChip estado={s.estado} />
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace' }}>
                      {s.equipo_id ? (
                        <Link
                          component="button"
                          variant="body2"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            navigate(`/gestion/inventario?equipo=${s.equipo_id}`);
                          }}
                        >
                          {s.equipo_imei}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell>{s.placa || '—'}</TableCell>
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
          <Tooltip title="Ingresar SIM al almacén">
            <Fab
              size="medium"
              onClick={() => setIngresoAbierto(true)}
              sx={{
                position: 'fixed',
                bottom: 72,
                right: 32,
                background: 'linear-gradient(135deg, #00E65B 0%, #00B848 100%)',
                color: '#212529',
                '&:hover': { background: 'linear-gradient(135deg, #1AFF70 0%, #00E65B 100%)' },
              }}
            >
              <AddIcon />
            </Fab>
          </Tooltip>
        )}
      </Box>

      <SimPanel
        simId={simId}
        yo={yo}
        onClose={() => abrirSim(null)}
        onCambio={cargar}
        avisar={avisar}
      />
      <SimFormDialog
        open={ingresoAbierto}
        onClose={() => setIngresoAbierto(false)}
        onHecho={(sim) => {
          setIngresoAbierto(false);
          avisar(`SIM ${sim.numero} ingresado al almacén`);
          cargar();
          abrirSim(sim.id);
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

export default SimPage;

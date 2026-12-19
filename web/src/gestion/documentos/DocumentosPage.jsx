import { useCallback, useEffect, useState } from 'react';
import dayjs from 'dayjs';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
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
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import UploadIcon from '@mui/icons-material/Upload';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import PageLayout from '../../common/components/PageLayout';
import useCompactTableStyles from '../../common/theme/compactTableStyles';
import GestionMenu from '../GestionMenu';
import { gestionFetch, obtenerYo, query } from '../inventario/gestionApi';
import { SITUACIONES, SituacionChip, etiquetaArchivo, urlArchivo } from './situacion';
import SubirDocumentoDialog from './SubirDocumentoDialog';
import HistorialPanel from './HistorialPanel';
import TiposDocumentoDialog from './TiposDocumentoDialog';

const TARJETAS = [
  {
    clave: 'vencidos',
    titulo: 'Vencidos',
    situacion: 'VENCIDO',
    color: '#B91C1C',
    borde: '#FECACA',
  },
  {
    clave: 'por_vencer',
    titulo: 'Por vencer',
    situacion: 'POR_VENCER',
    color: '#C2410C',
    borde: '#FED7AA',
  },
  { clave: 'faltantes', titulo: 'Faltan cargar', situacion: 'FALTA', color: '#475569' },
  { clave: 'vigentes', titulo: 'Vigentes', situacion: 'VIGENTE', color: '#15803D' },
  { clave: 'vehiculos_sin_documentos', titulo: 'Placas sin documentos', color: '#475569' },
];

const Tarjeta = ({ titulo, valor, color, borde, activa, onClick }) => (
  <ButtonBase
    onClick={onClick}
    disabled={!onClick}
    sx={{
      display: 'block',
      textAlign: 'left',
      p: 1.5,
      borderRadius: 1,
      border: '1px solid',
      borderColor: activa ? 'primary.main' : valor && borde ? borde : 'divider',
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
 * Control documentario de vehículos. Muestra el documento vigente de cada tipo con su
 * situación, y lo que falta cargar. Un usuario de cliente solo ve sus placas.
 */
const DocumentosPage = () => {
  const { classes: tableClasses } = useCompactTableStyles();
  const [yo, setYo] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [tipos, setTipos] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [situacion, setSituacion] = useState('');
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const [datos, setDatos] = useState({ total: 0, items: [] });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [subir, setSubir] = useState(null); // {vehiculo?, tipo?, renovar?}
  const [vehiculo, setVehiculo] = useState(null); // historial abierto
  const [configAbierta, setConfigAbierta] = useState(false);
  const [aviso, setAviso] = useState(null);

  const avisar = (mensaje, severidad = 'success') => setAviso({ mensaje, severidad });

  useEffect(() => {
    obtenerYo()
      .then(setYo)
      .catch((e) => setError(e.message));
    gestionFetch('/documentos/tipos')
      .then(setTipos)
      .catch(() => {});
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
          `/documentos${query({ q, tipo, situacion, limite: porPagina, desde: pagina * porPagina })}`,
        ),
        gestionFetch('/documentos/resumen'),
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
  }, [q, tipo, situacion, pagina, porPagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const verCliente = yo && !yo.es_cliente;
  const filaVehiculo = (d) => ({ id: d.vehiculo_id, placa: d.placa, cliente: d.cliente });

  return (
    <PageLayout menu={<GestionMenu />} breadcrumbs={['Gestión', 'Documentos']}>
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
              color={t.color}
              borde={t.borde}
              activa={Boolean(t.situacion) && situacion === t.situacion}
              onClick={
                t.situacion
                  ? () => {
                      setSituacion(situacion === t.situacion ? '' : t.situacion);
                      setPagina(0);
                    }
                  : null
              }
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
            placeholder={verCliente ? 'Placa, cliente o número' : 'Placa o número'}
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            sx={{ minWidth: 240 }}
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
            label="Documento"
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value);
              setPagina(0);
            }}
            sx={{ minWidth: 190 }}
          >
            <MenuItem value="">Todos</MenuItem>
            {tipos.map((t) => (
              <MenuItem key={t.codigo} value={t.codigo}>
                {t.nombre}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Situación"
            value={situacion}
            onChange={(e) => {
              setSituacion(e.target.value);
              setPagina(0);
            }}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">Todas</MenuItem>
            {['VENCIDO', 'POR_VENCER', 'FALTA', 'VIGENTE'].map((s) => (
              <MenuItem key={s} value={s}>
                {SITUACIONES[s].label}
              </MenuItem>
            ))}
          </TextField>
          <Box sx={{ ml: 'auto', display: 'flex', gap: 1, alignItems: 'center' }}>
            {yo?.es_admin && (
              <Button
                size="small"
                startIcon={<SettingsIcon />}
                onClick={() => setConfigAbierta(true)}
              >
                Configurar
              </Button>
            )}
            {yo?.puede_subir_documentos && (
              <Button variant="contained" startIcon={<UploadIcon />} onClick={() => setSubir({})}>
                Subir documento
              </Button>
            )}
          </Box>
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
              {q || tipo || situacion
                ? 'No hay documentos con estos filtros'
                : 'Todavía no hay documentos. Use «Subir documento» para cargar el primero.'}
            </Typography>
          )}
          {datos.items.length > 0 && (
            <Table size="small" stickyHeader className={tableClasses.table}>
              <TableHead>
                <TableRow>
                  <TableCell>Placa</TableCell>
                  {verCliente && <TableCell>Cliente</TableCell>}
                  <TableCell>Documento</TableCell>
                  <TableCell>N.º</TableCell>
                  <TableCell>Vence</TableCell>
                  <TableCell>Situación</TableCell>
                  <TableCell>Archivo</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {datos.items.map((d) => (
                  <TableRow
                    key={d.documento_id ? `d${d.documento_id}` : `f${d.vehiculo_id}-${d.tipo}`}
                    hover
                    onClick={() => setVehiculo(filaVehiculo(d))}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell sx={{ fontWeight: 600 }}>{d.placa}</TableCell>
                    {verCliente && <TableCell>{d.cliente}</TableCell>}
                    <TableCell>{d.tipo_nombre}</TableCell>
                    <TableCell>{d.numero || '—'}</TableCell>
                    <TableCell>
                      {d.vencimiento
                        ? dayjs(d.vencimiento).format('DD/MM/YYYY')
                        : d.documento_id
                          ? 'No vence'
                          : '—'}
                    </TableCell>
                    <TableCell>
                      <SituacionChip situacion={d.situacion} dias={d.dias_restantes} />
                    </TableCell>
                    <TableCell>
                      {d.documento_id ? (
                        <Link
                          href={urlArchivo(d.documento_id)}
                          target="_blank"
                          rel="noopener"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {etiquetaArchivo(d.mime)}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell align="right">
                      {yo?.puede_subir_documentos && (
                        <Button
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSubir({
                              vehiculo: filaVehiculo(d),
                              tipo: d.tipo,
                              renovar: Boolean(d.documento_id),
                            });
                          }}
                        >
                          {d.documento_id ? 'Renovar' : 'Subir'}
                        </Button>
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
      </Box>

      <SubirDocumentoDialog
        open={Boolean(subir)}
        inicial={subir}
        onClose={() => setSubir(null)}
        onHecho={(doc) => {
          setSubir(null);
          avisar(`${doc.tipo_nombre} de ${doc.placa} guardado`);
          cargar();
          if (vehiculo) setVehiculo({ ...vehiculo });
        }}
      />
      <HistorialPanel
        vehiculo={vehiculo}
        yo={yo}
        onClose={() => setVehiculo(null)}
        onCambio={cargar}
        onRenovar={(inicial) => setSubir(inicial)}
        avisar={avisar}
      />
      {yo?.es_admin && (
        <TiposDocumentoDialog
          open={configAbierta}
          onClose={() => {
            setConfigAbierta(false);
            gestionFetch('/documentos/tipos')
              .then(setTipos)
              .catch(() => {});
            cargar();
          }}
          avisar={avisar}
        />
      )}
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

export default DocumentosPage;

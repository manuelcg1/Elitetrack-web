import { useEffect, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { gestionFetch, query } from '../inventario/gestionApi';

/** Pestaña 1: catálogo de tipos (nombre, si vence, si es obligatorio, días de aviso, activo). */
const Catalogo = ({ avisar }) => {
  const [tipos, setTipos] = useState([]);
  const [nuevo, setNuevo] = useState('');
  const [error, setError] = useState(null);

  const cargar = () =>
    gestionFetch('/documentos/tipos?incluir_inactivos=true')
      .then(setTipos)
      .catch((e) => setError(e.message));

  useEffect(() => {
    cargar();
  }, []);

  const cambiar = async (codigo, cambios) => {
    setError(null);
    try {
      const r = await gestionFetch(`/documentos/tipos/${codigo}`, { method: 'PUT', body: cambios });
      setTipos((ts) => ts.map((t) => (t.codigo === codigo ? r : t)));
      avisar('Catálogo actualizado');
    } catch (e) {
      setError(e.message);
    }
  };

  const crear = async () => {
    setError(null);
    try {
      await gestionFetch('/documentos/tipos', {
        method: 'POST',
        body: { nombre: nuevo.trim(), orden: (tipos.at(-1)?.orden || 0) + 10 },
      });
      setNuevo('');
      cargar();
      avisar('Tipo de documento creado');
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Documento</TableCell>
            <TableCell align="center">Vence</TableCell>
            <TableCell align="center">Obligatorio</TableCell>
            <TableCell>Aviso (días antes)</TableCell>
            <TableCell align="center">Activo</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {tipos.map((t) => (
            <TableRow key={t.codigo} sx={{ opacity: t.activo ? 1 : 0.5 }}>
              <TableCell>{t.nombre}</TableCell>
              <TableCell align="center">
                <Checkbox
                  size="small"
                  checked={t.vence}
                  onChange={(e) => cambiar(t.codigo, { vence: e.target.checked })}
                />
              </TableCell>
              <TableCell align="center">
                <Checkbox
                  size="small"
                  checked={t.obligatorio}
                  onChange={(e) => cambiar(t.codigo, { obligatorio: e.target.checked })}
                />
              </TableCell>
              <TableCell>
                <TextField
                  size="small"
                  type="number"
                  disabled={!t.vence}
                  defaultValue={t.dias_aviso}
                  onBlur={(e) => {
                    const n = Number(e.target.value);
                    if (n !== t.dias_aviso && n >= 0 && n <= 365)
                      cambiar(t.codigo, { dias_aviso: n });
                  }}
                  sx={{ width: 90 }}
                  slotProps={{ htmlInput: { min: 0, max: 365 } }}
                />
              </TableCell>
              <TableCell align="center">
                <Switch
                  size="small"
                  checked={t.activo}
                  onChange={(e) => cambiar(t.codigo, { activo: e.target.checked })}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
        <TextField
          size="small"
          label="Nuevo tipo de documento"
          value={nuevo}
          onChange={(e) => setNuevo(e.target.value)}
          sx={{ flex: 1 }}
        />
        <Button variant="outlined" onClick={crear} disabled={nuevo.trim().length < 2}>
          Agregar
        </Button>
      </Stack>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
        Un tipo desactivado deja de pedirse y no se puede subir; sus documentos se conservan.
      </Typography>
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}
    </>
  );
};

const VALOR = { null: 'catalogo', true: 'si', false: 'no' };
const DESDE_VALOR = { catalogo: null, si: true, no: false };

/** Pestaña 2: qué se exige a un cliente en particular. */
const PorCliente = ({ avisar }) => {
  const [clientes, setClientes] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [cliente, setCliente] = useState(null);
  const [filas, setFilas] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      gestionFetch(`/clientes${query({ q: busqueda.trim() })}`)
        .then(setClientes)
        .catch(() => setClientes([]));
    }, 250);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    if (!cliente) {
      setFilas([]);
      return;
    }
    gestionFetch(`/documentos/obligatorios/${cliente.id}`)
      .then(setFilas)
      .catch((e) => setError(e.message));
  }, [cliente]);

  const ajustar = async (tipo, valor) => {
    setError(null);
    try {
      setFilas(
        await gestionFetch(`/documentos/obligatorios/${cliente.id}/${tipo}`, {
          method: 'PUT',
          body: { obligatorio: DESDE_VALOR[valor] },
        }),
      );
      avisar('Ajuste guardado');
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <>
      <Autocomplete
        options={clientes}
        value={cliente}
        onChange={(_, v) => setCliente(v)}
        inputValue={busqueda}
        onInputChange={(_, v) => setBusqueda(v)}
        filterOptions={(x) => x}
        getOptionLabel={(c) => c.razon_social}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        renderInput={(p) => <TextField {...p} label="Cliente" size="small" />}
      />
      {cliente && (
        <Table size="small" sx={{ mt: 2 }}>
          <TableHead>
            <TableRow>
              <TableCell>Documento</TableCell>
              <TableCell>Para este cliente</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filas.map((f) => (
              <TableRow key={f.tipo}>
                <TableCell>{f.nombre}</TableCell>
                <TableCell>
                  <TextField
                    select
                    size="small"
                    value={f.ajustado ? VALOR[String(f.obligatorio)] : 'catalogo'}
                    onChange={(e) => ajustar(f.tipo, e.target.value)}
                    sx={{ minWidth: 220 }}
                  >
                    <MenuItem value="catalogo">
                      Según catálogo ({f.obligatorio_catalogo ? 'obligatorio' : 'opcional'})
                    </MenuItem>
                    <MenuItem value="si">Obligatorio</MenuItem>
                    <MenuItem value="no">No se exige</MenuItem>
                  </TextField>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}
    </>
  );
};

/** Configuración de documentos (solo administradores). */
const TiposDocumentoDialog = ({ open, onClose, avisar }) => {
  const [pestana, setPestana] = useState(0);
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Configurar documentos</DialogTitle>
      <DialogContent>
        <Tabs value={pestana} onChange={(_, v) => setPestana(v)} sx={{ mb: 2 }}>
          <Tab label="Tipos de documento" />
          <Tab label="Obligatorios por cliente" />
        </Tabs>
        <Box>
          {open && (pestana === 0 ? <Catalogo avisar={avisar} /> : <PorCliente avisar={avisar} />)}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
};

export default TiposDocumentoDialog;

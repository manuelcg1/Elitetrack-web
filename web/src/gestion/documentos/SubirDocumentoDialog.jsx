import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { gestionFetch, query } from '../inventario/gestionApi';

const ACEPTA = 'application/pdf,image/jpeg,image/png,image/webp';
const MAX_MB = 10;

/**
 * Subir o renovar un documento. Si la placa ya tiene uno vigente del mismo tipo,
 * el nuevo lo reemplaza y el anterior queda en el historial.
 * `inicial` permite abrirlo con la placa y el tipo ya elegidos (botón Renovar / Subir de una fila).
 */
const SubirDocumentoDialog = ({ open, inicial, onClose, onHecho }) => {
  const [tipos, setTipos] = useState([]);
  const [vehiculo, setVehiculo] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [vehiculos, setVehiculos] = useState([]);
  const [tipo, setTipo] = useState('');
  const [numero, setNumero] = useState('');
  const [emision, setEmision] = useState('');
  const [vencimiento, setVencimiento] = useState('');
  const [archivo, setArchivo] = useState(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const entradaRef = useRef(null);

  const tipoSel = useMemo(() => tipos.find((t) => t.codigo === tipo), [tipos, tipo]);

  useEffect(() => {
    if (!open) return;
    setVehiculo(inicial?.vehiculo || null);
    setBusqueda('');
    setTipo(inicial?.tipo || '');
    setNumero('');
    setEmision('');
    setVencimiento('');
    setArchivo(null);
    setError(null);
    gestionFetch('/documentos/tipos')
      .then(setTipos)
      .catch(() => {});
  }, [open, inicial]);

  useEffect(() => {
    if (!open || inicial?.vehiculo) return undefined;
    const t = setTimeout(() => {
      gestionFetch(`/documentos/vehiculos${query({ q: busqueda.trim() })}`)
        .then(setVehiculos)
        .catch(() => setVehiculos([]));
    }, 250);
    return () => clearTimeout(t);
  }, [open, inicial, busqueda]);

  const elegirArchivo = (f) => {
    setError(null);
    if (!f) return;
    if (!ACEPTA.split(',').includes(f.type)) {
      setError('Solo se aceptan PDF o imágenes (JPG, PNG, WEBP)');
      return;
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      setError(`El archivo supera ${MAX_MB} MB`);
      return;
    }
    setArchivo(f);
  };

  const fechasOk = !emision || !vencimiento || vencimiento >= emision;
  const listo =
    vehiculo && tipoSel && archivo && (!tipoSel.vence || vencimiento) && fechasOk && !guardando;

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('vehiculo_id', vehiculo.id);
      form.append('tipo', tipo);
      if (numero.trim()) form.append('numero', numero.trim());
      if (emision) form.append('emision', emision);
      if (tipoSel.vence && vencimiento) form.append('vencimiento', vencimiento);
      form.append('archivo', archivo);
      const doc = await gestionFetch('/documentos', { method: 'POST', form });
      onHecho(doc);
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open={open} onClose={guardando ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>{inicial?.renovar ? 'Renovar documento' : 'Subir documento'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {inicial?.vehiculo ? (
            <TextField label="Vehículo" value={inicial.vehiculo.placa} disabled />
          ) : (
            <Autocomplete
              options={vehiculos}
              value={vehiculo}
              onChange={(_, v) => setVehiculo(v)}
              inputValue={busqueda}
              onInputChange={(_, v) => setBusqueda(v)}
              filterOptions={(x) => x}
              getOptionLabel={(v) => (v.cliente ? `${v.placa} · ${v.cliente}` : v.placa)}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              noOptionsText="No hay placas con ese dato"
              renderInput={(p) => <TextField {...p} label="Vehículo (placa)" required autoFocus />}
            />
          )}

          <TextField
            select
            label="Tipo de documento"
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            disabled={Boolean(inicial?.tipo)}
            required
          >
            {tipos.map((t) => (
              <MenuItem key={t.codigo} value={t.codigo}>
                {t.nombre}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            label="N.º de documento (opcional)"
            value={numero}
            onChange={(e) => setNumero(e.target.value.slice(0, 60))}
            placeholder="N.º de póliza, certificado o tarjeta"
          />

          <Stack direction="row" spacing={1.5}>
            <TextField
              type="date"
              label="Emisión"
              value={emision}
              onChange={(e) => setEmision(e.target.value)}
              fullWidth
              slotProps={{ inputLabel: { shrink: true } }}
            />
            {(!tipoSel || tipoSel.vence) && (
              <TextField
                type="date"
                label="Vencimiento"
                value={vencimiento}
                onChange={(e) => setVencimiento(e.target.value)}
                fullWidth
                required
                error={!fechasOk}
                helperText={!fechasOk ? 'Anterior a la emisión' : undefined}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            )}
          </Stack>
          {tipoSel && !tipoSel.vence && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: -1 }}>
              Este documento no vence.
            </Typography>
          )}

          <Box
            role="button"
            tabIndex={0}
            onClick={() => entradaRef.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && entradaRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setArrastrando(true);
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastrando(false);
              elegirArchivo(e.dataTransfer.files?.[0]);
            }}
            sx={{
              p: 2.5,
              border: '2px dashed',
              borderColor: arrastrando ? 'primary.main' : 'divider',
              borderRadius: 1.5,
              textAlign: 'center',
              cursor: 'pointer',
              bgcolor: arrastrando ? 'action.hover' : 'transparent',
            }}
          >
            <UploadFileIcon color="action" />
            <Typography variant="body2">
              {archivo ? archivo.name : 'Arrastre el PDF o la imagen aquí'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {archivo
                ? `${(archivo.size / 1024 / 1024).toFixed(2)} MB · clic para cambiar`
                : `o haga clic para elegir · máx. ${MAX_MB} MB`}
            </Typography>
            <input
              ref={entradaRef}
              type="file"
              accept={ACEPTA}
              hidden
              onChange={(e) => elegirArchivo(e.target.files?.[0])}
            />
          </Box>

          {inicial?.renovar && (
            <Alert severity="info">
              El documento actual quedará en el historial como reemplazado.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={guardando}>
          Cancelar
        </Button>
        <Button variant="contained" onClick={guardar} disabled={!listo}>
          Guardar documento
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SubirDocumentoDialog;

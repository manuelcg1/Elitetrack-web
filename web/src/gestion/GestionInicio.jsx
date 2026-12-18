import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Alert, Box, CircularProgress } from '@mui/material';
import { obtenerYo } from './inventario/gestionApi';

/** Entrada a /gestion: el personal va al inventario; un cliente, a sus documentos. */
const GestionInicio = () => {
  const [yo, setYo] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    obtenerYo()
      .then(setYo)
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        {error}
      </Alert>
    );
  }
  if (!yo) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', pt: 8 }}>
        <CircularProgress size={32} />
      </Box>
    );
  }
  return <Navigate to={yo.es_cliente ? '/gestion/documentos' : '/gestion/inventario'} replace />;
};

export default GestionInicio;

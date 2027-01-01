import fetchOrThrow from '../common/util/fetchOrThrow';

// Lista de Geo-Zonas, la misma para el árbol y para el editor del mapa:
// el administrador ve todo (también lo creado por usuarios); el usuario ve lo asignado
// directamente, lo heredado por carpeta y lo que creó, sin lo que quitó de su cuenta.
const loadGeofenceList = async (admin) => {
  if (admin) {
    const response = await fetchOrThrow('/api/geofences?all=true');
    return response.json();
  }
  const response = await fetchOrThrow('/api/geofences/read-access');
  const access = await response.json();
  return access.geofences.map((entry) => entry.geofence);
};

export default loadGeofenceList;

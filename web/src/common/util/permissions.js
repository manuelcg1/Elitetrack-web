import { useSelector } from 'react-redux';

export const useAdministrator = () =>
  useSelector((state) => {
    const admin = state.session.user.administrator;
    return admin;
  });

export const useManager = () =>
  useSelector((state) => {
    const admin = state.session.user.administrator;
    const manager = (state.session.user.userLimit || 0) !== 0;
    return admin || manager;
  });

export const useDeviceReadonly = () =>
  useSelector((state) => {
    const admin = state.session.user.administrator;
    const serverReadonly = state.session.server.readonly;
    const userReadonly = state.session.user.readonly;
    const serverDeviceReadonly = state.session.server.deviceReadonly;
    const userDeviceReadonly = state.session.user.deviceReadonly;
    return !admin && (serverReadonly || userReadonly || serverDeviceReadonly || userDeviceReadonly);
  });

export const useRestriction = (key) =>
  useSelector((state) => {
    const admin = state.session.user.administrator;
    const serverValue = state.session.server[key];
    const userValue = state.session.user[key];
    return !admin && (serverValue || userValue);
  });

export const useMenuAccess = (key) =>
  useSelector((state) => {
    const user = state.session.user;
    return user ? (user.menuKeys?.includes(key) ?? user.administrator) : false;
  });

// Nivel «Editar» del módulo; los módulos sin niveles solo necesitan estar habilitados.
export const useMenuEdit = (key) =>
  useSelector((state) => {
    const user = state.session.user;
    if (!user) {
      return false;
    }
    const enabled = user.menuKeys?.includes(key) ?? user.administrator;
    return enabled && user.menuAccess?.[key] !== 'view';
  });

// Vehículos se modifican desde «Vehículos» o desde la pantalla de Ajustes › Vehículos.
export const useDeviceEdit = () => {
  const vehiclesEdit = useMenuEdit('vehicles');
  const settingsEdit = useMenuEdit('settings');
  const settingsDevices = useMenuAccess('settings.devices');
  return vehiclesEdit || (settingsEdit && settingsDevices);
};

// Geocercas se modifican desde «Geocercas» o desde Ajustes.
export const useGeofenceEdit = () => {
  const geofencesEdit = useMenuEdit('geofences');
  const settingsEdit = useMenuEdit('settings');
  return geofencesEdit || settingsEdit;
};

// Abre el editor de Programados con el tipo de reporte y los vehículos del reporte actual.
export default (navigate, type, deviceIds, groupIds, extra = {}) => {
  const params = new URLSearchParams({ new: type });
  deviceIds.forEach((id) => params.append('deviceId', id));
  groupIds.forEach((id) => params.append('groupId', id));
  Object.entries(extra).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, value);
    }
  });
  navigate(`/reports/scheduled?${params.toString()}`);
};

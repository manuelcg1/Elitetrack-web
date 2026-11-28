import { useDispatch, useSelector } from 'react-redux';
import { deviceVisibilityActions } from '../store';
import { ShowAllRow } from './components/PanelHeader';

const DeviceVisibilityControl = () => {
  const dispatch = useDispatch();
  const devices = useSelector((state) => state.devices.items);
  const visibleById = useSelector((state) => state.deviceVisibility.byId);
  const deviceIds = Object.keys(devices);
  const visibleCount = deviceIds.reduce(
    (count, deviceId) => count + (visibleById[deviceId] === true ? 1 : 0),
    0,
  );
  const allVisible = deviceIds.length > 0 && visibleCount === deviceIds.length;

  return (
    <ShowAllRow
      label="Mostrar todos los vehículos"
      checked={allVisible}
      partial={visibleCount > 0 && !allVisible}
      disabled={!deviceIds.length}
      onChange={() => dispatch(deviceVisibilityActions.setAll({ deviceIds, visible: !allVisible }))}
    />
  );
};

export default DeviceVisibilityControl;

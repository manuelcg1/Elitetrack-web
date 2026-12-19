import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  ButtonBase,
  ButtonGroup,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  ListItemIcon,
  Menu,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import AddIcon from '@mui/icons-material/Add';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import DirectionsCarOutlinedIcon from '@mui/icons-material/DirectionsCarOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import MonitorHeartOutlinedIcon from '@mui/icons-material/MonitorHeartOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import SearchIcon from '@mui/icons-material/Search';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { useCatch, useEffectAsync } from '../reactHelper';
import PageLayout from '../common/components/PageLayout';
import EmptyState from '../common/components/EmptyState';
import PersonCell from '../common/components/PersonCell';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { sessionActions } from '../store';
import { useMenuEdit } from '../common/util/permissions';
import RolesMenu from './components/RolesMenu';

const menuGroups = [
  { title: 'Operación', keys: ['map', 'vehicles', 'geofences'] },
  { title: 'Análisis', keys: ['reports', 'alerts', 'monitoring'] },
  { title: 'Administración', keys: ['settings', 'gestion', 'roles'] },
];

const menuIcons = {
  map: MapOutlinedIcon,
  vehicles: DirectionsCarOutlinedIcon,
  geofences: PlaceOutlinedIcon,
  reports: DescriptionOutlinedIcon,
  alerts: WarningAmberOutlinedIcon,
  monitoring: MonitorHeartOutlinedIcon,
  gestion: Inventory2OutlinedIcon,
  settings: SettingsOutlinedIcon,
  roles: AdminPanelSettingsOutlinedIcon,
};

const superAdminName = 'Super administrador';

const plural = (count, singular, pluralWord) => `${count} ${count === 1 ? singular : pluralWord}`;

const sameKeys = (first = [], second = []) =>
  first.length === second.length && first.every((key) => second.includes(key));

const sameAccess = (first = {}, second = {}) =>
  sameKeys(Object.keys(first), Object.keys(second)) &&
  Object.keys(first).every((key) => first[key] === second[key]);

const isModule = (key) => !key.includes('.');

const toDraft = (role) => ({
  name: role.name,
  menuKeys: [...role.menuKeys],
  access: { ...role.access },
});

const formatChangeTime = (value) => dayjs(value).format('DD/MM/YYYY HH:mm');

const diffColors = {
  add: { bgcolor: 'success.main', color: 'success.main' },
  rem: { bgcolor: 'error.main', color: 'error.main' },
  chg: { bgcolor: 'info.main', color: 'info.main' },
};

const DiffChip = ({ text }) => {
  let kind = 'chg';
  if (text.startsWith('+ ')) {
    kind = 'add';
  } else if (text.startsWith('\u2212 ')) {
    kind = 'rem';
  }
  return (
    <Box
      component="span"
      sx={(theme) => ({
        display: 'inline-block',
        fontSize: 12,
        px: 1,
        py: '1px',
        mr: 0.5,
        mt: 0.5,
        borderRadius: 999,
        color: diffColors[kind].color,
        bgcolor: alpha(theme.palette[diffColors[kind].bgcolor.split('.')[0]].main, 0.1),
      })}
    >
      {text}
    </Box>
  );
};

const LevelToggle = ({ value, disabled, onChange }) => (
  <ButtonGroup size="small" disabled={disabled} sx={{ flex: 'none' }}>
    {[
      ['view', 'Ver'],
      ['edit', 'Editar'],
    ].map(([level, label]) => (
      <Button
        key={level}
        variant={value === level ? 'contained' : 'outlined'}
        disableElevation
        color={value === level ? 'primary' : 'inherit'}
        onClick={() => onChange(level)}
        sx={{
          px: 1.25,
          py: 0.25,
          fontSize: 12,
          textTransform: 'none',
          minWidth: 0,
          ...(value !== level && { color: 'text.secondary', borderColor: 'divider' }),
        }}
      >
        {label}
      </Button>
    ))}
  </ButtonGroup>
);

const ScreenChip = ({ label, on, disabled, onClick }) => (
  <ButtonBase
    disabled={disabled}
    onClick={onClick}
    sx={(theme) => ({
      fontSize: 12,
      px: 1.25,
      py: 0.375,
      borderRadius: 999,
      border: '1px solid',
      borderColor: on ? alpha(theme.palette.primary.main, 0.45) : 'divider',
      bgcolor: on ? alpha(theme.palette.primary.main, 0.1) : 'transparent',
      color: on ? 'primary.main' : 'text.secondary',
      fontWeight: on ? 600 : 400,
    })}
  >
    {label}
  </ButtonBase>
);

const RoleIcon = ({ active, size = 34 }) => (
  <Box
    sx={(theme) => ({
      width: size,
      height: size,
      borderRadius: size > 40 ? '12px' : '9px',
      display: 'grid',
      placeItems: 'center',
      flex: 'none',
      color: active ? 'primary.main' : 'text.secondary',
      bgcolor: active ? alpha(theme.palette.primary.main, 0.12) : 'action.hover',
    })}
  >
    <ShieldOutlinedIcon sx={{ fontSize: size > 40 ? 22 : 18 }} />
  </Box>
);

const SystemTag = () => (
  <Box
    component="span"
    sx={{
      ml: 0.75,
      px: 0.875,
      borderRadius: 999,
      border: '1px solid',
      borderColor: 'divider',
      color: 'text.secondary',
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: '.03em',
      textTransform: 'uppercase',
      verticalAlign: 1,
    }}
  >
    Sistema
  </Box>
);

const RolesPage = () => {
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.session.user);
  const canEdit = useMenuEdit('roles');
  const [roles, setRoles] = useState([]);
  const [menus, setMenus] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [tab, setTab] = useState('permissions');
  const [search, setSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [actionsAnchor, setActionsAnchor] = useState(null);
  const [pendingSelect, setPendingSelect] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignUsers, setAssignUsers] = useState([]);
  const [moveAnchor, setMoveAnchor] = useState(null);
  const [changes, setChanges] = useState([]);

  const menuNames = useMemo(
    () => Object.fromEntries(menus.map((menu) => [menu.key, menu.name])),
    [menus],
  );
  const menuDefinitions = useMemo(
    () => Object.fromEntries(menus.map((menu) => [menu.key, menu])),
    [menus],
  );
  const selectedRole = roles.find((role) => role.id === selectedId) || null;
  const dirty =
    !!selectedRole &&
    !!draft &&
    (draft.name !== selectedRole.name ||
      !sameKeys(draft.menuKeys, selectedRole.menuKeys) ||
      !sameAccess(draft.access, selectedRole.access));

  const refreshSession = async () => {
    const response = await fetch('/api/session');
    if (response.ok) {
      dispatch(sessionActions.updateUser(await response.json()));
    }
  };

  const loadData = async (nextSelectedId) => {
    const [rolesResponse, menusResponse, usersResponse] = await Promise.all([
      fetchOrThrow('/api/roles'),
      fetchOrThrow('/api/roles/menus'),
      fetchOrThrow('/api/roles/users'),
    ]);
    const nextRoles = await rolesResponse.json();
    setRoles(nextRoles);
    setMenus(await menusResponse.json());
    setUsers(await usersResponse.json());
    const target =
      nextRoles.find((role) => role.id === (nextSelectedId ?? selectedId)) || nextRoles[0];
    setSelectedId(target?.id ?? null);
    setDraft(target ? toDraft(target) : null);
  };

  useEffectAsync(async () => {
    await loadData();
  }, []);

  useEffectAsync(async () => {
    setChanges([]);
    if (selectedId) {
      const response = await fetchOrThrow(`/api/roles/${selectedId}/changes`);
      setChanges(await response.json());
    }
  }, [selectedId, roles]);

  const selectRole = (role, force = false) => {
    if (!force && dirty && role.id !== selectedId) {
      setPendingSelect(role);
      return;
    }
    setSelectedId(role.id);
    setDraft(toDraft(role));
    setUserSearch('');
  };

  // Al activar un módulo se habilitan todas sus pantallas con nivel «Ver».
  const enableModule = (current, key) => {
    const definition = menuDefinitions[key];
    const screens = definition?.screens?.map((screen) => screen.key) || [];
    return {
      ...current,
      menuKeys: [...new Set([...current.menuKeys, key, ...screens])],
      access: definition?.levels
        ? { ...current.access, [key]: current.access[key] || 'view' }
        : current.access,
    };
  };

  const disableModule = (current, key) => {
    const access = { ...current.access };
    delete access[key];
    return {
      ...current,
      menuKeys: current.menuKeys.filter(
        (menuKey) => menuKey !== key && !menuKey.startsWith(`${key}.`),
      ),
      access,
    };
  };

  const toggleMenu = (key) => {
    setDraft((current) =>
      current.menuKeys.includes(key) ? disableModule(current, key) : enableModule(current, key),
    );
  };

  const setLevel = (key, level) => {
    setDraft((current) => ({ ...current, access: { ...current.access, [key]: level } }));
  };

  const toggleScreen = (module, screen) => {
    setDraft((current) => {
      if (!current.menuKeys.includes(screen)) {
        return { ...current, menuKeys: [...current.menuKeys, screen] };
      }
      const next = { ...current, menuKeys: current.menuKeys.filter((key) => key !== screen) };
      return next.menuKeys.some((key) => key.startsWith(`${module}.`))
        ? next
        : disableModule(next, module);
    });
  };

  const toggleGroup = (keys, allOn) => {
    setDraft((current) =>
      keys.reduce((next, key) => {
        if (allOn) {
          return key === 'roles' && selectedRole?.name === superAdminName
            ? next
            : disableModule(next, key);
        }
        return next.menuKeys.includes(key) ? next : enableModule(next, key);
      }, current),
    );
  };

  const sendRole = async (url, method, body) => {
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.status === 409 || response.status === 400) {
      setMessage({
        severity: 'warning',
        // 409: nombre repetido. 400: datos inválidos o rol de sistema renombrado.
        text:
          response.status === 409 ? 'Ya existe un rol con ese nombre' : 'No se pudo guardar el rol',
      });
      return null;
    }
    if (!response.ok) {
      throw Error(await response.text());
    }
    return response.json();
  };

  const handleSave = useCatch(async () => {
    setSaving(true);
    try {
      const saved = await sendRole(`/api/roles/${selectedId}`, 'PUT', {
        name: draft.name.trim(),
        menuKeys: draft.menuKeys,
        access: draft.access,
      });
      if (saved) {
        setMessage({ severity: 'success', text: 'Rol guardado' });
        await loadData(saved.id);
        if (currentUser?.roleId === saved.id) {
          await refreshSession();
        }
      }
    } finally {
      setSaving(false);
    }
  });

  const handleCreate = useCatch(async (name, menuKeys = [], access = {}) => {
    const saved = await sendRole('/api/roles', 'POST', { name: name.trim(), menuKeys, access });
    if (saved) {
      setCreateOpen(false);
      setMessage({ severity: 'success', text: 'Rol creado' });
      setTab('permissions');
      await loadData(saved.id);
    }
  });

  const handleDuplicate = () => {
    setActionsAnchor(null);
    let name = `${selectedRole.name} (copia)`;
    for (let index = 2; roles.some((role) => role.name === name); index += 1) {
      name = `${selectedRole.name} (copia ${index})`;
    }
    handleCreate(name, draft.menuKeys, draft.access);
  };

  const handleDelete = useCatch(async () => {
    const response = await fetch(`/api/roles/${selectedId}`, { method: 'DELETE' });
    setDeleteOpen(false);
    if (response.status === 409) {
      setMessage({
        severity: 'warning',
        text: selectedRole?.system
          ? 'Los roles de sistema no se pueden eliminar'
          : 'El rol tiene usuarios asignados',
      });
    } else if (response.ok) {
      setMessage({ severity: 'success', text: 'Rol eliminado' });
      setSelectedId(null);
      await loadData(-1);
    } else {
      throw Error(await response.text());
    }
  });

  const assignRole = async (userIds, roleId) => {
    await Promise.all(
      userIds.map((userId) =>
        fetchOrThrow('/api/roles/assign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, roleId }),
        }),
      ),
    );
    await loadData(selectedId);
    if (userIds.includes(currentUser?.id)) {
      await refreshSession();
    }
  };

  const handleAssign = useCatch(async () => {
    await assignRole(
      assignUsers.map((user) => user.id),
      selectedId,
    );
    setMessage({
      severity: 'success',
      text: `${plural(assignUsers.length, 'usuario asignado', 'usuarios asignados')}`,
    });
    setAssignOpen(false);
    setAssignUsers([]);
  });

  const handleMove = useCatch(async (role) => {
    const { user } = moveAnchor;
    setMoveAnchor(null);
    await assignRole([user.id], role.id);
    setMessage({ severity: 'success', text: `${user.name} ahora es «${role.name}»` });
  });

  const filteredRoles = roles.filter((role) =>
    role.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const roleUsers = users.filter((user) => user.roleId === selectedId);
  const visibleRoleUsers = roleUsers.filter((user) =>
    `${user.name} ${user.email}`.toLowerCase().includes(userSearch.trim().toLowerCase()),
  );
  const roleName = (roleId) => roles.find((role) => role.id === roleId)?.name || 'Sin rol';
  const assignableUsers = users
    .filter((user) => user.roleId !== selectedId)
    .sort((first, second) => roleName(first.roleId).localeCompare(roleName(second.roleId)));
  const isSuperAdmin = selectedRole?.name === superAdminName;
  const totalMenus = menuGroups.reduce((total, group) => total + group.keys.length, 0);
  const lastChange = changes[0];

  const renderRoleList = () => (
    <Paper
      elevation={0}
      sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '12px', overflow: 'hidden' }}
    >
      <Box sx={{ p: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Buscar rol"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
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
      </Box>
      {filteredRoles.map((role) => {
        const active = role.id === selectedId;
        return (
          <ButtonBase
            key={role.id}
            onClick={() => selectRole(role)}
            sx={(theme) => ({
              position: 'relative',
              display: 'flex',
              width: '100%',
              justifyContent: 'flex-start',
              gap: 1.25,
              px: 1.75,
              py: 1.5,
              textAlign: 'left',
              borderBottom: '1px solid',
              borderColor: 'divider',
              '&:last-of-type': { borderBottom: 0 },
              bgcolor: active ? alpha(theme.palette.primary.main, 0.08) : 'transparent',
              '&:hover': {
                bgcolor: active ? alpha(theme.palette.primary.main, 0.1) : 'action.hover',
              },
              '&::before': active
                ? {
                    content: '""',
                    position: 'absolute',
                    left: 0,
                    top: 8,
                    bottom: 8,
                    width: 3,
                    borderRadius: '0 3px 3px 0',
                    bgcolor: 'primary.main',
                  }
                : {},
            })}
          >
            <RoleIcon active={active} />
            <Box sx={{ minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 600, fontSize: 14 }}>
                {role.name}
                {role.system && <SystemTag />}
              </Typography>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                {`${plural(role.userCount, 'usuario', 'usuarios')} · ${plural(
                  role.menuKeys.filter(isModule).length,
                  'módulo',
                  'módulos',
                )}`}
              </Typography>
            </Box>
          </ButtonBase>
        );
      })}
      {!filteredRoles.length && <EmptyState title="Sin roles" />}
    </Paper>
  );

  const renderPermissions = () => (
    <Box sx={{ pb: 1 }}>
      {menuGroups.map((group) => {
        const allOn = group.keys.every((key) => draft.menuKeys.includes(key));
        return (
          <Box key={group.title} sx={{ px: 2.5, pt: 2 }}>
            <Stack direction="row" sx={{ alignItems: 'center', mb: 0.5 }}>
              <Typography
                sx={{
                  flex: 1,
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: 'text.disabled',
                  textTransform: 'uppercase',
                  letterSpacing: '.06em',
                }}
              >
                {group.title}
              </Typography>
              {canEdit && (
                <Button
                  size="small"
                  onClick={() => toggleGroup(group.keys, allOn)}
                  sx={{ fontWeight: 600, minWidth: 0 }}
                >
                  {allOn ? 'Quitar todo' : 'Activar todo'}
                </Button>
              )}
            </Stack>
            {group.keys.map((key) => {
              const Icon = menuIcons[key] || ShieldOutlinedIcon;
              const on = draft.menuKeys.includes(key);
              const locked = key === 'roles' && isSuperAdmin;
              const definition = menuDefinitions[key];
              const screens = definition?.screens || [];
              const enabledScreens = screens.filter((screen) =>
                draft.menuKeys.includes(screen.key),
              );
              let summary = null;
              if (on && screens.length) {
                summary =
                  enabledScreens.length === screens.length
                    ? 'Todas las pantallas'
                    : `${enabledScreens.length} de ${screens.length} pantallas`;
              }
              return (
                <Box
                  key={key}
                  sx={{
                    py: 1,
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    '&:last-of-type': { borderBottom: 0 },
                  }}
                >
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                    <Box
                      sx={(theme) => ({
                        width: 32,
                        height: 32,
                        borderRadius: '8px',
                        display: 'grid',
                        placeItems: 'center',
                        flex: 'none',
                        color: on ? 'primary.main' : 'text.secondary',
                        bgcolor: on ? alpha(theme.palette.primary.main, 0.12) : 'action.hover',
                      })}
                    >
                      <Icon sx={{ fontSize: 18 }} />
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>
                        {menuNames[key] || key}
                      </Typography>
                      {summary && (
                        <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>
                          {summary}
                        </Typography>
                      )}
                    </Box>
                    {definition?.levels && (
                      <LevelToggle
                        value={on ? draft.access[key] || 'edit' : null}
                        disabled={!on || locked || !canEdit}
                        onChange={(level) => setLevel(key, level)}
                      />
                    )}
                    <Switch
                      checked={on}
                      disabled={locked || !canEdit}
                      onChange={() => toggleMenu(key)}
                      slotProps={{ input: { 'aria-label': menuNames[key] || key } }}
                    />
                  </Stack>
                  {on && screens.length > 0 && (
                    <Stack
                      direction="row"
                      sx={{ flexWrap: 'wrap', gap: 0.75, pl: { xs: 0, sm: 5.5 }, pt: 1 }}
                    >
                      {screens.map((screen) => (
                        <ScreenChip
                          key={screen.key}
                          label={screen.name}
                          on={draft.menuKeys.includes(screen.key)}
                          disabled={!canEdit}
                          onClick={() => toggleScreen(key, screen.key)}
                        />
                      ))}
                    </Stack>
                  )}
                </Box>
              );
            })}
          </Box>
        );
      })}
    </Box>
  );

  const renderUsers = () => (
    <Box sx={{ px: 2.5, py: 1.5 }}>
      <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Buscar usuario"
          value={userSearch}
          onChange={(event) => setUserSearch(event.target.value)}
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
        {canEdit && (
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => setAssignOpen(true)}
            sx={{ whiteSpace: 'nowrap', flex: 'none' }}
          >
            Asignar usuarios
          </Button>
        )}
      </Stack>
      {visibleRoleUsers.map((user) => (
        <Stack
          key={user.id}
          direction="row"
          spacing={1}
          sx={{
            alignItems: 'center',
            py: 1,
            borderBottom: '1px solid',
            borderColor: 'divider',
            '&:last-of-type': { borderBottom: 0 },
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <PersonCell name={user.name} caption={user.email} />
          </Box>
          {user.disabled && (
            <Typography variant="caption" color="text.disabled">
              Deshabilitado
            </Typography>
          )}
          {canEdit && (
            <Button
              size="small"
              color="inherit"
              sx={{ color: 'text.secondary', flex: 'none' }}
              onClick={(event) => setMoveAnchor({ element: event.currentTarget, user })}
            >
              Cambiar rol
            </Button>
          )}
        </Stack>
      ))}
      {!visibleRoleUsers.length && <EmptyState icon={<PeopleOutlineIcon />} title="Sin usuarios" />}
    </Box>
  );

  const renderActivity = () => (
    <Box sx={{ px: 2.5, py: 1 }}>
      {changes.map((change) => (
        <Box
          key={change.id}
          sx={{
            py: 1.25,
            borderBottom: '1px solid',
            borderColor: 'divider',
            '&:last-of-type': { borderBottom: 0 },
          }}
        >
          <PersonCell
            name={change.userName || 'Sistema'}
            caption={formatChangeTime(change.changeTime)}
          />
          <Box sx={{ pl: 5 }}>
            {change.changes.split('\n').map((line, index) => (
              <DiffChip key={index} text={line} />
            ))}
          </Box>
        </Box>
      ))}
      {!changes.length && <EmptyState title="Sin actividad" />}
    </Box>
  );

  const renderDetail = () => (
    <Paper
      elevation={0}
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '12px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Stack
        direction="row"
        spacing={1.75}
        sx={{
          alignItems: 'center',
          px: 2.5,
          py: 2,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <RoleIcon active size={44} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {selectedRole.system || !canEdit ? (
            <Typography noWrap sx={{ fontSize: 18, fontWeight: 600 }}>
              {selectedRole.name}
              {selectedRole.system && <SystemTag />}
            </Typography>
          ) : (
            <TextField
              variant="standard"
              fullWidth
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              error={!draft.name.trim()}
              slotProps={{
                input: { disableUnderline: !dirty, sx: { fontSize: 18, fontWeight: 600 } },
                htmlInput: { maxLength: 128, 'aria-label': 'Nombre del rol' },
              }}
              sx={{ maxWidth: 420 }}
            />
          )}
          <Stack direction="row" spacing={1.75} sx={{ fontSize: 12.5, color: 'text.secondary' }}>
            <span>
              <Box component="b" sx={{ color: 'text.primary', fontWeight: 600 }}>
                {draft.menuKeys.filter(isModule).length}
              </Box>
              {` de ${totalMenus} módulos`}
            </span>
            <span>
              <Box component="b" sx={{ color: 'text.primary', fontWeight: 600 }}>
                {roleUsers.length}
              </Box>
              {roleUsers.length === 1 ? ' usuario' : ' usuarios'}
            </span>
            {lastChange && (
              <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                {`Editado ${dayjs(lastChange.changeTime).format('DD/MM HH:mm')}${
                  lastChange.userName ? ` · ${lastChange.userName}` : ''
                }`}
              </Box>
            )}
          </Stack>
        </Box>
        {canEdit && (
          <Tooltip title="Más acciones">
            <IconButton
              aria-label="Más acciones"
              onClick={(event) => setActionsAnchor(event.currentTarget)}
            >
              <MoreVertIcon />
            </IconButton>
          </Tooltip>
        )}
      </Stack>

      <Tabs
        value={tab}
        onChange={(_, value) => setTab(value)}
        sx={{ px: 2.5, borderBottom: '1px solid', borderColor: 'divider', minHeight: 44 }}
      >
        <Tab value="permissions" label="Permisos" sx={{ minHeight: 44, textTransform: 'none' }} />
        <Tab
          value="users"
          label={`Usuarios · ${roleUsers.length}`}
          sx={{ minHeight: 44, textTransform: 'none' }}
        />
        <Tab value="activity" label="Actividad" sx={{ minHeight: 44, textTransform: 'none' }} />
      </Tabs>

      {tab === 'permissions' && renderPermissions()}
      {tab === 'users' && renderUsers()}
      {tab === 'activity' && renderActivity()}

      {dirty && canEdit && (
        <Stack
          direction="row"
          spacing={1}
          sx={{
            position: 'sticky',
            bottom: 0,
            alignItems: 'center',
            px: 2.5,
            py: 1.5,
            borderTop: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'warning.main' }} />
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
            Cambios sin guardar
          </Typography>
          <Button color="inherit" onClick={() => selectRole(selectedRole, true)} disabled={saving}>
            Descartar
          </Button>
          <Button
            variant="contained"
            disableElevation
            onClick={handleSave}
            disabled={saving || !draft.name.trim()}
          >
            Guardar
          </Button>
        </Stack>
      )}
    </Paper>
  );

  return (
    <PageLayout menu={<RolesMenu />} breadcrumbs={['Administración', 'Roles y permisos']}>
      <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1280 }}>
        <Stack direction="row" sx={{ alignItems: 'center', mb: 2 }}>
          <Typography sx={{ flex: 1, fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em' }}>
            Roles y permisos
          </Typography>
          {canEdit && (
            <Button
              variant="contained"
              disableElevation
              startIcon={<AddIcon />}
              onClick={() => {
                setCreateName('');
                setCreateOpen(true);
              }}
            >
              Nuevo rol
            </Button>
          )}
        </Stack>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '300px minmax(0, 1fr)' },
            gap: 2,
            alignItems: 'start',
          }}
        >
          {renderRoleList()}
          {selectedRole && draft ? (
            renderDetail()
          ) : (
            <Paper
              elevation={0}
              sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '12px' }}
            >
              <EmptyState icon={<ShieldOutlinedIcon />} title="Sin rol seleccionado" />
            </Paper>
          )}
        </Box>
      </Box>

      <Menu
        anchorEl={actionsAnchor}
        open={!!actionsAnchor}
        onClose={() => setActionsAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem onClick={handleDuplicate}>
          <ListItemIcon>
            <ContentCopyOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Duplicar rol
        </MenuItem>
        <MenuItem
          disabled={!!selectedRole?.system}
          onClick={() => {
            setActionsAnchor(null);
            setDeleteOpen(true);
          }}
          sx={{ color: 'error.main' }}
        >
          <ListItemIcon sx={{ color: 'inherit' }}>
            <DeleteOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Eliminar rol
        </MenuItem>
      </Menu>

      <Menu anchorEl={moveAnchor?.element} open={!!moveAnchor} onClose={() => setMoveAnchor(null)}>
        {roles
          .filter((role) => role.id !== selectedId)
          .map((role) => (
            <MenuItem key={role.id} onClick={() => handleMove(role)}>
              {role.name}
            </MenuItem>
          ))}
      </Menu>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>{`¿Eliminar «${selectedRole?.name}»?`}</DialogTitle>
        {roleUsers.length > 0 && (
          <DialogContent>
            <Typography color="text.secondary">
              {`Tiene ${plural(roleUsers.length, 'usuario asignado', 'usuarios asignados')}. ${roleUsers.length === 1 ? 'Muévelo' : 'Muévelos'} a otro rol antes de eliminarlo.`}
            </Typography>
          </DialogContent>
        )}
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setDeleteOpen(false)}>
            {roleUsers.length ? 'Entendido' : 'Cancelar'}
          </Button>
          {!roleUsers.length && (
            <Button variant="contained" color="error" disableElevation onClick={handleDelete}>
              Eliminar
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Dialog open={!!pendingSelect} onClose={() => setPendingSelect(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>¿Descartar los cambios?</DialogTitle>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setPendingSelect(null)}>
            Seguir editando
          </Button>
          <Button
            variant="contained"
            disableElevation
            onClick={() => {
              selectRole(pendingSelect, true);
              setPendingSelect(null);
            }}
          >
            Descartar
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Nuevo rol</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            label="Nombre del rol"
            value={createName}
            onChange={(event) => setCreateName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && createName.trim()) {
                handleCreate(createName);
              }
            }}
            slotProps={{ htmlInput: { maxLength: 128 } }}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setCreateOpen(false)}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            disableElevation
            disabled={!createName.trim()}
            onClick={() => handleCreate(createName)}
          >
            Crear rol
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={assignOpen} onClose={() => setAssignOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>{`Asignar a «${selectedRole?.name}»`}</DialogTitle>
        <DialogContent>
          <Autocomplete
            multiple
            options={assignableUsers}
            value={assignUsers}
            onChange={(_, value) => setAssignUsers(value)}
            getOptionLabel={(user) => user.name || user.email}
            groupBy={(user) => roleName(user.roleId)}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            renderInput={(params) => <TextField {...params} label="Usuarios" autoFocus />}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setAssignOpen(false)}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            disableElevation
            disabled={!assignUsers.length}
            onClick={handleAssign}
          >
            Asignar
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={!!message}
        autoHideDuration={4000}
        onClose={() => setMessage(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={message?.severity || 'success'}
          variant="filled"
          onClose={() => setMessage(null)}
        >
          {message?.text}
        </Alert>
      </Snackbar>
    </PageLayout>
  );
};

export default RolesPage;

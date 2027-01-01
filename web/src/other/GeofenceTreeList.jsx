import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  ButtonBase,
  Checkbox,
  Chip,
  Collapse,
  IconButton,
  Skeleton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CreateNewFolderIcon from '@mui/icons-material/CreateNewFolder';
import DeleteIcon from '@mui/icons-material/Delete';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import EditIcon from '@mui/icons-material/Edit';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import FolderIcon from '@mui/icons-material/Folder';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import GeofenceFolderDialog from './GeofenceFolderDialog';
import GeofenceFolderDeleteDialog from './GeofenceFolderDeleteDialog';
import GeofenceTypeDialog from './GeofenceTypeDialog';
import GeofenceDeleteDialog from './GeofenceDeleteDialog';
import GeofenceHideDialog from './GeofenceHideDialog';
import GeofenceHiddenDialog from './GeofenceHiddenDialog';
import loadGeofenceList from './loadGeofenceList';

import fetchOrThrow from '../common/util/fetchOrThrow';
import { errorsActions, geofencesActions } from '../store';
import { useAdministrator, useGeofenceEdit } from '../common/util/permissions';

const ROOT_PARENT_ID = 0;
const INDENT_SIZE = 24;

const treeRowSx = {
  display: 'flex',
  alignItems: 'center',
  minWidth: 0,
  minHeight: 34,
  py: 0.25,
  pr: 0.5,
  borderRadius: 1,
  transition: 'background-color 120ms ease',
  '&:hover': {
    bgcolor: 'action.hover',
  },
  '&:hover .treeActions, &:focus-within .treeActions': {
    opacity: 1,
    pointerEvents: 'auto',
  },
};

const treeActionSx = {
  opacity: 0,
  pointerEvents: 'none',
  transition: 'opacity 120ms ease',
  flexShrink: 0,
};

const treeIconButtonSx = {
  width: 26,
  height: 26,
  color: 'text.secondary',
};

const buildTree = (folders, geofences) => {
  const folderMap = {};
  const root = {
    id: ROOT_PARENT_ID,
    name: 'root',
    parentId: null,
    children: [],
    geofences: [],
  };

  folders.forEach((folder) => {
    folderMap[folder.id] = {
      ...folder,
      children: [],
      geofences: [],
    };
  });

  Object.values(folderMap).forEach((folder) => {
    const parentId = folder.parentid || ROOT_PARENT_ID;
    if (parentId && folderMap[parentId]) {
      folderMap[parentId].children.push(folder);
    } else {
      root.children.push(folder);
    }
  });

  geofences.forEach((geofence) => {
    const folderId = Number(geofence.attributes?.folderId || ROOT_PARENT_ID);
    if (folderId && folderMap[folderId]) {
      folderMap[folderId].geofences.push(geofence);
    } else {
      root.geofences.push(geofence);
    }
  });

  return root;
};

const getFolderGeofenceIds = (folder) => {
  const ids = folder.geofences.map((item) => item.id);

  folder.children.forEach((child) => {
    ids.push(...getFolderGeofenceIds(child));
  });

  return ids;
};

// Recorta el árbol a lo que coincide con la búsqueda y, para el administrador, con el filtro elegido.
const filterTree = (node, search, matches = null) => {
  if (!search && !matches) return node;

  const value = (search || '').toLowerCase();
  const byName = (item) => !value || item.name?.toLowerCase().includes(value);
  const byFilter = (item) => !matches || matches(item);

  const children = node.children.map((child) => filterTree(child, search, matches)).filter(Boolean);

  const geofences = node.geofences.filter((geofence) => byName(geofence) && byFilter(geofence));

  const folderMatches = node.id !== ROOT_PARENT_ID && byName(node) && byFilter(node);

  if (node.id === ROOT_PARENT_ID || folderMatches || children.length || geofences.length) {
    return {
      ...node,
      children,
      geofences,
    };
  }

  return null;
};

const countTree = (node, predicate) =>
  node.geofences.filter(predicate).length +
  node.children.reduce(
    (total, child) => total + (predicate(child) ? 1 : 0) + countTree(child, predicate),
    0,
  );

// Autor y estado de revisión; solo lo ve el administrador.
const AuthorLabel = ({ item, ctx }) => {
  if (!ctx.admin || !item.createdBy) return null;
  const author = ctx.users[item.createdBy];
  if (author?.administrator) return null;
  return (
    <>
      <Typography
        variant="caption"
        noWrap
        sx={{ color: 'text.secondary', flexShrink: 1, minWidth: 0, maxWidth: '45%' }}
      >
        {author?.name || author?.email || `Usuario ${item.createdBy}`}
      </Typography>
      {!item.reviewedAt && (
        <Chip
          label="NUEVA"
          size="small"
          color="warning"
          sx={{ height: 18, fontSize: 10, fontWeight: 700, letterSpacing: 0.4, flexShrink: 0 }}
        />
      )}
    </>
  );
};

const LockMark = ({ title }) => (
  <Tooltip title={title}>
    <LockOutlinedIcon sx={{ fontSize: 15, color: 'text.disabled', flexShrink: 0 }} />
  </Tooltip>
);

const RowAction = ({ title, onClick, icon, danger = false }) => (
  <Tooltip title={title}>
    <IconButton
      size="small"
      onClick={onClick}
      sx={danger ? { ...treeIconButtonSx, '&:hover': { color: 'error.main' } } : treeIconButtonSx}
    >
      {icon}
    </IconButton>
  </Tooltip>
);

const GeofenceTreeNode = ({ node, level = 0, ctx }) => {
  const navigate = useNavigate();
  const [openState, setOpen] = useState(false);
  const open = ctx.searching || openState;

  const isRoot = node.id === ROOT_PARENT_ID;
  const geofenceIds = isRoot ? [] : getFolderGeofenceIds(node);
  const { visibleSet } = ctx;

  const visibleCount = geofenceIds.reduce((count, id) => count + (visibleSet.has(id) ? 1 : 0), 0);
  const checked = geofenceIds.length > 0 && visibleCount === geofenceIds.length;
  const indeterminate = visibleCount > 0 && !checked;

  const folderOwned = ctx.owns(node);
  const folderPending = ctx.pending(node);
  const folderHideable = !ctx.admin && !folderOwned && !node.contextOnly;

  return (
    <Box>
      {!isRoot && (
        <Box
          sx={{
            ...treeRowSx,
            pl: `${level * INDENT_SIZE}px`,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, minWidth: 0, flex: 1 }}>
            <IconButton
              size="small"
              aria-label={node.name}
              aria-expanded={open}
              onClick={() => setOpen((prev) => !prev)}
              sx={treeIconButtonSx}
            >
              {open ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
            </IconButton>

            <Box
              sx={{
                width: 22,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: open ? 'primary.main' : 'text.secondary',
              }}
            >
              {open ? <FolderOpenIcon fontSize="small" /> : <FolderIcon fontSize="small" />}
            </Box>

            <Checkbox
              size="small"
              checked={checked}
              indeterminate={indeterminate}
              onChange={(event) => ctx.onToggleFolder(node, event.target.checked)}
              sx={{ p: 0.5 }}
            />

            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                flex: 1,
                ml: 0.5,
                minWidth: 0,
              }}
            >
              <Typography
                variant="body2"
                noWrap
                sx={{ fontWeight: 600, minWidth: 0, color: 'text.primary', flexShrink: 1 }}
              >
                {node.name}
              </Typography>
              {!ctx.admin && !folderOwned && (
                <LockMark
                  title={
                    node.contextOnly
                      ? 'Carpeta de EliteTrack: contiene lo que tienes asignado'
                      : 'Asignada por EliteTrack: solo lectura'
                  }
                />
              )}
              <AuthorLabel item={node} ctx={ctx} />
            </Box>
          </Box>

          <Stack className="treeActions" direction="row" spacing={0.25} sx={treeActionSx}>
            {ctx.canEdit && folderOwned && (
              <>
                <RowAction
                  title="Crear subcarpeta"
                  icon={<CreateNewFolderIcon fontSize="small" />}
                  onClick={() => {
                    setOpen(true);
                    ctx.onCreateFolder(node.id);
                  }}
                />
                <RowAction
                  title="Crear geocerca"
                  icon={<AddIcon fontSize="small" />}
                  onClick={() => ctx.onCreateGeofence(node.id)}
                />
                <RowAction
                  title="Editar carpeta"
                  icon={<EditIcon fontSize="small" />}
                  onClick={() => ctx.onEditFolder(node)}
                />
              </>
            )}
            {folderPending && (
              <RowAction
                title="Marcar como revisada"
                icon={<DoneAllIcon fontSize="small" />}
                onClick={() => ctx.onReview('folder', node)}
              />
            )}
            {folderHideable && (
              <RowAction
                title="Quitar de mi cuenta"
                icon={<VisibilityOffOutlinedIcon fontSize="small" />}
                onClick={() => ctx.onHide('folder', node)}
              />
            )}
            {ctx.canEdit && folderOwned && (
              <RowAction
                title={ctx.admin ? 'Eliminar para todos' : 'Eliminar carpeta'}
                icon={<DeleteIcon fontSize="small" />}
                onClick={() => ctx.onDeleteFolder(node)}
                danger
              />
            )}
          </Stack>
        </Box>
      )}

      {/* Cerrada no se dibuja su contenido: con cientos de geocercas la pantalla abre al instante. */}
      <Collapse in={open || isRoot} timeout={150} unmountOnExit>
        {node.children.map((child) => (
          <GeofenceTreeNode
            key={child.id}
            node={child}
            level={isRoot ? level : level + 1}
            ctx={ctx}
          />
        ))}

        {node.geofences.map((geofence) => {
          const owned = ctx.owns(geofence);
          return (
            <Box
              key={geofence.id}
              sx={{
                ...treeRowSx,
                pl: `${(isRoot ? level : level + 1) * INDENT_SIZE}px`,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, minWidth: 0, flex: 1 }}>
                <Box sx={{ width: 26, flexShrink: 0 }} />
                <Box
                  sx={{
                    width: 22,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'text.secondary',
                  }}
                >
                  <PlaceOutlinedIcon fontSize="small" />
                </Box>

                <Checkbox
                  size="small"
                  checked={visibleSet.has(geofence.id)}
                  onChange={(event) => ctx.onToggleGeofence(geofence.id, event.target.checked)}
                  sx={{ p: 0.5 }}
                />

                <Box
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flex: 1, minWidth: 0 }}
                >
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{ minWidth: 0, color: 'text.primary', flexShrink: 1 }}
                  >
                    {geofence.name}
                  </Typography>
                  {!ctx.admin && !owned && (
                    <LockMark title="Asignada por EliteTrack: solo lectura" />
                  )}
                  <AuthorLabel item={geofence} ctx={ctx} />
                </Box>
              </Box>

              <Stack className="treeActions" direction="row" spacing={0.25} sx={treeActionSx}>
                {ctx.canEdit && owned && geofence.area?.startsWith('CIRCLE') && (
                  <RowAction
                    title="Editar centro y radio"
                    icon={<RadioButtonUncheckedIcon fontSize="small" />}
                    onClick={() => ctx.onEditCircle(geofence)}
                  />
                )}
                {ctx.canEdit && owned && (
                  <RowAction
                    title="Editar geocerca"
                    icon={<EditIcon fontSize="small" />}
                    onClick={() => navigate(`/settings/geofence/${geofence.id}`)}
                  />
                )}
                {ctx.pending(geofence) && (
                  <RowAction
                    title="Marcar como revisada"
                    icon={<DoneAllIcon fontSize="small" />}
                    onClick={() => ctx.onReview('geofence', geofence)}
                  />
                )}
                {!ctx.admin && !owned && (
                  <RowAction
                    title="Quitar de mi cuenta"
                    icon={<VisibilityOffOutlinedIcon fontSize="small" />}
                    onClick={() => ctx.onHide('geofence', geofence)}
                  />
                )}
                {ctx.canEdit && owned && (
                  <RowAction
                    title={ctx.admin ? 'Eliminar para todos' : 'Eliminar geocerca'}
                    icon={<DeleteIcon fontSize="small" />}
                    onClick={() => ctx.onDeleteGeofence(geofence)}
                    danger
                  />
                )}
              </Stack>
            </Box>
          );
        })}
      </Collapse>
    </Box>
  );
};

const SectionTitle = ({ title, count, hint }) => (
  <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mt: 1.5, mb: 0.5, px: 0.5 }}>
    <Typography
      variant="overline"
      sx={{ fontWeight: 700, letterSpacing: 0.8, color: 'text.secondary', lineHeight: 1.6 }}
    >
      {title}
    </Typography>
    <Typography variant="caption" color="text.disabled">
      {count}
    </Typography>
    {hint && (
      <Typography variant="caption" color="text.disabled" sx={{ ml: 'auto' }}>
        {hint}
      </Typography>
    )}
  </Box>
);

const EmptyNote = ({ children }) => (
  <Typography variant="body2" color="text.disabled" sx={{ px: 1, py: 1 }}>
    {children}
  </Typography>
);

const FILTERS = [
  { key: 'all', label: 'Todas' },
  { key: 'users', label: 'De usuarios' },
  { key: 'pending', label: 'Sin revisar' },
];

// Campos que el servidor guarda de una carpeta; el resto son datos del árbol.
const TREE_ONLY_FIELDS = ['children', 'geofences', 'direct', 'inherited', 'contextOnly'];
const folderPayload = (folder) =>
  Object.fromEntries(Object.entries(folder).filter(([key]) => !TREE_ONLY_FIELDS.includes(key)));

const GeofenceTreeList = ({ onGeofenceSelected, onEditCircle }) => {
  const dispatch = useDispatch();
  const canEdit = useGeofenceEdit();
  const admin = useAdministrator();
  const userId = useSelector((state) => state.session.user.id);
  const navigate = useNavigate();

  const geofences = useSelector((state) => state.geofences.items);

  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState(null);
  const [folderParentId, setFolderParentId] = useState(ROOT_PARENT_ID);

  const [deleteFolderDialogOpen, setDeleteFolderDialogOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState(null);

  const [deleteGeofenceDialogOpen, setDeleteGeofenceDialogOpen] = useState(false);
  const [geofenceToDelete, setGeofenceToDelete] = useState(null);
  const [deletingGeofence, setDeletingGeofence] = useState(false);
  const [deleteNote, setDeleteNote] = useState(null);

  const [typeDialogOpen, setTypeDialogOpen] = useState(false);
  const [selectedFolderId, setSelectedFolderId] = useState(ROOT_PARENT_ID);

  const [hideTarget, setHideTarget] = useState(null);
  const [hiding, setHiding] = useState(false);
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const [hiddenCount, setHiddenCount] = useState(0);

  const [folders, setFolders] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [users, setUsers] = useState({});
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const visibleGeofenceIds = useSelector((state) => state.geofences.visibleIds);

  const owns = useCallback(
    (item) => admin || (Boolean(item.createdBy) && item.createdBy === userId),
    [admin, userId],
  );

  const fromUser = useCallback(
    (item) => Boolean(item.createdBy) && !users[item.createdBy]?.administrator,
    [users],
  );

  const pending = useCallback(
    (item) => admin && fromUser(item) && !item.reviewedAt,
    [admin, fromUser],
  );

  const handleToggleFolder = (folder, visible) => {
    const ids = getFolderGeofenceIds(folder);
    dispatch(geofencesActions.setVisibleMany({ ids, visible }));
  };

  const loadData = useCallback(async () => {
    if (admin) {
      // El administrador ve todo, también lo que crean los usuarios.
      const [foldersResponse, geofencesData, usersResponse] = await Promise.all([
        fetchOrThrow('/api/geofenceFolders?all=true'),
        loadGeofenceList(true),
        fetchOrThrow('/api/users'),
      ]);
      const usersData = await usersResponse.json();
      setFolders(await foldersResponse.json());
      setUsers(Object.fromEntries(usersData.map((user) => [user.id, user])));
      dispatch(geofencesActions.refresh(geofencesData));
    } else {
      // El usuario ve lo asignado (directo o por carpeta) y lo que creó.
      const [accessResponse, ownFoldersResponse, hiddenResponse] = await Promise.all([
        fetchOrThrow('/api/geofences/read-access'),
        fetchOrThrow('/api/geofenceFolders'),
        fetchOrThrow('/api/geofences/hidden'),
      ]);
      const access = await accessResponse.json();
      const full = Object.fromEntries(
        (await ownFoldersResponse.json()).map((folder) => [folder.id, folder]),
      );
      const hidden = await hiddenResponse.json();
      setFolders(access.folders.map((entry) => ({ ...entry, ...full[entry.id] })));
      setHiddenCount(hidden.folders.length + hidden.geofences.length);
      dispatch(geofencesActions.refresh(access.geofences.map((entry) => entry.geofence)));
    }
    dispatch(geofencesActions.clearVisible());
    setLoaded(true);
  }, [dispatch, admin]);

  useEffect(() => {
    loadData().catch((error) => dispatch(errorsActions.push(error.message)));
  }, [dispatch, loadData]);

  const fullTree = useMemo(
    () => buildTree(folders, Object.values(geofences)),
    [folders, geofences],
  );

  const filterMatches = useMemo(() => {
    if (!admin || filter === 'all') return null;
    return filter === 'pending' ? pending : fromUser;
  }, [admin, filter, pending, fromUser]);

  const tree = useMemo(
    () => filterTree(fullTree, search, filterMatches) || fullTree,
    [fullTree, search, filterMatches],
  );

  const filterCounts = useMemo(
    () =>
      admin
        ? {
            users: countTree(fullTree, fromUser),
            pending: countTree(fullTree, pending),
          }
        : {},
    [admin, fullTree, fromUser, pending],
  );

  // Usuario: lo asignado arriba (solo lectura) y lo propio abajo.
  const sections = useMemo(() => {
    if (admin) return null;
    const split = (mine) => ({
      ...tree,
      children: tree.children.filter((child) => owns(child) === mine),
      geofences: tree.geofences.filter((geofence) => owns(geofence) === mine),
    });
    return { assigned: split(false), own: split(true) };
  }, [admin, tree, owns]);

  const handleToggleGeofence = (id, visible) => {
    dispatch(geofencesActions.setVisible({ id, visible }));
    onGeofenceSelected?.(visible ? id : null);
  };

  const handleCreateFolder = (parentId = ROOT_PARENT_ID) => {
    setEditingFolder(null);
    setFolderParentId(parentId);
    setFolderDialogOpen(true);
  };

  const handleEditFolder = (folder) => {
    setEditingFolder(folder);
    setFolderParentId(folder.parentid || ROOT_PARENT_ID);
    setFolderDialogOpen(true);
  };

  // Lo que perderían los demás: solo se informa al administrador, que elimina para todos.
  const loadDeleteNote = async (kind, item) => {
    setDeleteNote(null);
    if (!admin) return;
    try {
      const base = kind === 'folder' ? '/api/geofenceFolders' : '/api/geofences';
      const origin = await (await fetchOrThrow(`${base}/${item.id}/origin`)).json();
      const viewers = origin.viewers.length;
      setDeleteNote(
        viewers
          ? `La ven ${viewers} ${viewers === 1 ? 'usuario' : 'usuarios'}: también desaparecerá de sus cuentas.`
          : 'Ningún usuario la tiene asignada.',
      );
    } catch {
      setDeleteNote('Se eliminará también para los usuarios que la tengan asignada.');
    }
  };

  const handleDeleteFolder = (folder) => {
    setFolderToDelete(folder);
    setDeleteFolderDialogOpen(true);
    loadDeleteNote('folder', folder);
  };

  const handleSaveFolder = async (folder) => {
    try {
      if (folder.id) {
        const response = await fetchOrThrow(`/api/geofenceFolders/${folder.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(folderPayload(folder)),
        });

        const saved = await response.json();
        setFolders((current) =>
          current.map((item) => (item.id === folder.id ? { ...item, ...saved } : item)),
        );
      } else {
        const response = await fetchOrThrow('/api/geofenceFolders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: folder.name,
            description: folder.description || '',
            parentid: folderParentId || 0,
            attributes: {},
          }),
        });

        const created = await response.json();
        setFolders((current) => [...current, { ...created, direct: true }]);
      }

      setFolderDialogOpen(false);
      setEditingFolder(null);
    } catch (error) {
      dispatch(errorsActions.push(error.message));
    }
  };

  const getFolderDeletePayload = (folder) => {
    const folderIds = [];

    const collectFolders = (node) => {
      folderIds.push(node.id);
      node.children.forEach(collectFolders);
    };

    collectFolders(folder);

    const geofenceIds = getFolderGeofenceIds(folder);

    return { folderIds, geofenceIds };
  };

  const handleConfirmDeleteFolder = async () => {
    if (!folderToDelete) return;

    try {
      // Se borra desde el árbol completo: un filtro o búsqueda no debe dejar nada huérfano.
      const findFolder = (node) =>
        node.id === folderToDelete.id ? node : node.children.map(findFolder).find(Boolean);
      const { folderIds, geofenceIds } = getFolderDeletePayload(
        findFolder(fullTree) || folderToDelete,
      );

      await Promise.all(
        geofenceIds.map((id) => fetchOrThrow(`/api/geofences/${id}`, { method: 'DELETE' })),
      );

      await Promise.all(
        folderIds
          .sort((a, b) => b - a)
          .map((id) => fetchOrThrow(`/api/geofenceFolders/${id}`, { method: 'DELETE' })),
      );

      dispatch(geofencesActions.setVisibleMany({ ids: geofenceIds, visible: false }));

      setDeleteFolderDialogOpen(false);
      setFolderToDelete(null);

      await loadData();
    } catch (error) {
      dispatch(errorsActions.push(error.message));
    }
  };

  const handleCreateGeofence = (folderId = ROOT_PARENT_ID) => {
    setSelectedFolderId(folderId);
    setTypeDialogOpen(true);
  };

  const handleSelectGeofenceType = (type) => {
    setTypeDialogOpen(false);
    navigate(`/geofences?folderId=${selectedFolderId}&type=${type}`);
  };

  const handleDeleteGeofence = (geofence) => {
    setGeofenceToDelete(geofence);
    setDeleteGeofenceDialogOpen(true);
    loadDeleteNote('geofence', geofence);
  };

  const handleConfirmDeleteGeofence = async () => {
    if (!geofenceToDelete) return;

    setDeletingGeofence(true);
    try {
      await fetchOrThrow(`/api/geofences/${geofenceToDelete.id}`, {
        method: 'DELETE',
      });

      dispatch(
        geofencesActions.setVisible({
          id: geofenceToDelete.id,
          visible: false,
        }),
      );

      setDeleteGeofenceDialogOpen(false);
      setGeofenceToDelete(null);

      await loadData();
    } catch (error) {
      dispatch(errorsActions.push(error.message));
    } finally {
      setDeletingGeofence(false);
    }
  };

  const handleHide = (kind, item) => setHideTarget({ kind, id: item.id, name: item.name, item });

  const handleConfirmHide = async () => {
    if (!hideTarget) return;
    setHiding(true);
    try {
      const base = hideTarget.kind === 'folder' ? '/api/geofenceFolders' : '/api/geofences';
      await fetchOrThrow(`${base}/${hideTarget.id}/hide`, { method: 'POST' });
      const ids =
        hideTarget.kind === 'folder' ? getFolderGeofenceIds(hideTarget.item) : [hideTarget.id];
      dispatch(geofencesActions.setVisibleMany({ ids, visible: false }));
      setHideTarget(null);
      await loadData();
    } catch (error) {
      dispatch(errorsActions.push(error.message));
    } finally {
      setHiding(false);
    }
  };

  // Una sola marca para todos los administradores.
  const handleReview = async (kind, item) => {
    try {
      const base = kind === 'folder' ? '/api/geofenceFolders' : '/api/geofences';
      const response = await fetchOrThrow(`${base}/${item.id}/review`, { method: 'POST' });
      const { reviewedAt } = await response.json();
      if (kind === 'folder') {
        setFolders((current) =>
          current.map((folder) => (folder.id === item.id ? { ...folder, reviewedAt } : folder)),
        );
      } else {
        const geofence = geofences[item.id] || item;
        dispatch(geofencesActions.update([{ ...geofence, reviewedAt, reviewedBy: userId }]));
      }
      window.dispatchEvent(new Event('geofences-reviewed'));
    } catch (error) {
      dispatch(errorsActions.push(error.message));
    }
  };

  const visibleSet = useMemo(() => new Set(visibleGeofenceIds), [visibleGeofenceIds]);

  const ctx = {
    admin,
    users,
    canEdit,
    owns,
    pending,
    visibleSet,
    // Solo la búsqueda abre las carpetas; los filtros las dejan contraídas.
    searching: Boolean(search),
    onToggleGeofence: handleToggleGeofence,
    onToggleFolder: handleToggleFolder,
    onCreateFolder: handleCreateFolder,
    onCreateGeofence: handleCreateGeofence,
    onEditFolder: handleEditFolder,
    onDeleteFolder: handleDeleteFolder,
    onDeleteGeofence: handleDeleteGeofence,
    onEditCircle,
    onHide: handleHide,
    onReview: handleReview,
  };

  const isEmpty = (node) => !node.children.length && !node.geofences.length;

  return (
    <Box sx={{ p: 1.25, overflow: 'auto', width: '100%', minWidth: 0 }}>
      <TextField
        size="small"
        fullWidth
        placeholder="Buscar geocerca"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
            </InputAdornment>
          ),
        }}
        sx={{
          mb: 1.25,
          '& .MuiInputBase-root': {
            height: 40,
            borderRadius: 1.5,
            fontSize: 14,
          },
        }}
      />

      {admin && (
        <Stack direction="row" spacing={0.75} sx={{ mb: 1, flexWrap: 'wrap', rowGap: 0.75 }}>
          {FILTERS.map(({ key, label }) => {
            const count = filterCounts[key];
            return (
              <Chip
                key={key}
                size="small"
                label={count ? `${label} · ${count}` : label}
                color={filter === key ? (key === 'pending' ? 'warning' : 'primary') : 'default'}
                variant={filter === key ? 'filled' : 'outlined'}
                onClick={() => setFilter(key)}
                sx={{ fontWeight: 600 }}
              />
            );
          })}
        </Stack>
      )}

      <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.75, minHeight: 32 }}>
        <Typography variant="subtitle2" sx={{ flex: 1, fontWeight: 700 }}>
          Carpetas
        </Typography>

        {canEdit && (
          <>
            <Tooltip title="Crear carpeta">
              <IconButton
                size="small"
                onClick={() => handleCreateFolder(ROOT_PARENT_ID)}
                sx={treeIconButtonSx}
              >
                <CreateNewFolderIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            <Tooltip title="Crear geocerca sin carpeta">
              <IconButton
                size="small"
                onClick={() => handleCreateGeofence(ROOT_PARENT_ID)}
                sx={treeIconButtonSx}
              >
                <AddIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </>
        )}
      </Box>

      {!loaded ? (
        <Box sx={{ px: 0.5 }}>
          {[72, 58, 64, 50, 68].map((width) => (
            <Skeleton key={width} height={30} width={`${width}%`} />
          ))}
        </Box>
      ) : admin ? (
        <>
          <GeofenceTreeNode node={tree} ctx={ctx} />
          {filterMatches && isEmpty(tree) && (
            <EmptyNote>
              {filter === 'pending'
                ? 'No hay nada pendiente de revisar.'
                : 'Los usuarios aún no han creado geocercas.'}
            </EmptyNote>
          )}
        </>
      ) : (
        <>
          <SectionTitle
            title="Asignadas por EliteTrack"
            count={countTree(sections.assigned, () => true)}
            hint="Solo lectura"
          />
          {isEmpty(sections.assigned) ? (
            <EmptyNote>No tienes geocercas asignadas.</EmptyNote>
          ) : (
            <GeofenceTreeNode node={sections.assigned} ctx={ctx} />
          )}

          <SectionTitle title="Creadas por mí" count={countTree(sections.own, () => true)} />
          {isEmpty(sections.own) ? (
            <EmptyNote>
              {canEdit
                ? 'Crea una carpeta o geocerca con los botones de arriba.'
                : 'Aún no has creado geocercas.'}
            </EmptyNote>
          ) : (
            <GeofenceTreeNode node={sections.own} ctx={ctx} />
          )}

          <ButtonBase
            onClick={() => setHiddenOpen(true)}
            sx={{
              mt: 2,
              width: '100%',
              justifyContent: 'flex-start',
              gap: 1,
              px: 1,
              py: 1,
              borderRadius: 1,
              borderTop: '1px solid',
              borderColor: 'divider',
              color: 'text.secondary',
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <VisibilityOffOutlinedIcon fontSize="small" />
            <Typography variant="body2" sx={{ flex: 1, textAlign: 'left' }}>
              Geocercas ocultas
            </Typography>
            {hiddenCount > 0 && (
              <Chip label={hiddenCount} size="small" sx={{ height: 20, fontWeight: 600 }} />
            )}
          </ButtonBase>
        </>
      )}

      <GeofenceFolderDialog
        open={folderDialogOpen}
        folder={editingFolder}
        onClose={() => {
          setFolderDialogOpen(false);
          setEditingFolder(null);
        }}
        onSave={handleSaveFolder}
      />

      <GeofenceFolderDeleteDialog
        open={deleteFolderDialogOpen}
        folder={folderToDelete}
        note={deleteNote}
        confirmLabel={admin ? 'Eliminar para todos' : undefined}
        onClose={() => {
          setDeleteFolderDialogOpen(false);
          setFolderToDelete(null);
        }}
        onConfirm={handleConfirmDeleteFolder}
      />

      <GeofenceTypeDialog
        open={typeDialogOpen}
        onClose={() => setTypeDialogOpen(false)}
        onSelect={handleSelectGeofenceType}
      />

      <GeofenceDeleteDialog
        open={deleteGeofenceDialogOpen}
        geofence={geofenceToDelete}
        note={deleteNote}
        confirmLabel={admin ? 'Eliminar para todos' : undefined}
        onClose={() => {
          if (deletingGeofence) {
            return;
          }
          setDeleteGeofenceDialogOpen(false);
          setGeofenceToDelete(null);
        }}
        onConfirm={handleConfirmDeleteGeofence}
        loading={deletingGeofence}
      />

      <GeofenceHideDialog
        open={Boolean(hideTarget)}
        target={hideTarget}
        loading={hiding}
        onClose={() => setHideTarget(null)}
        onConfirm={handleConfirmHide}
      />

      <GeofenceHiddenDialog
        open={hiddenOpen}
        onClose={() => setHiddenOpen(false)}
        onChanged={() => loadData().catch((error) => dispatch(errorsActions.push(error.message)))}
      />
    </Box>
  );
};

export default GeofenceTreeList;

import { createContext, use, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, ButtonBase, InputBase, Tooltip, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import SearchIcon from '@mui/icons-material/Search';
import { useTranslation } from './LocalizationProvider';

// PageLayout indica si la barra lateral está contraída (solo íconos).
export const SideMenuMiniContext = createContext(false);

// Con más opciones que esto se muestra el buscador.
const SEARCH_THRESHOLD = 6;

const normalize = (value) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const Highlight = ({ text, query }) => {
  const index = query ? normalize(text).indexOf(query) : -1;
  if (index < 0) {
    return text;
  }
  return (
    <>
      {text.slice(0, index)}
      <Box
        component="mark"
        sx={(theme) => ({
          bgcolor: alpha(theme.palette.primary.main, 0.22),
          color: 'inherit',
          borderRadius: '3px',
        })}
      >
        {text.slice(index, index + query.length)}
      </Box>
      {text.slice(index + query.length)}
    </>
  );
};

const SideMenuItem = ({ item, query, mini }) => {
  const external = /^https?:\/\//.test(item.link);
  const linkProps = external
    ? { component: 'a', href: item.link, target: '_blank', rel: 'noopener noreferrer' }
    : { component: Link, to: item.link };

  return (
    <Tooltip title={mini ? item.title : ''} placement="right" disableInteractive>
      <ButtonBase
        {...linkProps}
        aria-current={item.selected ? 'page' : undefined}
        aria-label={mini ? item.title : undefined}
        sx={(theme) => ({
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: mini ? 'center' : 'flex-start',
          gap: 1.5,
          width: '100%',
          height: mini ? 42 : 38,
          px: mini ? 0 : 1.25,
          my: '1px',
          borderRadius: '9px',
          color: 'text.primary',
          fontSize: 13.5,
          fontWeight: item.selected ? 600 : 500,
          whiteSpace: 'nowrap',
          bgcolor: item.selected
            ? alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.16 : 0.1)
            : 'transparent',
          '& .MuiSvgIcon-root': {
            fontSize: 19,
            color: item.selected ? 'primary.main' : 'text.secondary',
          },
          '&:hover': {
            bgcolor: item.selected
              ? alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.2 : 0.14)
              : 'action.hover',
          },
          '&.Mui-focusVisible': {
            outline: `2px solid ${theme.palette.primary.main}`,
            outlineOffset: -2,
          },
          ...(item.selected &&
            !mini && {
              '&::before': {
                content: '""',
                position: 'absolute',
                left: -10,
                top: 8,
                bottom: 8,
                width: 3,
                borderRadius: '0 3px 3px 0',
                bgcolor: 'primary.main',
              },
            }),
        })}
      >
        {item.icon}
        {!mini && (
          <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <Highlight text={item.title} query={query} />
          </Box>
        )}
        {item.badge > 0 && (
          <Box
            component="span"
            aria-label={`${item.badge} sin revisar`}
            sx={
              mini
                ? {
                    position: 'absolute',
                    top: 7,
                    right: 9,
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    bgcolor: 'warning.main',
                  }
                : {
                    ml: 'auto',
                    minWidth: 20,
                    height: 20,
                    px: 0.75,
                    borderRadius: 10,
                    bgcolor: 'warning.main',
                    color: 'warning.contrastText',
                    fontSize: 11,
                    fontWeight: 700,
                    lineHeight: '20px',
                    textAlign: 'center',
                  }
            }
          >
            {mini ? null : item.badge}
          </Box>
        )}
      </ButtonBase>
    </Tooltip>
  );
};

// Menú lateral por secciones: [{ key, title?, items: [{ key, title, link, icon, selected }] }].
const SideMenu = ({ sections }) => {
  const t = useTranslation();
  const mini = use(SideMenuMiniContext);
  const [search, setSearch] = useState('');

  const visibleSections = sections.filter((section) => section.items.length);
  const total = visibleSections.reduce((count, section) => count + section.items.length, 0);
  const searchable = total > SEARCH_THRESHOLD && !mini;
  const query = searchable ? normalize(search.trim()) : '';

  const filtered = visibleSections
    .map((section) => ({
      ...section,
      items: query
        ? section.items.filter((item) => normalize(item.title).includes(query))
        : section.items,
    }))
    .filter((section) => section.items.length);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {searchable && (
        <Box sx={{ px: 1.25, pt: 1.5, pb: 0.5 }}>
          <Box
            sx={(theme) => ({
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              height: 36,
              px: 1.25,
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: '9px',
              bgcolor: 'background.default',
              color: 'text.disabled',
              '&:focus-within': {
                borderColor: 'primary.main',
                bgcolor: 'background.paper',
              },
            })}
          >
            <SearchIcon sx={{ fontSize: 17 }} />
            <InputBase
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => event.key === 'Escape' && setSearch('')}
              placeholder={t('sharedSearch')}
              slotProps={{ input: { 'aria-label': t('sharedSearch') } }}
              sx={{ flex: 1, fontSize: 13 }}
            />
          </Box>
        </Box>
      )}
      <Box
        component="nav"
        sx={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          px: 1.25,
          pt: 0.5,
          pb: 1.5,
          ...(mini && { scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }),
        }}
      >
        {filtered.map((section, index) => (
          <Box key={section.key} sx={{ mt: mini && index === 0 ? 0.5 : 1.5 }}>
            {section.title &&
              (mini ? (
                index > 0 && (
                  <Box
                    sx={(theme) => ({
                      height: '1px',
                      mx: 1.75,
                      mb: 1.25,
                      bgcolor: theme.palette.divider,
                    })}
                  />
                )
              ) : (
                <Typography
                  component="h3"
                  sx={{
                    m: 0,
                    mb: 0.5,
                    px: 1.25,
                    fontSize: 11,
                    fontWeight: 600,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    color: 'text.disabled',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {section.title}
                </Typography>
              ))}
            {section.items.map((item) => (
              <SideMenuItem key={item.key} item={item} query={query} mini={mini} />
            ))}
          </Box>
        ))}
        {!filtered.length && (
          <Typography sx={{ px: 1.25, py: 2, fontSize: 13, color: 'text.disabled' }}>
            {t('sharedNoData')}
          </Typography>
        )}
      </Box>
    </Box>
  );
};

export default SideMenu;

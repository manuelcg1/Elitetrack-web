import { Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';

const useStyles = makeStyles()((theme) => ({
  card: {
    flex: '1 0 260px',
    minHeight: 260,
    display: 'flex',
    flexDirection: 'column',
    margin: theme.spacing(0, 2, 2),
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: 16,
    backgroundColor: theme.palette.background.paper,
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.06), 0 4px 14px rgba(15, 23, 42, 0.06)',
    overflow: 'hidden',
    [theme.breakpoints.down('sm')]: {
      margin: theme.spacing(0, 1, 1),
    },
    '@media print': {
      margin: 0,
      border: 'none',
      boxShadow: 'none',
      overflow: 'visible',
    },
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    minHeight: 52,
    padding: theme.spacing(1, 1.5),
    borderBottom: `1px solid ${theme.palette.divider}`,
    '@media print': {
      display: 'none',
    },
  },
  title: {
    fontSize: 14,
    fontWeight: 700,
  },
  count: {
    fontSize: 12,
    fontWeight: 700,
    lineHeight: '18px',
    padding: '0 8px',
    borderRadius: 999,
    color: theme.palette.text.secondary,
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.action.hover,
  },
  actions: {
    marginLeft: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.75),
  },
  body: {
    flex: '1 1 0',
    minHeight: 0,
    overflow: 'auto',
    '& .MuiTableHead-root .MuiTableCell-root': {
      position: 'sticky',
      top: 0,
      zIndex: 1,
    },
    '@media print': {
      overflow: 'visible',
    },
  },
  footer: {
    display: 'flex',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: theme.spacing(0.5, 2),
    padding: theme.spacing(1, 1.5),
    fontSize: 12,
    color: theme.palette.text.secondary,
    borderTop: `1px solid ${theme.palette.divider}`,
    '@media print': {
      display: 'none',
    },
  },
}));

// Tarjeta de tabla de reporte: título con contador, acciones de vista (columnas, color,
// exportar), el contenido con desplazamiento propio y encabezado fijo, y un pie opcional.
const ReportTableCard = ({ title, count, actions, footer, children }) => {
  const { classes } = useStyles();
  return (
    <section className={classes.card} aria-label={title}>
      <div className={classes.header}>
        <Typography component="h2" className={classes.title}>
          {title}
        </Typography>
        {count != null && <span className={classes.count}>{count}</span>}
        {actions && <div className={classes.actions}>{actions}</div>}
      </div>
      <div className={classes.body}>{children}</div>
      {footer && <div className={classes.footer}>{footer}</div>}
    </section>
  );
};

export default ReportTableCard;

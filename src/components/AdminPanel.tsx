import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import PhotoCarousel from './PhotoCarousel';
import ReportDetailsDialog from './ReportDetailsDialog';
import { supabase } from '../lib/supabase';
import type { Category, Status } from '../types';

interface AdminReport {
  id: string;
  city_id: number;
  lat: number;
  lng: number;
  category: Category;
  severity: number;
  status: Status;
  photo_paths: string[];
  neighborhood: string | null;
  street_address: string | null;
  address_hint: string | null;
  confirmations: number;
  created_at: string;
  repaired_at: string | null;
}

const STATUSES: { value: Status | 'todos'; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'pendiente', label: 'Pendientes' },
  { value: 'publicado', label: 'Publicados' },
  { value: 'en_cuadrilla', label: 'En cuadrilla' },
  { value: 'reparado', label: 'Reparados' },
  { value: 'rechazado', label: 'Rechazados' },
];

const STATUS_LABELS: Record<Status, string> = {
  pendiente: 'Pendiente',
  publicado: 'Publicado',
  en_cuadrilla: 'En cuadrilla',
  reparado: 'Reparado',
  rechazado: 'Rechazado',
};

const CATEGORY_LABELS: Record<string, string> = {
  hueco: 'Hueco',
  grieta: 'Grieta',
  tapa: 'Tapa o rejilla',
  anden: 'Andén roto',
};
const SEVERITY_LABELS = ['Leve', 'Importante', 'Peligroso'];

export default function AdminPanel() {
  const [session, setSession] = useState<Session | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [selectedStatuses, setSelectedStatuses] = useState<Record<string, Status>>({});
  const [selectedNeighborhood, setSelectedNeighborhood] = useState('todos');
  const [filter, setFilter] = useState<Status | 'todos'>('pendiente');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadReports = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('admin_reports')
      .select('id, city_id, lat, lng, category, severity, status, photo_paths, neighborhood, street_address, address_hint, confirmations, created_at, repaired_at')
      .order('created_at', { ascending: false })
      .limit(1000);
    if (loadError) throw loadError;
    setReports((data ?? []) as AdminReport[]);
    setSelectedStatuses({});
  }, []);

  useEffect(() => {
    let active = true;
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthorized(false);
      setReports([]);
      setMessage('');
      setError('');
    });

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setCheckingSession(false);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setAuthorized(false);
      setCheckingAccess(false);
      return;
    }

    let active = true;
    setCheckingAccess(true);
    void (async () => {
      try {
        const { data, error: accessError } = await supabase
          .from('admin_users')
          .select('user_id')
          .eq('user_id', session.user.id)
          .maybeSingle();
        if (accessError) throw accessError;
        if (!active) return;
        setAuthorized(Boolean(data));
        if (!data) {
          setError('Esta cuenta no tiene permisos de administración.');
          return;
        }
        await loadReports();
        if (active) setError('');
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los reportes.');
      } finally {
        if (active) setCheckingAccess(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [session, loadReports]);

  useEffect(() => {
    if (!authorized) return;
    const refresh = () => {
      void loadReports().catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : 'No se pudieron actualizar los reportes.');
      });
    };
    const interval = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, [authorized, loadReports]);

  const visibleReports = useMemo(
    () => reports.filter((report) =>
      (filter === 'todos' || report.status === filter)
      && (selectedNeighborhood === 'todos' || report.neighborhood === selectedNeighborhood)),
    [filter, reports, selectedNeighborhood],
  );
  const neighborhoods = useMemo(
    () => [...new Set(reports.map((report) => report.neighborhood).filter((value): value is string => Boolean(value)))]
      .sort((a, b) => a.localeCompare(b, 'es')),
    [reports],
  );
  const reportGroups = useMemo(() => {
    const groups = new Map<string, AdminReport[]>();
    const sorted = [...visibleReports].sort((a, b) =>
      (a.neighborhood ?? 'Barrio sin registrar').localeCompare(b.neighborhood ?? 'Barrio sin registrar', 'es')
      || b.created_at.localeCompare(a.created_at));
    for (const report of sorted) {
      const neighborhood = report.neighborhood || 'Barrio sin registrar';
      const group = groups.get(neighborhood) ?? [];
      group.push(report);
      groups.set(neighborhood, group);
    }
    return [...groups.entries()];
  }, [visibleReports]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      setPassword('');
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
  }

  async function saveStatus(report: AdminReport, requestedStatus?: Status) {
    const nextStatus = requestedStatus ?? selectedStatuses[report.id] ?? report.status;
    if (nextStatus === report.status) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data, error: updateError } = await supabase
        .from('reports')
        .update({ status: nextStatus })
        .eq('id', report.id)
        .select('id, repaired_at')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!data) throw new Error('No se actualizó el reporte. Verifica los permisos de administrador.');
      setReports((current) => current.map((item) => item.id === report.id
        ? { ...item, status: nextStatus, repaired_at: data.repaired_at }
        : item));
      setSelectedStatuses((current) => {
        const next = { ...current };
        delete next[report.id];
        return next;
      });
      setMessage('Estado actualizado.');
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'No se pudo actualizar el estado.');
    } finally {
      setBusy(false);
    }
  }

  if (checkingSession || checkingAccess) {
    return <main className="admin-shell"><p role="status">Verificando acceso…</p></main>;
  }

  if (!session) {
    return (
      <main className="admin-shell">
        <form className="admin-login" onSubmit={signIn}>
          <a className="admin-back" href="/">← Volver al mapa</a>
          <h1>Administración</h1>
          <p>Ingresa con la cuenta autorizada para revisar los reportes.</p>
          <label htmlFor="admin-email">Correo</label>
          <input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="admin-password">Contraseña</label>
          <input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button className="primary" type="submit" disabled={busy}>{busy ? 'Ingresando…' : 'Iniciar sesión'}</button>
        </form>
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="admin-shell">
        <section className="admin-login">
          <h1>Acceso no autorizado</h1>
          <p>{error || 'Esta cuenta no tiene permisos para administrar reportes.'}</p>
          <button className="primary" type="button" onClick={() => void signOut()}>Cerrar sesión</button>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div>
          <a className="admin-back" href="/">← Volver al mapa</a>
          <h1>Reportes ciudadanos</h1>
          <p>Revisa los casos y actualiza su estado de atención.</p>
        </div>
        <button className="admin-signout" type="button" onClick={() => void signOut()}>Cerrar sesión</button>
      </header>

      <nav className="admin-filters" aria-label="Filtrar reportes">
        {STATUSES.map((item) => (
          <button key={item.value} type="button" className={filter === item.value ? 'selected' : ''}
            onClick={() => setFilter(item.value)}>
            {item.label}{item.value === 'pendiente' ? ` (${reports.filter((report) => report.status === 'pendiente').length})` : ''}
          </button>
        ))}
      </nav>
      <label className="admin-neighborhood-filter">
        Filtrar por barrio
        <select value={selectedNeighborhood} onChange={(event) => setSelectedNeighborhood(event.target.value)}>
          <option value="todos">Todos los barrios</option>
          {neighborhoods.map((neighborhood) => <option key={neighborhood} value={neighborhood}>{neighborhood}</option>)}
        </select>
      </label>

      {error && <p className="admin-error" role="alert">{error}</p>}
      {message && <p className="admin-success" role="status">{message}</p>}
      {visibleReports.length === 0
        ? <p className="admin-empty">No hay reportes en este estado.</p>
        : <section className="admin-list" aria-label="Lista de reportes">
          {reportGroups.map(([neighborhood, groupReports]) => (
            <section className="admin-group" key={neighborhood}>
              <h2>{neighborhood}</h2>
              <div className="admin-group-cards">
              {groupReports.map((report) => {
                const photoUrls = report.photo_paths.map((photoPath) =>
                  supabase.storage.from('report-photos').getPublicUrl(photoPath).data.publicUrl);
                return (
                  <article className="admin-card-trigger" key={report.id}>
                    <div className="admin-card-media">
                      {photoUrls.length > 0
                        ? <PhotoCarousel photoUrls={photoUrls}
                          label={`${CATEGORY_LABELS[report.category]} · ${report.neighborhood || 'reporte ciudadano'}`} compact />
                        : <span className="admin-card-thumbnail admin-card-placeholder" aria-hidden="true">⌖</span>}
                    </div>
                    <button className="admin-card-summary" type="button"
                      onClick={() => setSelectedReportId(report.id)}
                      aria-label={`Abrir reporte de ${CATEGORY_LABELS[report.category]} en ${report.neighborhood || 'este barrio'}`}>
                      <span className="admin-card-heading">
                        <strong>{CATEGORY_LABELS[report.category] ?? report.category}</strong>
                        <span className={`status-badge status-${report.status}`}>{STATUS_LABELS[report.status]}</span>
                      </span>
                      <span>{report.neighborhood || 'Barrio sin registrar'} · {SEVERITY_LABELS[report.severity - 1]} · {report.photo_paths.length} fotos</span>
                      <span>{report.street_address || 'Dirección pendiente'}</span>
                      <span className="admin-card-open">Abrir reporte y gestionar →</span>
                    </button>
                  </article>
                );
              })}
              </div>
            </section>
          ))}
        </section>}

      {selectedReportId && (() => {
        const report = reports.find((item) => item.id === selectedReportId);
        if (!report) return null;
        const nextStatus = selectedStatuses[report.id] ?? report.status;
        const photoUrls = report.photo_paths.map((photoPath) =>
          supabase.storage.from('report-photos').getPublicUrl(photoPath).data.publicUrl);
        return <ReportDetailsDialog key={report.id} report={report} cityName="Bucaramanga"
          photoUrls={photoUrls} onClose={() => setSelectedReportId(null)}
          management={<section className="admin-dialog-management" aria-label="Administrar reporte">
            <h3>Gestión del reporte</h3>
            {error && <p className="admin-error" role="alert">{error}</p>}
            {message && <p className="admin-success" role="status">{message}</p>}
            <div className="admin-actions">
              {report.status === 'pendiente' && <>
                <button type="button" className="admin-action-confirm" disabled={busy}
                  onClick={() => void saveStatus(report, 'publicado')}>Confirmar y publicar</button>
                <button type="button" className="admin-action-reject" disabled={busy}
                  onClick={() => void saveStatus(report, 'rechazado')}>Rechazar</button>
              </>}
              {report.status === 'publicado' && <>
                <button type="button" className="admin-action-progress" disabled={busy}
                  onClick={() => void saveStatus(report, 'en_cuadrilla')}>Asignar a cuadrilla</button>
                <button type="button" className="admin-action-confirm" disabled={busy}
                  onClick={() => void saveStatus(report, 'reparado')}>Cerrar como reparado</button>
              </>}
              {report.status === 'en_cuadrilla' && <button type="button" className="admin-action-confirm" disabled={busy}
                onClick={() => void saveStatus(report, 'reparado')}>Cerrar como reparado</button>}
              {report.status === 'reparado' && <button type="button" className="admin-action-progress" disabled={busy}
                onClick={() => void saveStatus(report, 'en_cuadrilla')}>Reabrir atención</button>}
            </div>
            <div className="admin-update">
              <label className="sr-only" htmlFor={`status-${report.id}`}>Nuevo estado</label>
              <select id={`status-${report.id}`} value={nextStatus} disabled={busy}
                onChange={(event) => setSelectedStatuses((current) => ({ ...current, [report.id]: event.target.value as Status }))}>
                {STATUSES.filter((item) => item.value !== 'todos').map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
              <button type="button" className="admin-save-status" disabled={busy || nextStatus === report.status}
                onClick={() => void saveStatus(report, nextStatus)}>
                Guardar estado
              </button>
            </div>
          </section>} />;
      })()}
    </main>
  );
}

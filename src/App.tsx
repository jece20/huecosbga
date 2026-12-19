import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import MapView, { type MapBounds } from './components/MapView';
import Wizard from './components/Wizard';
import AccessPanel from './components/AccessPanel';
import AdminPanel from './components/AdminPanel';
import ReportDetailsDialog from './components/ReportDetailsDialog';
import { supabase } from './lib/supabase';
import { NEIGHBORHOOD_SUGGESTIONS } from './lib/neighborhoods';
import type { Category, City, Report, Status } from './types';

const STATUS_LABELS: Record<Status, string> = {
  pendiente: 'Pendiente',
  publicado: 'Publicado',
  en_cuadrilla: 'En cuadrilla',
  reparado: 'Reparado',
  rechazado: 'Rechazado',
};

const CATEGORY_LABELS: Record<Category, string> = {
  hueco: 'Hueco',
  grieta: 'Grieta',
  tapa: 'Tapa o rejilla',
  anden: 'Andén roto',
};
const SEVERITY_LABELS = ['Leve', 'Importante', 'Peligroso'];
export default function App() {
  return window.location.pathname.replace(/\/+$/, '') === '/admin' ? <AdminPanel /> : <PublicApp />;
}

function PublicApp() {
  const [reports, setReports] = useState<Report[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selectedCity, setSelectedCity] = useState('all');
  const [selectedNeighborhood, setSelectedNeighborhood] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [onlyVisibleArea, setOnlyVisibleArea] = useState(false);
  const [mapBounds, setMapBounds] = useState<MapBounds | null>(null);

  const load = useCallback(async () => {
    try {
      const [reportResult, cityResult] = await Promise.all([
        supabase.from('public_reports').select('*').order('created_at', { ascending: false }).limit(1000),
        supabase.from('cities').select('id, name, slug').eq('active', true).order('name'),
      ]);
      if (reportResult.error) throw reportResult.error;
      if (cityResult.error) throw cityResult.error;
      setReports((reportResult.data ?? []) as Report[]);
      setCities((cityResult.data ?? []) as City[]);
      setLoadError('');
    } catch (error) {
      console.error('No se pudieron cargar los reportes', error);
      setLoadError('No pudimos cargar los reportes. Revisa la conexión e inténtalo de nuevo.');
    }
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => { void load(); };
    const interval = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, [load]);

  useEffect(() => {
    let active = true;
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) console.error('No se pudo consultar la sesión', error);
      setSession(data.session);
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    setIsAdmin(false);
    if (!session) return () => { active = false; };

    void supabase.from('admin_users')
      .select('user_id')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error('No se pudo verificar el acceso de administración', error);
          setLoadError('No se pudo verificar si tu cuenta tiene permisos de administración.');
          return;
        }
        setIsAdmin(Boolean(data));
      });

    return () => { active = false; };
  }, [session]);

  const filteredReports = useMemo(() => reports.filter((report) =>
    (selectedCity === 'all' || report.city_id === Number(selectedCity))
    && (selectedNeighborhood === 'all' || report.neighborhood === selectedNeighborhood)
    && (selectedStatus === 'all' || report.status === selectedStatus)
    && (selectedCategory === 'all' || report.category === selectedCategory)),
  [reports, selectedCity, selectedNeighborhood, selectedStatus, selectedCategory]);

  const neighborhoodOptions = useMemo(() =>
    [...new Set([...NEIGHBORHOOD_SUGGESTIONS, ...reports.map((report) => report.neighborhood).filter((value): value is string => Boolean(value))])]
      .sort((a, b) => a.localeCompare(b, 'es')),
  [reports]);

  const historyReports = useMemo(() => {
    if (!onlyVisibleArea || !mapBounds) return filteredReports;
    return filteredReports.filter((report) =>
      report.lng >= mapBounds.west && report.lng <= mapBounds.east
      && report.lat >= mapBounds.south && report.lat <= mapBounds.north);
  }, [filteredReports, mapBounds, onlyVisibleArea]);

  const historyGroups = useMemo(() => {
    const groups = new Map<string, Report[]>();
    const sorted = [...historyReports].sort((a, b) =>
      (a.neighborhood ?? 'Barrio por confirmar').localeCompare(b.neighborhood ?? 'Barrio por confirmar', 'es')
      || b.created_at.localeCompare(a.created_at));
    for (const report of sorted) {
      const neighborhood = report.neighborhood || 'Barrio por confirmar';
      const group = groups.get(neighborhood) ?? [];
      group.push(report);
      groups.set(neighborhood, group);
    }
    return [...groups.entries()];
  }, [historyReports]);

  const activeCount = filteredReports.filter((report) => report.status !== 'reparado').length;
  const repairedCount = filteredReports.filter((report) => report.status === 'reparado').length;

  function startReport() {
    setWizardOpen(true);
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setLoadError('No se pudo cerrar la sesión. Inténtalo de nuevo.');
  }

  return (
    <div className="app">
      <MapView reports={filteredReports} onBoundsChange={setMapBounds} onReportClick={setSelectedReportId} />
      <header className="bar">
        <b>Huecos BGA</b>
        <span className="city-tagline">Bucaramanga · Ciudad de los parques</span>
        <span>{activeCount} por reparar · {repairedCount} reparados</span>
        <span className="live-status">Actualización automática cada 30 s</span>
      </header>

      <div className="map-account">
        {isAdmin && <a className="account-button admin-entry" href="/admin">Administrar reportes</a>}
        {session
          ? <button className="account-button" type="button" onClick={() => void signOut()}>Cerrar sesión</button>
          : <button className="account-button" type="button" onClick={() => setAccessOpen(true)}>Ingresar</button>}
      </div>
      {!historyOpen && (
        <button className="history-toggle" type="button" onClick={() => setHistoryOpen(true)}>
          Ver historial ({historyReports.length})
        </button>
      )}

      <section className="explore-filters" aria-label="Filtros de reportes">
        <label>
          <span>Municipio</span>
          <select value={selectedCity} onChange={(event) => setSelectedCity(event.target.value)}>
            <option value="all">Todas</option>
            {cities.map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}
          </select>
        </label>
        <label>
          <span>Barrio</span>
          <select value={selectedNeighborhood} onChange={(event) => setSelectedNeighborhood(event.target.value)}>
            <option value="all">Todos</option>
            {neighborhoodOptions.map((neighborhood) => <option key={neighborhood} value={neighborhood}>{neighborhood}</option>)}
          </select>
        </label>
        <label>
          <span>Estado</span>
          <select value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value)}>
            <option value="all">Todos</option>
            {(['pendiente', 'publicado', 'en_cuadrilla', 'reparado'] as Status[]).map((status) => (
              <option key={status} value={status}>{STATUS_LABELS[status]}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Tipo</span>
          <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
            <option value="all">Todos</option>
            {(Object.keys(CATEGORY_LABELS) as Category[]).map((category) => (
              <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>
            ))}
          </select>
        </label>
        <label className="area-filter" title="Filtra el historial por el área visible del mapa">
          <input type="checkbox" checked={onlyVisibleArea} onChange={(event) => setOnlyVisibleArea(event.target.checked)} />
          <span>Solo zona visible</span>
        </label>
      </section>

      {loadError && <p className="map-message" role="alert">{loadError}</p>}

      {historyOpen && (
        <aside className="history-panel" aria-label="Historial de reportes">
          <div className="history-heading">
            <div>
              <h1>Reportes</h1>
              <p>{historyReports.length} en el historial</p>
            </div>
            <button type="button" onClick={() => setHistoryOpen(false)} aria-label="Cerrar historial">×</button>
          </div>
          {historyReports.length === 0
            ? <p className="history-empty">No hay reportes que coincidan con estos filtros.</p>
            : <div className="history-list">
              {historyGroups.map(([neighborhood, groupReports]) => (
                <section className="history-group" key={neighborhood}>
                  <h2>{neighborhood}</h2>
                  {groupReports.map((report) => {
                    const firstPhotoPath = report.photo_paths?.[0] ?? report.photo_path;
                    const photoUrl = firstPhotoPath
                      ? supabase.storage.from('report-photos').getPublicUrl(firstPhotoPath).data.publicUrl
                      : '';
                    const cityName = cities.find((city) => city.id === report.city_id)?.name ?? 'Bucaramanga';
                    return (
                      <button className="history-card" type="button" key={report.id}
                        onClick={() => setSelectedReportId(report.id)}
                        aria-label={`Abrir reporte de ${CATEGORY_LABELS[report.category]} en ${report.neighborhood || cityName}`}>
                        {photoUrl && <img src={photoUrl} alt={`Foto del reporte de ${CATEGORY_LABELS[report.category]}`} />}
                        <div className="history-card-content">
                          <div className="history-card-heading">
                            <h3>{CATEGORY_LABELS[report.category]}</h3>
                            <span className={`status-badge status-${report.status}`}>{STATUS_LABELS[report.status]}</span>
                          </div>
                          <p>{cityName} · {SEVERITY_LABELS[report.severity - 1]} ({report.severity}/3)</p>
                          {report.street_address && <p>{report.street_address}</p>}
                          {report.address_hint && <p>{report.address_hint}</p>}
                          <time dateTime={report.created_at}>{new Date(report.created_at).toLocaleString('es-CO')}</time>
                        </div>
                      </button>
                    );
                  })}
                </section>
              ))}
            </div>}
        </aside>
      )}

      {selectedReportId && (() => {
        const report = reports.find((item) => item.id === selectedReportId);
        if (!report) return null;
        const photoPaths = report.photo_paths?.length ? report.photo_paths : report.photo_path ? [report.photo_path] : [];
        const photoUrls = photoPaths.map((path) =>
          supabase.storage.from('report-photos').getPublicUrl(path).data.publicUrl);
        return <ReportDetailsDialog key={report.id} report={report}
          cityName={cities.find((city) => city.id === report.city_id)?.name ?? 'Bucaramanga'}
          photoUrls={photoUrls} onClose={() => setSelectedReportId(null)}
          management={isAdmin
            ? <a className="report-dialog-admin-link" href="/admin">Gestionar reportes en el panel de administración →</a>
            : undefined} />;
      })()}

      <button className="fab" onClick={startReport}>Reportar un daño vial</button>
      {accessOpen && <AccessPanel onClose={() => setAccessOpen(false)} onAuthenticated={() => {
        setAccessOpen(false);
      }} onGuest={() => {
        setAccessOpen(false);
        setWizardOpen(true);
      }} />}
      {wizardOpen && <Wizard authenticated={Boolean(session)} onClose={() => setWizardOpen(false)} onDone={() => {
        setWizardOpen(false);
        void load();
      }} />}
    </div>
  );
}

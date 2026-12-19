import { useEffect, useRef, type ReactNode } from 'react';
import PhotoCarousel from './PhotoCarousel';
import type { Category, Status } from '../types';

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

interface ReportDetails {
  id: string;
  category: Category;
  severity: number;
  status: Status;
  neighborhood: string | null;
  street_address: string | null;
  address_hint: string | null;
  lat: number;
  lng: number;
  created_at: string;
  confirmations?: number;
}

export default function ReportDetailsDialog({ report, cityName, photoUrls, management, onClose }: {
  report: ReportDetails;
  cityName: string;
  photoUrls: string[];
  management?: ReactNode;
  onClose: () => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    closeButton.current?.focus();
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      previousFocus?.focus();
    };
  }, []);

  return (
    <div className="report-dialog-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-dialog-title">
        <header className="report-dialog-header">
          <div>
            <span className="report-dialog-kicker">Reporte ciudadano</span>
            <h2 id="report-dialog-title">{CATEGORY_LABELS[report.category]}</h2>
          </div>
          <button ref={closeButton} type="button" className="report-dialog-close" onClick={onClose} aria-label="Cerrar detalle">×</button>
        </header>

        <div className="report-dialog-content">
          {photoUrls.length > 0
            ? <PhotoCarousel photoUrls={photoUrls} label={`${CATEGORY_LABELS[report.category]} · ${report.neighborhood || 'reporte ciudadano'}`} />
            : <p className="report-dialog-photo-note">Este reporte no tiene fotos adjuntas disponibles.</p>}

          <div className="report-dialog-status">
            <span className={`status-badge status-${report.status}`}>{STATUS_LABELS[report.status]}</span>
            <span>{SEVERITY_LABELS[report.severity - 1] ?? 'Sin nivel'} · Gravedad {report.severity}/3</span>
          </div>

          <dl className="report-dialog-details">
            <div><dt>Municipio</dt><dd>{cityName}</dd></div>
            <div><dt>Barrio</dt><dd>{report.neighborhood || 'Por confirmar'}</dd></div>
            {report.street_address && <div><dt>Dirección</dt><dd>{report.street_address}</dd></div>}
            {report.address_hint && <div><dt>Referencia</dt><dd>{report.address_hint}</dd></div>}
            {typeof report.confirmations === 'number' && <div><dt>Confirmaciones</dt><dd>{report.confirmations}</dd></div>}
            <div><dt>Reportado</dt><dd><time dateTime={report.created_at}>{new Date(report.created_at).toLocaleString('es-CO')}</time></dd></div>
          </dl>

          <a className="report-dialog-map-link" href={`https://www.google.com/maps?q=${report.lat},${report.lng}`}
            target="_blank" rel="noreferrer">Abrir ubicación en el mapa ↗</a>
          {management}
        </div>
      </section>
    </div>
  );
}

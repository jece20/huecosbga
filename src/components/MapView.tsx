import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { BUCARAMANGA, type Report } from '../types';

export const MAP_STYLE: string = import.meta.env.VITE_MAP_STYLE || 'https://tiles.openfreemap.org/styles/liberty';
const COLOR: Record<string, string> = { pendiente: '#d6a52e', publicado: '#2c9a63', en_cuadrilla: '#4d8c50', reparado: '#1f694c' };

export interface MapBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export default function MapView({ reports, onBoundsChange, onReportClick }: {
  reports: Report[];
  onBoundsChange?: (bounds: MapBounds) => void;
  onReportClick?: (reportId: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const boundsCallback = useRef(onBoundsChange);
  const reportClickCallback = useRef(onReportClick);

  useEffect(() => {
    boundsCallback.current = onBoundsChange;
  }, [onBoundsChange]);

  useEffect(() => {
    reportClickCallback.current = onReportClick;
  }, [onReportClick]);

  useEffect(() => {
    const m = new maplibregl.Map({ container: el.current!, style: MAP_STYLE, center: [BUCARAMANGA.lng, BUCARAMANGA.lat], zoom: BUCARAMANGA.zoom });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right');
    const reportBounds = () => {
      const bounds = m.getBounds();
      boundsCallback.current?.({
        west: bounds.getWest(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        north: bounds.getNorth(),
      });
    };
    m.on('load', () => {
      m.addSource('reports', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'reports', type: 'circle', source: 'reports', paint: {
        'circle-radius': ['match', ['get', 'severity'], 3, 11, 2, 9, 7],
        'circle-color': ['get', 'color'], 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
      m.on('click', 'reports', (event) => {
        const reportId = event.features?.[0]?.properties?.id;
        if (typeof reportId === 'string') reportClickCallback.current?.(reportId);
      });
      m.on('mouseenter', 'reports', () => { m.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', 'reports', () => { m.getCanvas().style.cursor = ''; });
      reportBounds();
    });
    m.on('moveend', reportBounds);
    map.current = m;
    return () => m.remove();
  }, []);

  useEffect(() => {
    const m = map.current; if (!m) return;
    const data = { type: 'FeatureCollection' as const, features: reports.map((r) => ({
      type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [r.lng, r.lat] },
      properties: { id: r.id, severity: r.severity, color: COLOR[r.status] ?? '#8d99a6' } })) };
    const apply = () => (m.getSource('reports') as maplibregl.GeoJSONSource | undefined)?.setData(data);
    if (m.getSource('reports')) apply(); else m.once('load', apply);
  }, [reports]);

  return <div ref={el} className="map" />;
}

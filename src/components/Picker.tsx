import { useEffect, useRef, useState, type FormEvent } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MAP_STYLE } from './MapView';

export interface Pos { lat: number; lng: number }

// Mapa con pin arrastrable. También se puede tocar el mapa o buscar una dirección.
export default function Picker({ value, onChange }: { value: Pos; onChange: (p: Pos) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const pin = useRef<maplibregl.Marker | null>(null);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    const m = new maplibregl.Map({ container: el.current!, style: MAP_STYLE, center: [value.lng, value.lat], zoom: 17 });
    const k = new maplibregl.Marker({ draggable: true, color: '#d64545' }).setLngLat([value.lng, value.lat]).addTo(m);
    k.on('dragend', () => { const p = k.getLngLat(); onChange({ lat: p.lat, lng: p.lng }); });
    m.on('click', (e) => { k.setLngLat(e.lngLat); onChange({ lat: e.lngLat.lat, lng: e.lngLat.lng }); });
    map.current = m; pin.current = k;
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    pin.current?.setLngLat([value.lng, value.lat]);
    map.current?.easeTo({ center: [value.lng, value.lat], duration: 300 });
  }, [value.lat, value.lng]);

  // Solo al enviar el formulario (no autocompleta): cumple la política de uso de Nominatim.
  async function search(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!q.trim()) return;
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=co&q=${encodeURIComponent(q + ', Bucaramanga')}`;
      const r = await (await fetch(url)).json();
      if (r[0]) onChange({ lat: Number(r[0].lat), lng: Number(r[0].lon) });
      else setErr('No encontramos esa dirección. Mueve el pin sobre el mapa.');
    } catch { setErr('Búsqueda no disponible. Mueve el pin sobre el mapa.'); }
  }

  return (
    <div className="picker">
      <form onSubmit={search} className="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escribe una dirección o cruce" aria-label="Escribir dirección o cruce" />
        <button type="submit">Buscar</button>
      </form>
      {err && <p className="err">{err}</p>}
      <div ref={el} className="picker-map" />
      <p className="hint">Busca la dirección o toca el mapa para ubicar el punto; confirma que el pin quede sobre el daño.</p>
    </div>
  );
}

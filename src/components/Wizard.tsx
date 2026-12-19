import { useEffect, useRef, useState } from 'react';
import Picker, { type Pos } from './Picker';
import { supabase } from '../lib/supabase';
import { compress } from '../lib/image';
import { deviceId } from '../lib/device';
import { NEIGHBORHOOD_SUGGESTIONS } from '../lib/neighborhoods';
import { BUCARAMANGA, type Category } from '../types';

const CATS: [Category, string][] = [['hueco', 'Hueco'], ['grieta', 'Grieta'], ['tapa', 'Tapa o rejilla'], ['anden', 'Andén roto']];
const MAX_PHOTOS = 5;
function bogotaDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
}

function readGuestReportsToday() {
  try {
    const saved = JSON.parse(localStorage.getItem('guest_reports_today') ?? '{}') as { date?: string; count?: number };
    return saved.date === bogotaDate() && Number.isInteger(saved.count) ? saved.count! : 0;
  } catch {
    return 0;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('No se pudo preparar la foto. Inténtalo de nuevo.'));
        return;
      }
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(new Error('No se pudo leer la foto seleccionada.'));
    reader.readAsDataURL(blob);
  });
}

function PhotoPreview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return (
    <div className="photo-preview">
      {url && <img src={url} alt={`Foto seleccionada: ${file.name}`} />}
      <button type="button" onClick={onRemove} aria-label={`Quitar ${file.name}`}>Quitar</button>
    </div>
  );
}

export default function Wizard({ onClose, onDone, authenticated }: {
  onClose: () => void;
  onDone: () => void;
  authenticated: boolean;
}) {
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [pos, setPos] = useState<Pos>({ lat: BUCARAMANGA.lat, lng: BUCARAMANGA.lng });
  const [gps, setGps] = useState<(Pos & { acc: number }) | null>(null);
  const [category, setCategory] = useState<Category>('hueco');
  const [severity, setSeverity] = useState<1 | 2 | 3>(2);
  const [hint, setHint] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [guestReportsToday, setGuestReportsToday] = useState(readGuestReportsToday);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  function addFiles(selected: FileList | null) {
    if (!selected?.length) return;
    const remaining = MAX_PHOTOS - files.length;
    setFiles((current) => [...current, ...Array.from(selected).slice(0, remaining)]);
    setMsg(selected.length > remaining ? `Puedes adjuntar máximo ${MAX_PHOTOS} fotos.` : '');
  }

  // El GPS se toma al abrir el reporte, es decir, cuando la persona está en el lugar.
  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (p) => { const g = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) }; setGps(g); setPos(g); },
      () => {}, { enableHighAccuracy: true, timeout: 10000 });
  }, []);

  async function submit() {
    setBusy(true); setMsg('');
    try {
      const encodedPhotos: string[] = [];
      for (const f of files) {
        const compressedPhoto = await compress(f);
        if (compressedPhoto.size > 2 * 1024 * 1024) {
          throw new Error('Una de las fotos supera el límite de 2 MB después de comprimir.');
        }
        encodedPhotos.push(await blobToBase64(compressedPhoto));
      }
      if (encodedPhotos.reduce((total, photo) => total + photo.length, 0) > 5_500_000) {
        throw new Error('Las fotos comprimidas superan el límite combinado de 4 MB. Elimina alguna foto e inténtalo de nuevo.');
      }
      const { data, error } = await supabase.functions.invoke('submit-report', {
        body: {
          ...pos,
          category,
          severity,
          photos: encodedPhotos,
          neighborhood,
          street_address: streetAddress,
          address_hint: hint || null,
          device_id: deviceId(),
          gps: gps && { lat: gps.lat, lng: gps.lng },
        },
      });
      if (error) throw error;
      setMsg(data.message);
      if (data.status === 'pendiente' || data.status === 'confirmado') {
        if (!authenticated && data.status === 'pendiente') {
          const nextCount = guestReportsToday + 1;
          setGuestReportsToday(nextCount);
          try {
            localStorage.setItem('guest_reports_today', JSON.stringify({ date: bogotaDate(), count: nextCount }));
          } catch (storageError) {
            console.warn('No se pudo guardar el contador local de reportes', storageError);
          }
        }
        setTimeout(onDone, 2200);
      }
      if (data.status === 'limite' || data.status === 'fuera_de_zona' || data.status === 'invalido' || data.status === 'rechazado') {
        setMsg(data.message);
      }
    } catch (error) {
      console.error('No se pudo enviar el reporte', error);
      setMsg(error instanceof Error ? error.message : 'No se pudo enviar el reporte. Revisa tu conexión e intenta de nuevo.');
    }
    finally { setBusy(false); }
  }

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label="Reportar hueco">
      <div className="sheet-head">
        <button onClick={onClose} aria-label="Cerrar">✕</button>
        <b>{['Foto del hueco', 'Ubicación exacta', 'Detalles'][step]}</b>
        <span>{step + 1}/3</span>
      </div>

      {step === 0 && (<div className="body">
        <p className="hint">Agrega de 1 a {MAX_PHOTOS} fotos. Puedes reportar sin cuenta hasta 3 veces al día; con cuenta no aplicamos ese límite.</p>
        <div className="photo-actions">
          <button type="button" onClick={() => cameraInput.current?.click()} disabled={files.length >= MAX_PHOTOS}>Tomar foto</button>
          <button type="button" onClick={() => galleryInput.current?.click()} disabled={files.length >= MAX_PHOTOS}>Elegir de galería</button>
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden
            onChange={(e) => { addFiles(e.target.files); e.currentTarget.value = ''; }} />
          <input ref={galleryInput} type="file" accept="image/*" multiple hidden
            onChange={(e) => { addFiles(e.target.files); e.currentTarget.value = ''; }} />
        </div>
        {files.length > 0 && (
          <div className="photo-grid">
            {files.map((file, i) => (
              <PhotoPreview key={`${file.name}-${file.lastModified}-${i}`} file={file}
                onRemove={() => setFiles((current) => current.filter((_, index) => index !== i))} />
            ))}
          </div>
        )}
        {msg && <p className="err" role="status">{msg}</p>}
        <p className="hint">Un administrador revisará cada reporte antes de confirmarlo en el mapa.</p>
      </div>)}

      {step === 1 && (<div className="body">
        <Picker value={pos} onChange={setPos} />
        <p className="hint">{gps ? `GPS con precisión de ±${gps.acc} m. ` : 'Sin GPS. '}Arrastra el pin hasta el hueco.</p>
      </div>)}

      {step === 2 && (<div className="body">
        <div className="chips" role="radiogroup" aria-label="Tipo">
          {CATS.map(([v, l]) => <button key={v} className={category === v ? 'on' : ''} onClick={() => setCategory(v)}>{l}</button>)}
        </div>
        <div className="chips" role="radiogroup" aria-label="Gravedad">
          {([1, 2, 3] as const).map((n) => <button key={n} className={severity === n ? 'on' : ''} onClick={() => setSeverity(n)}>{['Leve', 'Importante', 'Peligroso'][n - 1]}</button>)}
        </div>
        <label className="field-label" htmlFor="report-neighborhood">Barrio</label>
        <input id="report-neighborhood" className="text" list="bga-neighborhoods" value={neighborhood} maxLength={80}
          onChange={(e) => setNeighborhood(e.target.value)} placeholder="Ej. Cabecera del Llano" required />
        <datalist id="bga-neighborhoods">
          {NEIGHBORHOOD_SUGGESTIONS.map((item) => <option key={item} value={item} />)}
        </datalist>
        <label className="field-label" htmlFor="report-address">Dirección o cruce</label>
        <input id="report-address" className="text" value={streetAddress} maxLength={160}
          onChange={(e) => setStreetAddress(e.target.value)} placeholder="Ej. Calle 45 con Carrera 27" required />
        <label className="field-label" htmlFor="report-hint">Pista o referencia (opcional)</label>
        <input id="report-hint" className="text" value={hint} maxLength={140}
          onChange={(e) => setHint(e.target.value)} placeholder="Frente al parque, junto al colegio…" />
        {!authenticated && <p className="hint">Te quedan hasta {Math.max(0, 3 - guestReportsToday)} reportes hoy sin cuenta. Inicia sesión para ampliar el límite.</p>}
        {msg && <p className="msg" role="status">{msg}</p>}
      </div>)}

      <div className="foot">
        {step > 0 && <button className="ghost" onClick={() => setStep(step - 1)} disabled={busy}>Atrás</button>}
        {step < 2
          ? <button className="primary" disabled={step === 0 && files.length === 0} onClick={() => setStep(step + 1)}>Siguiente</button>
          : <button className="primary" disabled={busy || (step === 2 && (!neighborhood.trim() || !streetAddress.trim()))} onClick={submit}>{busy ? 'Enviando…' : 'Enviar reporte'}</button>}
      </div>
    </div>
  );
}

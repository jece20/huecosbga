// Identificador anónimo del dispositivo (sin registro). Sirve para límites anti-spam.
let fallbackDeviceId: string | null = null;

export function deviceId(): string {
  try {
    let id = localStorage.getItem('device_id');
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('device_id', id); }
    return id;
  } catch {
    if (!fallbackDeviceId) fallbackDeviceId = crypto.randomUUID();
    return fallbackDeviceId;
  }
}

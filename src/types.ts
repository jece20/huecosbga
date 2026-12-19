export type Category = 'hueco' | 'grieta' | 'tapa' | 'anden';
export type Status = 'pendiente' | 'publicado' | 'en_cuadrilla' | 'reparado' | 'rechazado';
export interface Report {
  id: string; city_id: number; lat: number; lng: number; category: Category; severity: 1 | 2 | 3;
  status: Status; confirmations: number; photo_path: string | null; photo_paths: string[];
  neighborhood: string | null; street_address: string | null;
  address_hint: string | null; created_at: string;
}
export interface City { id: number; name: string; slug: string }
export const BUCARAMANGA = { lng: -73.1198, lat: 7.1254, zoom: 13 };

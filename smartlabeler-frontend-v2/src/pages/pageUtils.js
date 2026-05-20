import { ApiError } from "../api/api";
export const asArray = (v) => Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : Array.isArray(v?.data) ? v.data : Array.isArray(v?.results) ? v.results : Array.isArray(v?.images) ? v.images : Array.isArray(v?.selected_images) ? v.selected_images : Array.isArray(v?.selectedImages) ? v.selectedImages : Array.isArray(v?.data?.selected_images) ? v.data.selected_images : Array.isArray(v?.data?.selectedImages) ? v.data.selectedImages : Array.isArray(v?.value) ? v.value : [];
export const displayValue = (v, fallback='—') => {
  if(v === null || v === undefined || v === '') return fallback;
  if(typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
  if(Array.isArray(v)) return v.length ? `${v.length} items` : '0';
  if(typeof v === 'object') return v.status ?? v.state ?? v.message ?? v.name ?? v.version ?? v.value ?? v.count ?? v.total ?? JSON.stringify(v);
  return String(v);
};
export const countValue = (v) => {
  if(typeof v === 'number') return v;
  const raw = v?.count ?? v?.total ?? v?.value ?? v?.data;
  if(typeof raw === 'number' || typeof raw === 'string') return raw;
  if(Array.isArray(raw)) return raw.length;
  if(Array.isArray(v)) return v.length;
  return '—';
};
export const getAccuracy = (m) => displayValue(m?.accuracy ?? m?.Accuracy ?? m?.metrics?.accuracy ?? m?.data?.accuracy ?? m?.data?.Accuracy);
export const getLabel = (p) => displayValue(p?.predictedLabel ?? p?.predictedClass ?? p?.label ?? p?.class ?? p?.prediction);
export const getConfidence = (p) => { const v=p?.confidence ?? p?.probability ?? p?.score; return typeof v==='number' ? `${Math.round((v<=1?v*100:v)*100)/100}%` : displayValue(v); };
export const msg = (e) => e instanceof ApiError || e?.message ? e.message : 'Unexpected error';
export const idOf = (x) => x?.id ?? x?.imageId ?? x?.Id;

export const normalizeId = (v) => v === null || v === undefined ? "" : String(v);

export const BASE_URL = "https://smartlabelers.runasp.net/api";
export const BACKEND_ORIGIN = BASE_URL.replace(/\/api\/?$/, "");
const TOKEN_KEY = "smartlabeler_token";

export function getToken(){ return localStorage.getItem(TOKEN_KEY); }
export function setToken(token){ token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); }

function flattenErrors(data){
  if(!data) return "Unexpected error";
  if(typeof data === "string") return data;
  if(data.message) return data.message;
  if(data.title && !data.errors) return data.title;
  if(data.errors){
    if(Array.isArray(data.errors)) return data.errors.join("\n");
    return Object.entries(data.errors).map(([k,v]) => `${k}: ${Array.isArray(v)?v.join(", "):v}`).join("\n");
  }
  return JSON.stringify(data);
}

function withQuery(path, params = {}){
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if(v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  });
  const q = qs.toString();
  return q ? `${path}?${q}` : path;
}

export class ApiError extends Error{
  constructor(message, status, details){ super(message); this.name="ApiError"; this.status=status; this.details=details; }
}

export async function request(path, { method="GET", body, formData, auth=true } = {}){
  const headers = {};
  if(auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;
  const init = { method, headers };
  if(formData) init.body = formData;
  else if(body !== undefined){ headers["Content-Type"] = "application/json"; init.body = JSON.stringify(body); }
  let res;
  try { res = await fetch(`${BASE_URL}${path}`, init); }
  catch { throw new ApiError("Cannot connect to backend. Check CORS, network, or server availability.", 0); }

  const type = res.headers.get("content-type") || "";
  const data = type.includes("application/json") ? await res.json().catch(()=>null) : await res.text().catch(()=>"");
  if(res.status === 401){
    if(auth && getToken()){
      setToken(null);
      window.dispatchEvent(new CustomEvent("smartlabeler:unauthorized"));
      throw new ApiError("Session expired. Please sign in again.", 401, data);
    }
    throw new ApiError(flattenErrors(data) || "Unauthorized request.", 401, data);
  }
  if(!res.ok) throw new ApiError(flattenErrors(data), res.status, data);
  return data || null;
}

export async function download(path, filename = "download") {
  const headers = {};
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, { method: "GET", headers });
  } catch {
    throw new ApiError("Cannot connect to backend. Check CORS, network, or server availability.", 0);
  }
  if (res.status === 401) {
    setToken(null);
    window.dispatchEvent(new CustomEvent("smartlabeler:unauthorized"));
    throw new ApiError("Session expired. Please sign in again.", 401);
  }
  if (!res.ok) {
    const type = res.headers.get("content-type") || "";
    const data = type.includes("application/json") ? await res.json().catch(() => null) : await res.text().catch(() => "");
    throw new ApiError(flattenErrors(data), res.status, data);
  }
  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") || "";
  const match = cd.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i);
  const finalName = match ? decodeURIComponent(match[1].replace(/"/g, "")) : filename;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = finalName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { filename: finalName, size: blob.size };
}

const formWithFiles = (files) => { const fd = new FormData(); Array.from(files || []).forEach(f => fd.append("Files", f)); return fd; };

export const authApi = {
  register: (body) => request("/Auth/register", { method:"POST", body, auth:false }),
  login: (body) => request("/Auth/login", { method:"POST", body, auth:false }),
  refreshToken: (body) => request("/Auth/refresh-token", { method:"POST", body }),
  logout: () => request("/Auth/logout", { method:"POST" }),
  me: () => request("/Auth/me"),
  changePassword: (body) => request("/Auth/change-password", { method:"PUT", body }),
  forgotPassword: (body) => request("/Auth/forgot-password", { method:"POST", body, auth:false }),
  resetPassword: (body) => request("/Auth/reset-password", { method:"POST", body, auth:false }),
};

export const imagesApi = {
  upload: (files) => request("/Images/upload", { method:"POST", formData:formWithFiles(files) }),
  list: (params={}) => request(withQuery("/Images", params)),
  get: (id) => request(`/Images/${id}`),
  delete: (id) => request(`/Images/${id}`, { method:"DELETE" }),
  labeled: (params={}) => request(withQuery("/Images/labeled", params)),
  unlabeled: (params={}) => request(withQuery("/Images/unlabeled", params)),
  count: () => request("/Images/count"),
  labeledCount: () => request("/Images/labeled/count"),
  unlabeledCount: () => request("/Images/unlabeled/count"),
};

export async function fetchAllImages({ filter="all", pageSize=100 } = {}){
  const endpoint = filter === "labeled" ? imagesApi.labeled : filter === "unlabeled" ? imagesApi.unlabeled : imagesApi.list;
  const all = [];
  for(let pageNumber = 1; pageNumber <= 100; pageNumber += 1){
    const response = await endpoint({ PageNumber: pageNumber, PageSize: pageSize });
    const page = Array.isArray(response) ? response : Array.isArray(response?.items) ? response.items : Array.isArray(response?.data) ? response.data : Array.isArray(response?.results) ? response.results : Array.isArray(response?.images) ? response.images : Array.isArray(response?.value) ? response.value : [];
    all.push(...page);
    const total = response?.totalCount ?? response?.total ?? response?.count;
    if(page.length < pageSize) break;
    if(typeof total === "number" && all.length >= total) break;
  }
  return all;
}

export const labelingApi = {
  next: () => request("/Labeling/next"),
  submit: (body) => request("/Labeling/submit", { method:"POST", body }),
  update: (imageId, body) => request(`/Labeling/${imageId}`, { method:"PUT", body }),
  remove: (imageId) => request(`/Labeling/${imageId}`, { method:"DELETE" }),
  history: () => request("/Labeling/history"),
  exportCsv: () => download("/Labeling/export-csv", "smartlabeler-labels.csv"),
};
export const modelApi = {
  predict: (imageId, body) => request(`/Model/predict/${imageId}`, { method:"POST", body: body || {} }),
  retrain: (body) => request("/Model/retrain", { method:"POST", body: body || undefined }),
  uncertainImages: (images=[]) => {
    const payload = Array.isArray(images) ? images : [];
    return request("/Model/uncertain-images", { method:"POST", body:{ images: payload } });
  },
  savedUncertain: () => request("/Model/saved-uncertain"),
  status: () => request("/Model/status"),
  metrics: () => request("/Model/metrics"),
  version: () => request("/Model/version"),
};
export const systemApi = { health: () => request("/System/health") };
export const usersApi = { list:()=>request("/Users"), get:(id)=>request(`/Users/${id}`), update:(id,body)=>request(`/Users/${id}`,{method:"PUT",body}), delete:(id)=>request(`/Users/${id}`,{method:"DELETE"}) };

export function pickToken(response){
  return response?.token
    || response?.jwtToken
    || response?.accessToken
    || response?.data?.token
    || response?.data?.jwtToken
    || response?.data?.accessToken
    || response?.result?.token
    || response?.result?.jwtToken
    || response?.result?.accessToken
    || response?.value?.token
    || response?.value?.jwtToken
    || response?.value?.accessToken
    || "";
}

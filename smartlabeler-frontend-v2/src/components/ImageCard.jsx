import { BACKEND_ORIGIN } from "../api/api";

export const imageId = (img) => img?.id ?? img?.imageId ?? img?.imageID ?? img?.Id;
export const rawImageUrl = (img) => img?.url ?? img?.imageUrl ?? img?.ImageUrl ?? img?.fileUrl ?? img?.path ?? img?.imagePath ?? img?.src;
export const imageUrl = (img) => {
  const url = rawImageUrl(img);
  if (!url || typeof url !== "string") return "";
  if (/^(https?:|ftp:|data:|blob:)/i.test(url)) return url;
  if (url.startsWith("/")) return `${BACKEND_ORIGIN}${url}`;
  return `${BACKEND_ORIGIN}/${url}`;
};
export const imageName = (img) => img?.originalFileName ?? img?.fileName ?? img?.name ?? img?.originalName ?? `Image ${imageId(img) ?? ""}`;
export const toAiImageItem = (img) => {
  const id = imageId(img);
  const url = imageUrl(img);
  if (!id || !url || !/^https?:\/\//i.test(url)) return null;
  return { imageId: String(id), imageUrl: url, id: String(id), path: url };
};

export default function ImageCard({ image, children }) {
  const src = imageUrl(image);
  const labeled = image?.isLabeled ?? image?.labeled ?? image?.label !== undefined;
  return (
    <article className="image-card">
      <div className="image-media">
        {src ? <img src={src} alt={imageName(image)} /> : <div className="image-placeholder">No preview</div>}
        <span className={`status-badge ${labeled ? "ok" : "idle"}`}>{labeled ? "Labeled" : "Unlabeled"}</span>
      </div>
      <div className="image-body">
        <b title={imageName(image)}>{imageName(image)}</b>
        <div className="image-meta"><span>ID {imageId(image) ?? "—"}</span>{image?.entropyScore !== undefined && <span>Entropy {Number(image.entropyScore).toFixed(3)}</span>}</div>
        {image?.label !== undefined && <span className="pill">Label {String(image.label)}</span>}
        {children && <div className="card-actions">{children}</div>}
      </div>
    </article>
  );
}

import { useEffect, useMemo, useState } from "react";
import { imagesApi, fetchAllImages } from "../api/api";
import StatCard from "../components/StatCard";
import ImageCard, { imageId, imageName } from "../components/ImageCard";
import EmptyState from "../components/EmptyState";
import Spinner from "../components/Spinner";
import ConfirmDialog from "../components/ConfirmDialog";
import { asArray, countValue, msg } from "./pageUtils";
import { useToast } from "../hooks/useToast";

export default function Images() {
  const [filter, setFilter] = useState("all");
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [del, setDel] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkConfirm, setBulkConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();

  const selectedSet = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);
  const selectedImages = useMemo(
    () => items.filter((img) => selectedSet.has(String(imageId(img)))),
    [items, selectedSet]
  );
  const allVisibleSelected = items.length > 0 && selectedImages.length === items.length;

  async function load(f = filter) {
    setLoading(true);
    try {
      const [imgs, total, labeled, unlabeled] = await Promise.all([
        fetchAllImages({ filter: f }),
        imagesApi.count(),
        imagesApi.labeledCount(),
        imagesApi.unlabeledCount(),
      ]);
      setItems(asArray(imgs));
      setCounts({
        total: countValue(total),
        labeled: countValue(labeled),
        unlabeled: countValue(unlabeled),
      });
      setSelectedIds([]);
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(filter);
  }, [filter]);

  async function upload(files) {
    if (!files?.length) return;
    setUploading(true);
    try {
      await imagesApi.upload(files);
      toast.success("Images uploaded.");
      await load();
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setUploading(false);
    }
  }

  async function remove() {
    try {
      await imagesApi.delete(imageId(del));
      toast.success("Image deleted.");
      setDel(null);
      await load();
    } catch (e) {
      toast.error(msg(e));
    }
  }

  function toggleImage(img) {
    const id = imageId(img);
    if (id === undefined || id === null) return;
    setSelectedIds((prev) => {
      const key = String(id);
      return prev.map(String).includes(key) ? prev.filter((x) => String(x) !== key) : [...prev, id];
    });
  }

  function selectAllVisible() {
    setSelectedIds(allVisibleSelected ? [] : items.map(imageId).filter((id) => id !== undefined && id !== null));
  }

  async function bulkDelete() {
    const targets = bulkConfirm === "filtered" ? items : selectedImages;
    if (!targets.length) return;
    setDeleting(true);
    let success = 0;
    const failed = [];
    for (const img of targets) {
      try {
        await imagesApi.delete(imageId(img));
        success += 1;
      } catch (e) {
        failed.push(`${imageName(img)}: ${msg(e)}`);
      }
    }
    setDeleting(false);
    setBulkConfirm(null);
    setSelectedIds([]);
    if (success) toast.success(`Deleted ${success} image${success === 1 ? "" : "s"}.`);
    if (failed.length) toast.error(`Failed to delete ${failed.length} image${failed.length === 1 ? "" : "s"}.\n${failed.slice(0, 3).join("\n")}`);
    await load();
  }

  const confirmMessage = bulkConfirm === "filtered"
    ? `Delete all ${items.length} images currently shown by the ${filter} filter? This will call DELETE /api/Images/{id} for each image.`
    : `Delete ${selectedImages.length} selected image${selectedImages.length === 1 ? "" : "s"}? This will call DELETE /api/Images/{id} for each image.`;

  return (
    <section className="page">
      <div className="page-head">
        <h2>Images</h2>
        <button className="btn ghost" onClick={() => load()} disabled={loading || deleting}>Refresh</button>
      </div>

      <div className="stats">
        <StatCard label="Total" value={counts.total} />
        <StatCard label="Labeled" value={counts.labeled} />
        <StatCard label="Unlabeled" value={counts.unlabeled} />
      </div>

      <div
        className="upload-zone"
        onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files); }}
        onDragOver={(e) => e.preventDefault()}
      >
        <h3>Drag and drop images</h3>
        <p>Upload calls the backend with FormData field name <b>Files</b>.</p>
        <label className="btn primary">
          {uploading ? "Uploading..." : "Browse files"}
          <input hidden multiple type="file" accept="image/*" onChange={(e) => upload(e.target.files)} />
        </label>
      </div>

      <div className="filters">
        {["all", "labeled", "unlabeled"].map((f) => (
          <button key={f} className={`chip ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>

      <div className="bulk-toolbar">
        <div>
          <b>{selectedImages.length}</b> selected
          <span> · showing {items.length} {filter} image{items.length === 1 ? "" : "s"}</span>
        </div>
        <div className="row">
          <button className="btn ghost small" onClick={selectAllVisible} disabled={!items.length || loading || deleting}>
            {allVisibleSelected ? "Clear selection" : "Select all shown"}
          </button>
          <button className="btn danger small" onClick={() => setBulkConfirm("selected")} disabled={!selectedImages.length || deleting}>
            Delete selected
          </button>
          <button className="btn danger small" onClick={() => setBulkConfirm("filtered")} disabled={!items.length || deleting}>
            Delete all shown
          </button>
        </div>
      </div>

      {deleting && <div className="notice">Deleting images. Keep this page open until it finishes.</div>}

      {loading ? (
        <Spinner />
      ) : items.length ? (
        <div className="image-grid">
          {items.map((x, i) => {
            const id = imageId(x);
            const checked = selectedSet.has(String(id));
            return (
              <div key={id || i} className={`selectable-card ${checked ? "selected" : ""}`}>
                <label className="select-check">
                  <input type="checkbox" checked={checked} onChange={() => toggleImage(x)} />
                  Select
                </label>
                <ImageCard image={x}>
                  <button className="btn danger small" onClick={() => setDel(x)}>Delete</button>
                </ImageCard>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No images found" message="Try another filter or upload images." />
      )}

      <ConfirmDialog
        open={!!del}
        title="Delete image"
        message="This action calls DELETE /api/Images/{id}."
        onCancel={() => setDel(null)}
        onConfirm={remove}
      />
      <ConfirmDialog
        open={!!bulkConfirm}
        title="Delete images"
        message={confirmMessage}
        onCancel={() => setBulkConfirm(null)}
        onConfirm={bulkDelete}
      />
    </section>
  );
}

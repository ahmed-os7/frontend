import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { fetchAllImages, labelingApi, modelApi } from "../api/api";
import ImageCard, { imageId, imageUrl, toAiImageItem } from "../components/ImageCard";
import EmptyState from "../components/EmptyState";
import Spinner from "../components/Spinner";
import { asArray, idOf, msg, normalizeId } from "./pageUtils";
import { useToast } from "../hooks/useToast";

function mergeUncertainWithSource(response, sourceImages) {
  const selected = asArray(response);
  const sourceById = new Map(
    sourceImages
      .map((img) => [normalizeId(imageId(img)), img])
      .filter(([id]) => id)
  );

  return selected.map((item) => {
    const selectedId = normalizeId(item?.imageId ?? item?.id ?? item?.Id);
    const source = sourceById.get(selectedId) || {};
    const url = item?.imageUrl || item?.ImageUrl || item?.path || imageUrl(source);
    return {
      ...source,
      ...item,
      id: source.id ?? item?.id ?? item?.imageId ?? selectedId,
      imageId: selectedId,
      path: url,
      imageUrl: url,
      entropyScore: item?.entropyScore ?? item?.entropy ?? item?.score,
    };
  });
}

const CIFAR10_LABELS = [
  "airplane",
  "automobile / car",
  "bird",
  "cat",
  "deer",
  "dog",
  "frog",
  "horse",
  "ship",
  "truck",
];

function buildLabelPayload(current, currentId, label) {
  const id = normalizeId(currentId);
  const annotation = String(label);
  return {
    imageId: id,
    ImageId: id,
    imageUrl: imageUrl(current),
    ImageUrl: imageUrl(current),
    annotation,
    Annotation: annotation,
    humanLabel: Number(label),
    HumanLabel: Number(label),
    label: Number(label),
    Label: Number(label),
  };
}

function mergeQueue(existing, incoming) {
  const map = new Map();
  [...existing, ...incoming].forEach((img) => {
    const id = normalizeId(imageId(img) ?? img?.imageId ?? img?.id);
    if (id) map.set(id, img);
  });
  return Array.from(map.values());
}

export default function ActiveLearning() {
  const [next, setNext] = useState(null);
  const [label, setLabel] = useState("0");
  const [history, setHistory] = useState([]);
  const [uncertain, setUncertain] = useState([]);
  const [batchLabels, setBatchLabels] = useState({});
  const [loading, setLoading] = useState(false);
  const [uncertainLoading, setUncertainLoading] = useState(false);
  const [submittingAll, setSubmittingAll] = useState(false);
  const toast = useToast();
  const location = useLocation();

  const current = next?.image || next?.data || next;
  const currentId = imageId(current) || imageId(next) || next?.imageId || next?.data?.imageId;

  const queueIds = useMemo(() => uncertain.map((img) => normalizeId(imageId(img))).filter(Boolean), [uncertain]);
  const readyBatchCount = useMemo(() => queueIds.filter((id) => batchLabels[id] !== undefined && batchLabels[id] !== "").length, [queueIds, batchLabels]);

  async function getNext() {
    setLoading(true);
    try {
      setNext(await labelingApi.next());
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setLoading(false);
    }
  }

  async function loadHistory() {
    try {
      setHistory(asArray(await labelingApi.history()));
    } catch (e) {
      toast.error(msg(e));
    }
  }

  async function loadSavedUncertain() {
    setUncertainLoading(true);
    try {
      const [response, imgs] = await Promise.all([
        modelApi.savedUncertain(),
        fetchAllImages({ filter: "all" }).catch(() => []),
      ]);
      const results = mergeUncertainWithSource(response, asArray(imgs));
      setUncertain(results);
      toast.success(results.length ? `Loaded ${results.length} saved uncertain images from the backend.` : "No saved uncertain images found in the database.");
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setUncertainLoading(false);
    }
  }

  async function recomputeUncertainFromUnlabeled() {
    setUncertainLoading(true);
    try {
      const imgs = asArray(await fetchAllImages({ filter: "unlabeled" }));
      const payload = imgs.map(toAiImageItem).filter(Boolean);
      if (!payload.length) {
        setUncertain([]);
        toast.error("No valid image URLs available for uncertainty search.");
        return;
      }
      const response = await modelApi.uncertainImages(payload);
      const results = mergeUncertainWithSource(response, imgs);
      setUncertain((prev) => mergeQueue(prev, results));
      toast.success(results.length ? `Added ${results.length} uncertain images to the queue.` : "No uncertain images returned.");
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setUncertainLoading(false);
    }
  }

  async function exportCsv() {
    try {
      await labelingApi.exportCsv();
      toast.success("CSV export downloaded.");
    } catch (e) {
      toast.error(msg(e));
    }
  }

  useEffect(() => {
    loadHistory();
    const incoming = location.state?.uncertainImages;
    if (Array.isArray(incoming) && incoming.length) setUncertain((prev) => mergeQueue(prev, incoming));
    else loadSavedUncertain();
  }, [location.state]);

  useEffect(() => {
    setBatchLabels((prev) => {
      const nextLabels = { ...prev };
      uncertain.forEach((img) => {
        const id = normalizeId(imageId(img));
        if (id && nextLabels[id] === undefined) nextLabels[id] = "0";
      });
      Object.keys(nextLabels).forEach((id) => {
        if (!queueIds.includes(id)) delete nextLabels[id];
      });
      return nextLabels;
    });
  }, [uncertain, queueIds]);

  function selectForLabeling(img) {
    setNext(img);
    const id = normalizeId(imageId(img));
    if (id && batchLabels[id] !== undefined) setLabel(String(batchLabels[id]));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function removeFromUncertainQueue(id) {
    const normalized = normalizeId(id);
    setUncertain((currentQueue) => currentQueue.filter((img) => normalizeId(imageId(img)) !== normalized));
    setBatchLabels((prev) => {
      const copy = { ...prev };
      delete copy[normalized];
      return copy;
    });
  }

  async function submit() {
    if (!currentId) {
      toast.error("No image selected for labeling.");
      return;
    }
    try {
      await labelingApi.submit(buildLabelPayload(current, currentId, label));
      toast.success("Label submitted.");
      removeFromUncertainQueue(currentId);
      setNext(null);
      await loadHistory();
    } catch (e) {
      toast.error(msg(e));
    }
  }

  async function submitAllQueue() {
    const targets = uncertain.filter((img) => {
      const id = normalizeId(imageId(img));
      return id && batchLabels[id] !== undefined && batchLabels[id] !== "";
    });
    if (!targets.length) {
      toast.error("No uncertain images selected for batch labeling.");
      return;
    }

    setSubmittingAll(true);
    let success = 0;
    const failed = [];
    try {
      for (const img of targets) {
        const id = normalizeId(imageId(img));
        try {
          await labelingApi.submit(buildLabelPayload(img, id, batchLabels[id]));
          success += 1;
        } catch (e) {
          failed.push(`${id}: ${msg(e)}`);
        }
      }
      if (success) {
        toast.success(`Submitted ${success} label${success === 1 ? "" : "s"}.`);
        setUncertain((queue) => queue.filter((img) => {
          const id = normalizeId(imageId(img));
          return failed.some((f) => f.startsWith(`${id}:`));
        }));
        setNext(null);
        await loadHistory();
      }
      if (failed.length) toast.error(`Failed to submit ${failed.length} label${failed.length === 1 ? "" : "s"}.\n${failed.slice(0, 3).join("\n")}`);
    } finally {
      setSubmittingAll(false);
    }
  }

  async function update() {
    if (!currentId) {
      toast.error("No image selected for labeling.");
      return;
    }
    try {
      await labelingApi.update(currentId, buildLabelPayload(current, currentId, label));
      toast.success("Label updated.");
      await loadHistory();
    } catch (e) {
      toast.error(msg(e));
    }
  }

  async function remove() {
    if (!currentId) {
      toast.error("No image selected for labeling.");
      return;
    }
    try {
      await labelingApi.remove(currentId);
      toast.success("Label removed.");
      removeFromUncertainQueue(currentId);
      setNext(null);
      await loadHistory();
    } catch (e) {
      toast.error(msg(e));
    }
  }

  return (
    <section className="page">
      <div className="page-head">
        <div>
          <h2>Active Learning</h2>
          <p>Label uncertain samples returned by the model.</p>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={exportCsv}>Export labels CSV</button>
          <button className="btn ghost" onClick={() => { loadHistory(); loadSavedUncertain(); }}>Refresh</button>
        </div>
      </div>

      <div className="notice">
        CIFAR-10 labels: 0 airplane · 1 automobile/car · 2 bird · 3 cat · 4 deer · 5 dog · 6 frog · 7 horse · 8 ship · 9 truck
      </div>

      <div className="panel">
        <div className="page-head compact">
          <h3>Selected image to label</h3>
          <button className="btn" onClick={getNext}>Get backend next image</button>
        </div>
        {loading && <Spinner />}
        {current ? (
          <div className="label-workbench">
            <ImageCard image={current} />
            <label>Human label
              <select value={label} onChange={(e) => setLabel(e.target.value)}>
                {CIFAR10_LABELS.map((name, i) => <option key={i} value={i}>{i} - {name}</option>)}
              </select>
            </label>
            <div className="row wrap">
              <button className="btn primary" onClick={submit}>Submit label</button>
              <button className="btn" onClick={update}>Update label</button>
              <button className="btn danger" onClick={remove}>Remove label</button>
            </div>
          </div>
        ) : <EmptyState title="No image selected" message="Choose an uncertain image below, or ask the backend for the next image." />}
      </div>

      <div className="page-head compact">
        <div>
          <h3>Uncertain queue</h3>
          <p className="muted">Label one image, or assign labels to the whole queue and submit them together.</p>
        </div>
        <div className="row wrap">
          <button className="btn primary" onClick={loadSavedUncertain} disabled={uncertainLoading}>{uncertainLoading ? "Loading..." : "Load saved uncertain"}</button>
          <button className="btn" onClick={recomputeUncertainFromUnlabeled} disabled={uncertainLoading}>Recompute from unlabeled</button>
          <button className="btn" onClick={submitAllQueue} disabled={!uncertain.length || submittingAll}>{submittingAll ? "Submitting..." : `Submit all queue labels (${readyBatchCount})`}</button>
          <button className="btn ghost" onClick={() => setUncertain([])} disabled={!uncertain.length || submittingAll}>Clear queue</button>
        </div>
      </div>
      {uncertainLoading ? <Spinner /> : uncertain.length ? (
        <div className="image-grid">
          {uncertain.map((x, i) => {
            const id = normalizeId(imageId(x));
            return (
              <ImageCard key={id || i} image={x}>
                {x?.entropyScore !== undefined && <span className="pill">Entropy {Number(x.entropyScore).toFixed(4)}</span>}
                <label className="small-label">Label
                  <select value={batchLabels[id] ?? "0"} onChange={(e) => setBatchLabels((prev) => ({ ...prev, [id]: e.target.value }))}>
                    {CIFAR10_LABELS.map((name, labelId) => <option key={labelId} value={labelId}>{labelId} - {name}</option>)}
                  </select>
                </label>
                <button className="btn small primary" onClick={() => selectForLabeling(x)}>Label this image</button>
              </ImageCard>
            );
          })}
        </div>
      ) : <EmptyState title="No saved uncertain images" message="Run batch predictions first, or click Recompute from unlabeled to generate uncertain samples." />}

      <h3>Labeling history</h3>
      {history.length ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Image</th><th>Label</th><th>Date</th></tr></thead>
            <tbody>
              {history.map((h, i) => (
                <tr key={idOf(h) || i}>
                  <td>{String(h.imageId || h.ImageId || h.id || "—")}</td>
                  <td>{String(h.annotation ?? h.Annotation ?? h.label ?? h.Label ?? h.humanLabel ?? h.HumanLabel ?? "—")}</td>
                  <td>{String(h.createdAt || h.date || h.updatedAt || "—")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title="No labels submitted" message="Labeling activity will appear here." />}
    </section>
  );
}

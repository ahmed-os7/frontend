import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchAllImages, modelApi } from "../api/api";
import ImageCard, { imageId, imageUrl, toAiImageItem } from "../components/ImageCard";
import EmptyState from "../components/EmptyState";
import Spinner from "../components/Spinner";
import { asArray, getConfidence, getLabel, msg, normalizeId } from "./pageUtils";
import { useToast } from "../hooks/useToast";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function mergeUniqueByImageId(existing, incoming) {
  const merged = new Map();
  [...existing, ...incoming].forEach((img) => {
    const id = normalizeId(imageId(img) ?? img?.imageId ?? img?.id);
    if (id) merged.set(id, img);
  });
  return Array.from(merged.values());
}

export default function Predictions() {
  const [images, setImages] = useState([]);
  const [pred, setPred] = useState({});
  const [uncertain, setUncertain] = useState([]);
  const [loading, setLoading] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkDone, setBulkDone] = useState(0);
  const [bulkTotal, setBulkTotal] = useState(0);
  const [batchPage, setBatchPage] = useState(0);
  const [slow, setSlow] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();

  const batchSize = 10;
  const validImages = useMemo(
    () => images.filter((img) => imageId(img) && imageUrl(img)),
    [images]
  );
  const totalBatches = Math.ceil(validImages.length / batchSize);
  const currentBatch = useMemo(() => {
    const start = batchPage * batchSize;
    return validImages.slice(start, start + batchSize);
  }, [validImages, batchPage]);
  const currentBatchPending = useMemo(
    () => currentBatch.filter((img) => !pred[imageId(img)]).length,
    [currentBatch, pred]
  );

  async function load() {
    setLoading(true);
    try {
      setImages(asArray(await fetchAllImages({ filter: "all" })));
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (batchPage > totalBatches - 1) setBatchPage(Math.max(0, totalBatches - 1));
  }, [batchPage, totalBatches]);

  async function predict(img, silent = false) {
    const id = imageId(img);
    if (!id) return null;
    const timer = setTimeout(() => setSlow(true), 7000);
    try {
      setPred((p) => ({ ...p, [id]: { loading: true } }));
      const result = await modelApi.predict(id, { imageUrl: imageUrl(img) });
      setPred((p) => ({ ...p, [id]: result }));
      if (!silent) toast.success("Prediction completed.");
      return result;
    } catch (e) {
      toast.error(msg(e));
      setPred((p) => ({ ...p, [id]: null }));
      return null;
    } finally {
      clearTimeout(timer);
      setSlow(false);
    }
  }

  async function findUncertain(sourceImages = currentBatch) {
    const payload = sourceImages.map(toAiImageItem).filter(Boolean);
    if (!payload.length) {
      toast.error("No valid image URLs available for uncertainty search.");
      return [];
    }

    const timer = setTimeout(() => setSlow(true), 7000);
    try {
      const response = await modelApi.uncertainImages(payload);
      const results = mergeUncertainWithSource(response, sourceImages);
      setUncertain((prev) => mergeUniqueByImageId(prev, results));
      toast.success(results.length ? `Added ${results.length} uncertain images to the labeling queue.` : "No uncertain images returned.");
      return results;
    } catch (e) {
      toast.error(msg(e));
      return [];
    } finally {
      clearTimeout(timer);
      setSlow(false);
    }
  }


  async function loadSavedUncertain() {
    const timer = setTimeout(() => setSlow(true), 7000);
    try {
      const response = await modelApi.savedUncertain();
      const source = validImages.length ? validImages : asArray(await fetchAllImages({ filter: "all" }));
      const results = mergeUncertainWithSource(response, source);
      setUncertain(results);
      toast.success(results.length ? `Loaded ${results.length} saved uncertain images from the backend.` : "No saved uncertain images found in the database.");
      return results;
    } catch (e) {
      toast.error(msg(e));
      return [];
    } finally {
      clearTimeout(timer);
      setSlow(false);
    }
  }

  async function predictSelectedBatchThenFindUncertain() {
    if (!currentBatch.length) {
      toast.error("No images available in this batch.");
      return;
    }

    setBulkRunning(true);
    setBulkDone(0);
    setBulkTotal(currentBatch.length);
    setSlow(false);

    let successCount = 0;
    try {
      for (let i = 0; i < currentBatch.length; i += 1) {
        const result = await predict(currentBatch[i], true);
        if (result) successCount += 1;
        setBulkDone(i + 1);
        await sleep(120);
      }

      toast.success(`Batch predictions completed for ${successCount}/${currentBatch.length} images.`);
      await findUncertain(currentBatch);
    } finally {
      setBulkRunning(false);
    }
  }

  async function goLabelUncertain() {
    const queue = uncertain.length ? uncertain : await loadSavedUncertain();
    navigate("/app/active-learning", { state: { uncertainImages: queue } });
  }

  return (
    <section className="page">
      <div className="page-head">
        <div>
          <h2>Predictions</h2>
          <p>Run predictions in batches of 10, then send uncertain images to active learning.</p>
        </div>
        <button className="btn ghost" onClick={load} disabled={loading || bulkRunning}>Refresh library</button>
      </div>

      {slow && <div className="notice">AI request is taking longer than usual. The backend may be cold-starting.</div>}

      <div className="panel action-panel">
        <div>
          <h3>Batch prediction workflow</h3>
          <p>Select one batch of 10 images, predict it, then request uncertain samples for manual labeling.</p>
        </div>
        <div className="row wrap batch-controls">
          <button className="btn ghost" onClick={() => setBatchPage((p) => Math.max(0, p - 1))} disabled={bulkRunning || batchPage === 0}>Previous 10</button>
          <span className="badge">Batch {totalBatches ? batchPage + 1 : 0}/{totalBatches} · {currentBatch.length} images</span>
          <button className="btn ghost" onClick={() => setBatchPage((p) => Math.min(totalBatches - 1, p + 1))} disabled={bulkRunning || batchPage >= totalBatches - 1}>Next 10</button>
        </div>
        <div className="row wrap">
          <button className="btn primary" onClick={predictSelectedBatchThenFindUncertain} disabled={bulkRunning || loading || !currentBatch.length}>
            {bulkRunning ? `Predicting ${bulkDone}/${bulkTotal}` : `Predict selected batch (${currentBatch.length}) + find uncertain`}
          </button>
          <button className="btn" onClick={() => findUncertain(currentBatch)} disabled={bulkRunning || !currentBatch.length}>Find uncertain for selected 10</button>
          <button className="btn" onClick={loadSavedUncertain} disabled={bulkRunning}>Load saved uncertain</button>
          <button className="btn ghost" onClick={goLabelUncertain}>Label uncertain images ({uncertain.length})</button>
          <button className="btn" onClick={() => setUncertain([])} disabled={!uncertain.length || bulkRunning}>Clear uncertain queue</button>
        </div>
        {bulkRunning && (
          <div className="progress-wrap">
            <div className="progress-bar" style={{ width: `${bulkTotal ? Math.round((bulkDone / bulkTotal) * 100) : 0}%` }} />
          </div>
        )}
      </div>

      {uncertain.length > 0 && (
        <>
          <div className="page-head compact">
            <h3>Uncertain images ready for labeling ({uncertain.length})</h3>
            <div className="row wrap">
              <button className="btn primary" onClick={goLabelUncertain}>Open in Active Learning</button>
              <button className="btn" onClick={() => setUncertain([])}>Clear queue</button>
            </div>
          </div>
          <div className="image-grid">
            {uncertain.map((x, i) => <ImageCard key={imageId(x) || i} image={x} />)}
          </div>
        </>
      )}

      <div className="page-head compact">
        <h3>Image library</h3>
        <span className="muted">Showing {currentBatch.length} of {validImages.length} images · {currentBatchPending} not predicted in this batch</span>
      </div>

      {loading ? <Spinner /> : currentBatch.length ? (
        <div className="image-grid">
          {currentBatch.map((img, i) => {
            const id = imageId(img);
            const p = pred[id];
            return (
              <ImageCard key={id || i} image={img}>
                <button className="btn small" onClick={() => predict(img)} disabled={bulkRunning || p?.loading}>
                  {p?.loading ? "Predicting..." : "Predict single"}
                </button>
                {p && !p.loading && (
                  <div className="prediction">
                    <span>Label: <b>{getLabel(p)}</b></span>
                    <span>Confidence: <b>{getConfidence(p)}</b></span>
                    {p.entropy !== undefined && <span>Entropy: <b>{String(p.entropy)}</b></span>}
                  </div>
                )}
              </ImageCard>
            );
          })}
        </div>
      ) : <EmptyState title="No images available" message="Upload images first, then run predictions batch by batch." />}
    </section>
  );
}

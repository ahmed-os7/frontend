import { useEffect, useState } from "react";
import { fetchAllImages, imagesApi, labelingApi, modelApi } from "../api/api";
import StatCard from "../components/StatCard";
import Spinner from "../components/Spinner";
import { imageId, imageUrl } from "../components/ImageCard";
import { asArray, countValue, getAccuracy, msg, normalizeId } from "./pageUtils";
import { useToast } from "../hooks/useToast";

function pickHumanLabel(img) {
  const raw = img?.annotation ?? img?.Annotation ?? img?.humanLabel ?? img?.HumanLabel ?? img?.label ?? img?.Label;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function imageKey(x) {
  return normalizeId(x?.imageId ?? x?.ImageId ?? x?.id ?? x?.Id);
}

function enrichLabeledImagesWithHistory(labeledImages, history) {
  const historyByImageId = new Map();
  asArray(history).forEach((entry) => {
    const id = imageKey(entry);
    if (id) historyByImageId.set(id, entry);
  });

  return labeledImages.map((img) => {
    const id = normalizeId(imageId(img));
    const h = historyByImageId.get(id);
    return h ? { ...img, ...h, id: img.id ?? h.id, imageId: id, path: imageUrl(img) || imageUrl(h) } : img;
  });
}

function buildRetrainPayload(labeledImages) {
  const images = labeledImages
    .map((img) => {
      const id = imageId(img) ?? img?.imageId ?? img?.ImageId;
      const url = imageUrl(img);
      const humanLabel = pickHumanLabel(img);
      if (!id || !url || humanLabel === null) return null;
      return {
        imageId: String(id),
        ImageId: String(id),
        imageUrl: url,
        ImageUrl: url,
        humanLabel,
        HumanLabel: humanLabel,
        annotation: String(humanLabel),
        Annotation: String(humanLabel),
      };
    })
    .filter(Boolean);

  return {
    images,
    Images: images,
    num_classes: 10,
    numClasses: 10,
    NumClasses: 10,
  };
}

export default function Retrain() {
  const [d, setD] = useState({});
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [response, setResponse] = useState(null);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const [l, m, s, v] = await Promise.all([
        imagesApi.labeledCount(),
        modelApi.metrics(),
        modelApi.status(),
        modelApi.version(),
      ]);
      setD({
        labeled: countValue(l),
        accuracy: getAccuracy(m),
        status: s?.status || s?.state || s?.message || "—",
        version: v?.version || v?.message || v || "—",
      });
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setLoading(false);
    }
  }

  async function retrain() {
    setRunning(true);
    try {
      const [labeledImagesRaw, history] = await Promise.all([
        fetchAllImages({ filter: "labeled", pageSize: 100 }),
        labelingApi.history().catch(() => []),
      ]);
      const labeledImages = enrichLabeledImagesWithHistory(asArray(labeledImagesRaw), history);
      const payload = buildRetrainPayload(labeledImages);

      if (!payload.images.length) {
        toast.error("No labeled images with valid annotations found for retraining. Submit labels first, then refresh and try again.");
        return;
      }

      setResponse(await modelApi.retrain(payload));
      toast.success(`Retraining request sent with ${payload.images.length} labeled images.`);
      await load();
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => { load(); }, []);

  if (loading) return <Spinner />;

  return (
    <section className="page">
      <div className="page-head">
        <h2>Retrain</h2>
        <button className="btn ghost" onClick={load}>Refresh</button>
      </div>

      <div className="stats">
        <StatCard label="Labeled count" value={d.labeled} />
        <StatCard label="Accuracy" value={d.accuracy} />
        <StatCard label="Version" value={d.version} />
        <StatCard label="Status" value={d.status} />
      </div>

      <div className="panel">
        <h3>Retraining control</h3>
        <p>Uses labeled images and labeling history from the backend, then sends valid annotations to POST /api/Model/retrain as JSON.</p>
        <button className="btn primary" disabled={running} onClick={retrain}>
          {running ? "Retraining..." : "Retrain model"}
        </button>
        {response && <pre>{JSON.stringify(response, null, 2)}</pre>}
      </div>
    </section>
  );
}

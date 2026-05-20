import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { imagesApi, modelApi, systemApi } from "../api/api";
import StatCard from "../components/StatCard";
import Spinner from "../components/Spinner";
import EmptyState from "../components/EmptyState";
import ImageCard from "../components/ImageCard";
import { asArray, countValue, getAccuracy, msg, displayValue } from "./pageUtils";
import { useToast } from "../hooks/useToast";

const workflow = [
  ["01", "Upload", "Add unlabeled images to the pool"],
  ["02", "Predict", "Run model inference in controlled batches"],
  ["03", "Select", "Rank uncertain samples by entropy"],
  ["04", "Label", "Human oracle resolves hard cases"],
  ["05", "Retrain", "Improve the model with new labels"],
];

export default function Dashboard() {
  const [d, setD] = useState({});
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  async function load() {
    setLoading(true);
    try {
      const [health, status, version, metrics, total, labeled, unlabeled, images] = await Promise.allSettled([
        systemApi.health(), modelApi.status(), modelApi.version(), modelApi.metrics(), imagesApi.count(), imagesApi.labeledCount(), imagesApi.unlabeledCount(), imagesApi.list(),
      ]);
      setD({
        health: health.value, status: status.value, version: version.value, metrics: metrics.value,
        total: countValue(total.value), labeled: countValue(labeled.value), unlabeled: countValue(unlabeled.value),
        images: asArray(images.value).slice(0, 8),
      });
    } catch (e) { toast.error(msg(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  if (loading) return <Spinner />;
  return (
    <section className="page dashboard-page">
      <div className="hero-panel">
        <div>
          <span className="eyebrow">Human-in-the-loop active learning</span>
          <h2>Turn unlabeled image pools into a focused, model-aware training set.</h2>
          <p>SmartLabeler prioritizes the samples that matter: uncertain predictions, boundary cases, and images that improve the classifier fastest.</p>
          <div className="hero-actions">
            <Link className="btn primary" to="/app/images">Upload Images</Link>
            <Link className="btn glass" to="/app/predictions">Run Prediction Batch</Link>
          </div>
        </div>
        <div className="hero-card">
          <span>Current accuracy</span>
          <strong>{getAccuracy(d.metrics)}</strong>
          <small>Labels available: {d.labeled}</small>
        </div>
      </div>

      <div className="workflow-strip">
        {workflow.map(([step, title, text]) => <div className="workflow-item" key={step}><span>{step}</span><b>{title}</b><small>{text}</small></div>)}
      </div>

      <div className="page-head compact-head"><div><h2>Operational snapshot</h2><p>Live backend counters and model state.</p></div><button className="btn ghost" onClick={load}>Refresh</button></div>
      <div className="stats stats-premium">
        <StatCard label="Backend health" value={displayValue(d.health?.status || d.health?.message || d.health, "Online")} />
        <StatCard label="Model status" value={displayValue(d.status?.status || d.status?.state || d.status)} />
        <StatCard label="Version" value={displayValue(d.version?.version || d.version)} />
        <StatCard label="Accuracy" value={getAccuracy(d.metrics)} />
        <StatCard label="Total images" value={d.total} />
        <StatCard label="Labeled" value={d.labeled} />
        <StatCard label="Unlabeled" value={d.unlabeled} />
      </div>

      <div className="section-card">
        <div className="section-head"><div><h3>Latest image pool</h3><p>Recently loaded samples from the backend.</p></div><Link className="btn small" to="/app/images">Open library</Link></div>
        {d.images?.length ? <div className="image-grid premium-grid">{d.images.map((x, i) => <ImageCard key={x.id || x.imageId || i} image={x} />)}</div> : <EmptyState title="No images yet" message="Upload images to start labeling and prediction workflows." />}
      </div>
    </section>
  );
}

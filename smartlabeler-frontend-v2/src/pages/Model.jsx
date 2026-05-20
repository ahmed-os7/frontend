import { useEffect, useState } from "react";
import { imagesApi, modelApi, systemApi } from "../api/api";
import StatCard from "../components/StatCard";
import Spinner from "../components/Spinner";
import { countValue, displayValue, getAccuracy, msg } from "./pageUtils";
import { useToast } from "../hooks/useToast";

const pick = (obj, keys) => {
  for (const key of keys) {
    const parts = key.split(".");
    let cur = obj;
    for (const part of parts) cur = cur?.[part];
    if (cur !== undefined && cur !== null && cur !== "") return cur;
  }
  return undefined;
};

const isOnlyMessage = (value) => {
  if (typeof value === "string") return /retrieved successfully|successfully/i.test(value);
  if (value && typeof value === "object") {
    const keys = Object.keys(value);
    return keys.length <= 3 && typeof value.message === "string" && /retrieved successfully|successfully/i.test(value.message);
  }
  return false;
};

function normalizeModelData({ status, version, metrics, health, labeled }) {
  const statusValue = pick(status, [
    "data.status",
    "data.state",
    "result.status",
    "result.state",
    "value.status",
    "status",
    "state",
    "modelStatus",
  ]);

  const versionValue = pick(version, [
    "data.version",
    "data.modelVersion",
    "result.version",
    "result.modelVersion",
    "value.version",
    "version",
    "modelVersion",
  ]);

  const deviceValue = pick(metrics, [
    "data.device",
    "data.Device",
    "result.device",
    "result.Device",
    "device",
    "Device",
  ]) || pick(status, ["data.device", "result.device", "device", "Device"]);

  const healthValue = pick(health, [
    "data.status",
    "result.status",
    "status",
    "state",
    "message",
  ]);

  return {
    status: statusValue || (isOnlyMessage(status) ? "Online" : "Not provided"),
    version: versionValue || (isOnlyMessage(version) ? "Not provided" : displayValue(version, "Not provided")),
    accuracy: getAccuracy(metrics),
    device: deviceValue || "Not provided",
    health: healthValue || (isOnlyMessage(health) ? "Online" : "Online"),
    labeled: countValue(labeled),
    rawStatus: status,
    rawVersion: version,
    rawMetrics: metrics,
  };
}

export default function Model() {
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    const timer = setTimeout(() => setSlow(true), 7000);
    try {
      const [status, version, metrics, health, labeled] = await Promise.all([
        modelApi.status(),
        modelApi.version(),
        modelApi.metrics(),
        systemApi.health(),
        imagesApi.labeledCount(),
      ]);
      setData(normalizeModelData({ status, version, metrics, health, labeled }));
    } catch (error) {
      toast.error(msg(error));
    } finally {
      clearTimeout(timer);
      setSlow(false);
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) return <Spinner />;

  return (
    <section className="page">
      <div className="page-head">
        <div>
          <h2>Model</h2>
          <p className="muted">Shows model metrics returned by the backend.</p>
        </div>
        <button className="btn ghost" onClick={load}>Refresh</button>
      </div>

      {slow && <div className="notice">Model endpoint is slow. The service may be cold-starting.</div>}

      <div className="stats">
        <StatCard label="Model status" value={data.status} />
        <StatCard label="Version" value={data.version} hint={data.version === "Not provided" ? "Backend returned only a success message." : ""} />
        <StatCard label="Accuracy" value={data.accuracy} />
        <StatCard label="Device" value={data.device} />
        <StatCard label="Labeled images" value={data.labeled} />
        <StatCard label="Backend health" value={data.health} />
      </div>

      <div className="panel">
        <h3>Backend note</h3>
        <p className="muted">
          If Version, Status, or Device shows “Not provided”, the frontend did call the endpoint successfully,
          but the backend did not return the actual value in the response body.
        </p>
      </div>
    </section>
  );
}

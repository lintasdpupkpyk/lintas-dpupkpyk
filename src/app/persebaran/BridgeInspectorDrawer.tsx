"use client";

import { useMemo, useState } from "react";
import type { BridgeMapItem } from "./types";
import { hasBridge3DModel } from "./bridgeAssets";

type InspectorTab = "overview" | "inspection" | "technical";

function normalizeAreaName(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function conditionCode(value: unknown): number | null {
  const text = String(value ?? "").trim().toLowerCase();
  const numeric = text.match(/^([0-5])(?:\s|[:.-]|$)/);

  if (numeric) return Number(numeric[1]);
  if (/^(baik|mantap)$/.test(text)) return 0;
  if (text.includes("rusak ringan")) return 1;
  if (text.includes("rusak sedang")) return 2;
  if (text.includes("rusak berat")) return 3;
  if (text.includes("kritis")) return 4;
  if (text.includes("runtuh")) return 5;

  return null;
}

export default function BridgeInspectorDrawer({
  bridge,
  allBridges,
  onClose,
  onFlyTo,
  onLoadModel,
}: {
  bridge: BridgeMapItem;
  allBridges: BridgeMapItem[];
  onClose: () => void;
  onFlyTo: (item: BridgeMapItem) => void;
  onLoadModel: (item: BridgeMapItem) => void;
}) {
  const [tab, setTab] = useState<InspectorTab>("overview");
  const [photoOpen, setPhotoOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const has3D = hasBridge3DModel(bridge);
  const condCode = conditionCode(bridge.kondisi);

  const areaPeers = useMemo(() => {
    if (bridge.kelurahan === "Belum diisi") return [];
    const target = normalizeAreaName(bridge.kelurahan);
    return allBridges.filter(
      (item) =>
        item.id !== bridge.id &&
        normalizeAreaName(item.kelurahan) === target
    );
  }, [allBridges, bridge]);

  const coordText =
    bridge.longitude !== null && bridge.latitude !== null
      ? `${bridge.longitude.toFixed(6)}, ${bridge.latitude.toFixed(6)}`
      : "Koordinat belum valid";

  const mapsUrl =
    bridge.longitude !== null && bridge.latitude !== null
      ? `https://www.google.com/maps?q=${bridge.latitude},${bridge.longitude}`
      : null;

  const copyCoords = async () => {
    if (bridge.longitude === null || bridge.latitude === null) return;
    try {
      await navigator.clipboard.writeText(
        `${bridge.latitude}, ${bridge.longitude}`
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <aside className="lintas-inspector" aria-label="Detail jembatan">
      <div className="lintas-inspector-head">
        <div>
          <span className="lintas-inspector-eyebrow">
            BRIDGE ASSET · DETAIL
          </span>
          <h2>{bridge.nama}</h2>
          <p>
            {bridge.kelurahan !== "Belum diisi"
              ? `${bridge.kelurahan}, `
              : ""}
            {bridge.kemantren}
          </p>
        </div>

        <button
          type="button"
          className="lintas-panel-close"
          onClick={onClose}
          aria-label="Tutup detail jembatan"
        >
          ×
        </button>
      </div>

      <div className="lintas-inspector-media">
        {bridge.photoUrl ? (
          <button
            type="button"
            className="lintas-inspector-photo-btn"
            onClick={() => setPhotoOpen(true)}
            title="Perbesar foto"
          >
            <img src={bridge.photoUrl} alt={bridge.nama} />
            <span>Lihat foto</span>
          </button>
        ) : (
          <div className="lintas-inspector-photo-empty">
            Foto lapangan belum tersedia
          </div>
        )}

        <div className="lintas-inspector-badges">
          <span className={`badge-cond code-${condCode ?? "na"}`}>
            {bridge.kondisi}
          </span>
          <span className="badge-neutral">{bridge.status}</span>
          <span className={`badge-3d ${has3D ? "ready" : ""}`}>
            {has3D ? "Model 3D Tersedia" : "2D Only"}
          </span>
        </div>
      </div>

      <div className="lintas-inspector-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "overview"}
          className={tab === "overview" ? "active" : ""}
          onClick={() => setTab("overview")}
        >
          Ringkasan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "inspection"}
          className={tab === "inspection" ? "active" : ""}
          onClick={() => setTab("inspection")}
        >
          Wilayah ({areaPeers.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "technical"}
          className={tab === "technical" ? "active" : ""}
          onClick={() => setTab("technical")}
        >
          Teknis
        </button>
      </div>

      <div className="lintas-inspector-body">
        {tab === "overview" && (
          <>
            <div className="lintas-meta-grid">
              <div>
                <small>Kondisi</small>
                <strong>{bridge.kondisi}</strong>
              </div>
              <div>
                <small>Status</small>
                <strong>{bridge.status}</strong>
              </div>
              <div>
                <small>Kemantapan</small>
                <strong>{bridge.kemantapan}</strong>
              </div>
              <div>
                <small>Kabupaten/Kota</small>
                <strong>{bridge.kabupaten}</strong>
              </div>
              <div>
                <small>Ruas jalan</small>
                <strong>{bridge.ruasJalan}</strong>
              </div>
              <div>
                <small>Koordinat</small>
                <strong>{coordText}</strong>
              </div>
            </div>

            <div className="lintas-inspector-actions">
              {has3D && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => onLoadModel(bridge)}
                >
                  Muat model 3D
                </button>
              )}
              <div className="btn-row">
                <button type="button" onClick={() => onFlyTo(bridge)}>
                  Fokus kamera
                </button>
                <button type="button" onClick={() => void copyCoords()}>
                  {copied ? "Tersalin ✓" : "Salin koordinat"}
                </button>
              </div>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-link"
                >
                  Buka di Google Maps ↗
                </a>
              )}
            </div>
          </>
        )}

        {tab === "inspection" && (
          <div className="lintas-peer-list">
            <p className="lintas-panel-hint">
              Jembatan lain di kelurahan yang sama:
            </p>
            {areaPeers.length === 0 ? (
              <div className="lintas-empty">
                Tidak ada jembatan pembanding di kelurahan ini.
              </div>
            ) : (
              areaPeers.map((peer) => (
                <button
                  key={peer.id}
                  type="button"
                  className="lintas-peer-item"
                  onClick={() => onFlyTo(peer)}
                >
                  <strong>{peer.nama}</strong>
                  <span>{peer.kondisi}</span>
                </button>
              ))
            )}
          </div>
        )}

        {tab === "technical" && (
          <dl className="lintas-tech-list">
            <div>
              <dt>Asset ID</dt>
              <dd>{bridge.id}</dd>
            </div>
            <div>
              <dt>Foto R2</dt>
              <dd>{bridge.photoUrl || "Kosong"}</dd>
            </div>
            <div>
              <dt>Model 3D R2</dt>
              <dd>{bridge.modelUrl || "Kosong"}</dd>
            </div>
          </dl>
        )}
      </div>

      {photoOpen && bridge.photoUrl && (
        <div
          className="lintas-lightbox"
          onClick={() => setPhotoOpen(false)}
        >
          <img src={bridge.photoUrl} alt={bridge.nama} />
        </div>
      )}
    </aside>
  );
}

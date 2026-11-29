import { useCallback, useEffect, useState } from "react";
import { QrIcon, PlusIcon, TrashIcon, DownloadIcon, LinkIcon, CopyIcon } from "./DashIcons.jsx";
import { getMyQrCodes, generateQrCodes, deleteQrCode } from "../../api/qrApi.js";
import { qrImage, qrUrl, downloadSticker, APP_URL } from "../../utils/qr.js";
import { formatRegNo, typeLabel } from "./Vehicles.jsx";

const QrPicture = ({ token, label }) => {
  const [src, setSrc] = useState("");
  useEffect(() => {
    qrImage(token).then(setSrc);
  }, [token]);
  return src ? <img src={src} alt={`QR code ${label}`} /> : <div className="qr-placeholder" />;
};

// "2026-11-28 22:39:26" -> "28 Nov 2026"
const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

const qrStatus = (qr) => {
  if (!qr.vehicle_id) return { key: "free", text: "Inactive", className: "free" };
  if (qr.vehicle_status !== "active") return { key: "linked", text: "Turned off", className: "" };
  return { key: "linked", text: "Active", className: "active" };
};

// Large QR shown when a thumbnail is clicked
const QrPreview = ({ qr, onClose }) => {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="qr-modal" role="dialog" aria-modal="true" aria-label={`QR code ${qr.label}`} onClick={onClose}>
      <div className="qr-modal-box" onClick={(e) => e.stopPropagation()}>
        <strong className="qr-label">{qr.label}</strong>
        <div className="qr-picture"><QrPicture token={qr.token} label={qr.label} /></div>
        <code className="qr-url">{qrUrl(qr.token)}</code>
        <div className="table-actions">
          <button type="button" className="icon-btn edit" onClick={() => downloadSticker(qr.token, qr.label)}>
            <DownloadIcon /> <span>Download</span>
          </button>
          <button type="button" className="icon-btn ok" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};

const QrTable = ({ qrCodes, busyId, onPreview, onDelete, onCopy, copiedId }) => (
  <div className="dash-card dash-table-card">
    <div className="dash-table-wrap">
      <table className="dash-table qr-table">
        <thead>
          <tr>
            <th>#</th>
            <th>QR</th>
            <th>QR code</th>
            <th>Status</th>
            <th>Vehicle no.</th>
            <th>Vehicle type</th>
            <th>Activated by</th>
            <th>City</th>
            <th>Created / activated</th>
            <th className="actions-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {qrCodes.map((qr, i) => {
            const status = qrStatus(qr);
            const linked = Boolean(qr.vehicle_id);
            return (
              <tr key={qr.id}>
                <td className="muted">{i + 1}</td>
                <td>
                  <button type="button" className="qr-thumb" onClick={() => onPreview(qr)} title="View larger">
                    <QrPicture token={qr.token} label={qr.label} />
                  </button>
                </td>
                <td><strong className="qr-label">{qr.label}</strong></td>
                <td><span className={`dash-status ${status.className}`}>{status.text}</span></td>
                <td>{linked ? <span className="vehicle-plate sm">{formatRegNo(qr.registration_no)}</span> : <span className="muted">—</span>}</td>
                <td className="nowrap">{linked ? typeLabel(qr) : <span className="muted">—</span>}</td>
                <td className="wrap">{linked ? qr.owner_name : <span className="muted">—</span>}</td>
                <td>{linked ? qr.city : <span className="muted">—</span>}</td>
                <td>
                  {formatDate(qr.created_at)}
                  {qr.assigned_at && <span className="cell-sub">Activated {formatDate(qr.assigned_at)}</span>}
                </td>
                <td className="actions-col">
                  <div className="table-actions compact">
                    <button type="button" className="icon-btn edit" onClick={() => downloadSticker(qr.token, qr.label)} title="Download sticker" aria-label="Download sticker">
                      <DownloadIcon /> <span>Download</span>
                    </button>
                    <button type="button" className="icon-btn ok" onClick={() => onCopy(qr)} title="Copy link" aria-label="Copy link">
                      <CopyIcon /> <span>{copiedId === qr.id ? "Copied" : "Copy link"}</span>
                    </button>
                    <a className="icon-btn ok" href={qrUrl(qr.token)} target="_blank" rel="noreferrer" title="Open scan page" aria-label="Open scan page">
                      <LinkIcon /> <span>Open</span>
                    </a>
                    {!linked && (
                      <button type="button" className="icon-btn danger" onClick={() => onDelete(qr)} disabled={busyId === qr.id} title="Delete" aria-label="Delete">
                        <TrashIcon /> <span>Delete</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
);

const FILTERS = [
  { id: "all", label: "All" },
  { id: "linked", label: "Active" },
  { id: "free", label: "Inactive" },
];

const QrCodes = ({ token, onChanged }) => {
  const [qrCodes, setQrCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [filter, setFilter] = useState("all");
  const [preview, setPreview] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const handleCopy = async (qr) => {
    try {
      await navigator.clipboard.writeText(qrUrl(qr.token));
      setCopiedId(qr.id);
      setTimeout(() => setCopiedId((id) => (id === qr.id ? null : id)), 1500);
    } catch {
      setError("Could not copy the link. Use Open instead.");
    }
  };

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await getMyQrCodes(token);
      setQrCodes(data.qrCodes);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    setNotice("");
    setError("");
    try {
      const data = await generateQrCodes(token, Number(quantity));
      setNotice(data.message);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (qr) => {
    if (!window.confirm(`Delete QR ${qr.label}? Printed stickers with this QR will stop working.`)) return;
    setBusyId(qr.id);
    setNotice("");
    setError("");
    try {
      const data = await deleteQrCode(token, qr.id);
      setNotice(`${qr.label}: ${data.message.toLowerCase()}`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const freeCount = qrCodes.filter((q) => !q.vehicle_id).length;
  const shown = filter === "all" ? qrCodes : qrCodes.filter((q) => qrStatus(q).key === filter);

  return (
    <>
      <form className="dash-card qr-generate" onSubmit={handleGenerate}>
        <div>
          <h3>Generate QR codes</h3>
          <p className="muted">
            New QR codes start inactive. Send or print one; the person who scans it fills in their details to
            activate it, and only they can edit them later. Everyone else who scans it sees the details read-only.
          </p>
        </div>
        <div className="qr-generate-controls">
          <label className="field">
            <span className="sr-only">How many</span>
            <div className="field-control">
              <select value={quantity} onChange={(e) => setQuantity(e.target.value)} aria-label="How many QR codes">
                {[1, 2, 3, 4, 5, 10, 20].map((n) => <option key={n} value={n}>{n} QR{n > 1 ? "s" : ""}</option>)}
              </select>
            </div>
          </label>
          <button type="submit" className="btn btn-primary" disabled={generating}>
            <PlusIcon /> {generating ? "Generating…" : "Generate"}
          </button>
        </div>
      </form>

      {/localhost|127\.0\.0\.1/.test(APP_URL) ? (
        <div className="auth-alert warn" role="note">
          These QR codes point to <strong>{APP_URL}</strong>, which only opens on this computer. Connect this computer
          to Wi-Fi and restart the website (<code>npm run dev</code>), or set <code>VITE_APP_URL</code> in{" "}
          <code>client/.env</code> to your website&apos;s domain.
        </div>
      ) : /^http:\/\/(192\.168|10\.|172\.)/.test(APP_URL) ? (
        <div className="auth-alert success" role="note">
          Test mode: QR codes open <strong>{APP_URL}</strong>. Scan them with a phone on the <strong>same Wi-Fi</strong>{" "}
          as this computer. When the site is live, set <code>VITE_APP_URL</code> to your domain before printing stickers.
        </div>
      ) : null}
      {notice && <div className="auth-alert success" role="status">{notice}</div>}
      {error && <div className="auth-alert error" role="alert">{error}</div>}

      {loading ? (
        <div className="dash-card dash-loading">Loading QR codes…</div>
      ) : !qrCodes.length ? (
        <div className="dash-card dash-empty">
          <div className="dash-empty-icon"><QrIcon /></div>
          <h3>No QR codes yet</h3>
          <p>Generate your first QR code above, then download and print it.</p>
        </div>
      ) : (
        <>
          <div className="vehicles-head">
            <p>{qrCodes.length} QR code{qrCodes.length === 1 ? "" : "s"} · {qrCodes.length - freeCount} active · {freeCount} inactive</p>
            <div className="filter-tabs" role="tablist">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.id}
                  className={filter === f.id ? "active" : ""}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {shown.length ? (
            <QrTable
              qrCodes={shown}
              busyId={busyId}
              onPreview={setPreview}
              onDelete={handleDelete}
              onCopy={handleCopy}
              copiedId={copiedId}
            />
          ) : (
            <div className="dash-card dash-loading">No QR codes in this list.</div>
          )}
        </>
      )}
      {preview && <QrPreview qr={preview} onClose={() => setPreview(null)} />}
    </>
  );
};

export default QrCodes;

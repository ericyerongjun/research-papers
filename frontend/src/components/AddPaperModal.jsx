import { useState, useRef } from "react";
import { X, Upload, Link, Hash } from "lucide-react";
import { addByArxiv, addByDOI, uploadPDF } from "../api/papers";
import { useToast } from "./Toast";

export default function AddPaperModal({ onClose, onAdded }) {
  const [tab, setTab] = useState("arxiv");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const fileRef = useRef();
  const toast = useToast();

  const submit = async () => {
    if (!input.trim() && tab !== "upload") return;
    setLoading(true);
    try {
      let paper;
      if (tab === "arxiv") paper = await addByArxiv(input.trim());
      else if (tab === "doi") paper = await addByDOI(input.trim());
      toast(`Added: ${paper.title.slice(0, 50)}…`, "success");
      onAdded(paper);
      onClose();
    } catch (e) {
      toast(e.response?.data?.detail || "Failed to add paper", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleFile = async (file) => {
    if (!file) return;
    setLoading(true);
    try {
      const paper = await uploadPDF(file);
      toast(`Uploaded: ${paper.title.slice(0, 50)}`, "success");
      onAdded(paper);
      onClose();
    } catch {
      toast("Failed to upload PDF", "error");
    } finally {
      setLoading(false);
    }
  };

  const tabStyle = (t) => ({
    padding: "8px 16px", cursor: "pointer", fontSize: 13, fontWeight: 500,
    borderBottom: tab === t ? "2px solid var(--accent)" : "2px solid transparent",
    color: tab === t ? "var(--accent)" : "var(--text-secondary)",
    background: "none", border: "none", borderBottom: tab === t ? "2px solid var(--accent)" : "2px solid transparent",
    transition: "all 150ms ease",
  });

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}>
      <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10, width: "100%", maxWidth: 520, boxShadow: "0 8px 32px rgba(0,0,0,0.5)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Add Paper</h2>
          <button className="btn-ghost" onClick={onClose} style={{ padding: 4 }}><X size={16} /></button>
        </div>

        <div style={{ display: "flex", borderBottom: "1px solid var(--border)", padding: "0 20px" }}>
          <button style={tabStyle("arxiv")} onClick={() => setTab("arxiv")}>arXiv ID</button>
          <button style={tabStyle("doi")} onClick={() => setTab("doi")}>DOI</button>
          <button style={tabStyle("upload")} onClick={() => setTab("upload")}>Upload PDF</button>
        </div>

        <div style={{ padding: 20 }}>
          {tab === "arxiv" && (
            <div>
              <label style={{ display: "block", fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>Enter arXiv ID (e.g. 2310.06825)</label>
              <input className="input" value={input} onChange={e => setInput(e.target.value)}
                placeholder="2310.06825" onKeyDown={e => e.key === "Enter" && submit()} />
            </div>
          )}
          {tab === "doi" && (
            <div>
              <label style={{ display: "block", fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>Enter DOI</label>
              <input className="input" value={input} onChange={e => setInput(e.target.value)}
                placeholder="10.1145/1234567.1234567" onKeyDown={e => e.key === "Enter" && submit()} />
            </div>
          )}
          {tab === "upload" && (
            <div>
              <input ref={fileRef} type="file" accept=".pdf" style={{ display: "none" }}
                onChange={e => handleFile(e.target.files[0])} />
              <div onClick={() => fileRef.current?.click()}
                style={{ border: "2px dashed var(--border)", borderRadius: 8, padding: "40px 20px", textAlign: "center", cursor: "pointer", transition: "all 150ms ease" }}
                onMouseEnter={e => e.currentTarget.style.borderColor = "var(--accent)"}
                onMouseLeave={e => e.currentTarget.style.borderColor = "var(--border)"}>
                <Upload size={24} style={{ color: "var(--text-muted)", marginBottom: 8 }} />
                <div style={{ color: "var(--text-secondary)", fontSize: 13 }}>Click to upload a PDF</div>
                <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 4 }}>or drag and drop</div>
              </div>
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "0 20px 16px" }}>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          {tab !== "upload" && (
            <button className="btn-primary" onClick={submit} disabled={loading || !input.trim()}>
              {loading ? "Adding…" : "Add Paper"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

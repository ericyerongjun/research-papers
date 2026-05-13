import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2, FolderOpen, X } from "lucide-react";
import { getCollections, createCollection, deleteCollection, getCollection, removePaperFromCollection, updateCollection } from "../api/collections";
import { exportBibtex } from "../api/papers";
import { useToast } from "../components/Toast";
import { TagBadge } from "../components/TagBadge";

function CollectionModal({ onClose, onCreated }) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const toast = useToast();
  const submit = async () => {
    if (!name.trim()) return;
    try {
      const col = await createCollection({ name: name.trim(), description: desc.trim() || null });
      onCreated(col);
      onClose();
      toast("Collection created", "success");
    } catch {
      toast("Failed to create collection", "error");
    }
  };
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}>
      <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10, width: "100%", maxWidth: 420, padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>New Collection</h2>
          <button className="btn-ghost" onClick={onClose} style={{ padding: 4 }}><X size={16} /></button>
        </div>
        <input className="input" placeholder="Collection name..." value={name} onChange={e => setName(e.target.value)} style={{ marginBottom: 10 }} onKeyDown={e => e.key === "Enter" && submit()} />
        <textarea className="input" placeholder="Description (optional)..." rows={2} value={desc} onChange={e => setDesc(e.target.value)} style={{ marginBottom: 16 }} />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={submit} disabled={!name.trim()}>Create</button>
        </div>
      </div>
    </div>
  );
}

export default function Collections() {
  const [collections, setCollections] = useState([]);
  const [selected, setSelected] = useState(null);
  const [colDetail, setColDetail] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    getCollections().then(setCollections).catch(() => {});
  }, []);

  const loadDetail = async (col) => {
    setSelected(col.id);
    const detail = await getCollection(col.id);
    setColDetail(detail);
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this collection?")) return;
    await deleteCollection(id);
    setCollections(prev => prev.filter(c => c.id !== id));
    if (selected === id) { setSelected(null); setColDetail(null); }
    toast("Collection deleted", "success");
  };

  const handleRemovePaper = async (paperId) => {
    await removePaperFromCollection(selected, paperId);
    setColDetail(prev => ({ ...prev, papers: prev.papers.filter(p => p.id !== paperId) }));
    toast("Paper removed", "success");
  };

  const handleExport = async () => {
    const bib = await exportBibtex(selected);
    const blob = new Blob([bib], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url;
    a.download = `${colDetail?.name || "collection"}.bib`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
      {/* Sidebar */}
      <div style={{ width: 240, borderRight: "1px solid var(--border)", padding: 16, overflowY: "auto", flexShrink: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <span className="section-header" style={{ margin: 0 }}>Collections</span>
          <button className="btn-ghost" onClick={() => setShowModal(true)} style={{ padding: "4px 6px" }}><Plus size={14} /></button>
        </div>
        {collections.length === 0 ? (
          <div style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", marginTop: 32 }}>
            No collections yet
          </div>
        ) : (
          collections.map(col => (
            <div key={col.id} onClick={() => loadDetail(col)}
              style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 6, cursor: "pointer", marginBottom: 2,
                background: selected === col.id ? "var(--bg-elevated)" : "transparent",
                borderLeft: selected === col.id ? "2px solid var(--accent)" : "2px solid transparent",
                transition: "all 150ms ease",
              }}>
              <FolderOpen size={14} style={{ color: "var(--accent)", flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{col.name}</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{col.paper_count} papers</div>
              </div>
              <button className="btn-ghost" onClick={e => { e.stopPropagation(); handleDelete(col.id); }} style={{ padding: "2px 4px", color: "var(--error)", opacity: 0.5 }}>
                <Trash2 size={12} />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Main */}
      <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
        {!colDetail ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12 }}>
            <span style={{ fontSize: 48, opacity: 0.2 }}>📁</span>
            <div style={{ fontWeight: 600 }}>Select a collection</div>
            <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Or create a new one to organize your papers</div>
            <button className="btn-primary" onClick={() => setShowModal(true)}>New Collection</button>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
              <div>
                <h1 style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 700 }}>{colDetail.name}</h1>
                {colDetail.description && <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 13 }}>{colDetail.description}</p>}
                <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 4 }}>{colDetail.papers?.length || 0} papers</div>
              </div>
              <button className="btn-secondary" onClick={handleExport} style={{ padding: "6px 12px", fontSize: 13 }}>Export BibTeX</button>
            </div>

            {(!colDetail.papers || colDetail.papers.length === 0) ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: 60 }}>
                <span style={{ fontSize: 40, opacity: 0.25 }}>📄</span>
                <div style={{ fontWeight: 600 }}>No papers yet</div>
                <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Open a paper and add it to this collection</div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {colDetail.papers.map(p => (
                  <div key={p.id} className="card" style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <div style={{ flex: 1, cursor: "pointer" }} onClick={() => navigate(`/papers/${p.id}`)}>
                      <div style={{ fontWeight: 600, marginBottom: 4, fontSize: 14 }}>{p.title}</div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {Array.isArray(p.authors) ? p.authors.slice(0, 2).join(", ") : ""}{p.year ? ` · ${p.year}` : ""}
                      </div>
                    </div>
                    <button className="btn-ghost" onClick={() => handleRemovePaper(p.id)} style={{ padding: "4px 6px", color: "var(--error)" }}>
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {showModal && <CollectionModal onClose={() => setShowModal(false)} onCreated={c => setCollections(prev => [c, ...prev])} />}
    </div>
  );
}

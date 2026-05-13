import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, LayoutGrid, List, SlidersHorizontal } from "lucide-react";
import { getPapers, getPaper } from "../api/papers";
import PaperCard from "../components/PaperCard";
import SkeletonCard from "../components/SkeletonCard";
import FilterPanel from "../components/FilterPanel";
import AddPaperModal from "../components/AddPaperModal";
import { StatusPill, TagBadge } from "../components/TagBadge";
import { Star } from "lucide-react";

function PaperRow({ paper, onClick, onUpdate }) {
  const authors = Array.isArray(paper.authors) ? paper.authors : [];
  const authorStr = authors.length > 2 ? `${authors[0]} et al.` : authors.join(", ");
  const isPending = paper.categorization_status === "pending";

  return (
    <div onClick={() => onClick?.(paper)} style={{
      display: "flex", alignItems: "center", gap: 12, padding: "12px 16px",
      borderBottom: "1px solid var(--border)", cursor: "pointer", transition: "background 150ms ease",
    }}
      onMouseEnter={e => e.currentTarget.style.background = "var(--bg-elevated)"}
      onMouseLeave={e => e.currentTarget.style.background = "transparent"}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)", marginBottom: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {paper.starred && <Star size={11} style={{ color: "var(--warning)", marginRight: 6, display: "inline" }} fill="currentColor" />}
          {paper.title}
        </div>
        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{authorStr}{paper.year ? ` · ${paper.year}` : ""}</div>
      </div>
      <div style={{ display: "flex", gap: 4, flexShrink: 0, flexWrap: "wrap", maxWidth: 300 }}>
        {isPending ? (
          <span className="shimmer" style={{ display: "inline-block", width: 60, height: 20, borderRadius: 4 }} />
        ) : (
          paper.tags?.slice(0, 3).map(tag => <TagBadge key={tag.id} tag={tag} />)
        )}
      </div>
      <StatusPill status={paper.read_status} />
      <span style={{ fontSize: 12, color: "var(--text-muted)", width: 50, textAlign: "right", flexShrink: 0 }}>
        {paper.citation_count > 0 ? `${paper.citation_count}↑` : ""}
      </span>
    </div>
  );
}

export default function Library() {
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("grid");
  const [showFilters, setShowFilters] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [filters, setFilters] = useState({});
  const [search, setSearch] = useState("");
  const navigate = useNavigate();
  const pollRef = useRef({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { ...filters, search: search || undefined };
      if (params.tag_ids) params.tag_ids = params.tag_ids.join(",");
      const data = await getPapers(params);
      setPapers(data);
    } finally {
      setLoading(false);
    }
  }, [filters, search]);

  useEffect(() => { load(); }, [load]);

  // Poll pending papers
  useEffect(() => {
    const pending = papers.filter(p => p.categorization_status === "pending");
    pending.forEach(p => {
      if (pollRef.current[p.id]) return;
      pollRef.current[p.id] = setInterval(async () => {
        try {
          const updated = await getPaper(p.id);
          if (updated.categorization_status !== "pending") {
            clearInterval(pollRef.current[p.id]);
            delete pollRef.current[p.id];
            setPapers(prev => prev.map(paper => paper.id === p.id ? updated : paper));
          }
        } catch {}
      }, 3000);
    });
    return () => {};
  }, [papers]);

  useEffect(() => {
    return () => Object.values(pollRef.current).forEach(clearInterval);
  }, []);

  const handleAdded = (paper) => {
    setPapers(prev => [paper, ...prev]);
  };

  const handleUpdate = (updated) => {
    setPapers(prev => prev.map(p => p.id === updated.id ? updated : p));
  };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Header */}
      <div style={{ padding: "16px 24px", borderBottom: "1px solid var(--border)", display: "flex", gap: 12, alignItems: "center" }}>
        <input className="input" placeholder="Search papers..." value={search}
          onChange={e => setSearch(e.target.value)} style={{ flex: 1 }} />
        <button className="btn-ghost" onClick={() => setShowFilters(!showFilters)} style={{ padding: "8px 10px", display: "flex", alignItems: "center", gap: 6 }}>
          <SlidersHorizontal size={15} />
          {Object.keys(filters).filter(k => filters[k] !== null && filters[k] !== undefined && filters[k] !== "").length > 0 &&
            <span style={{ background: "var(--accent)", color: "white", borderRadius: "50%", width: 16, height: 16, fontSize: 10, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {Object.keys(filters).filter(k => filters[k] !== null && filters[k] !== undefined && filters[k] !== "").length}
            </span>
          }
        </button>
        <button className="btn-ghost" onClick={() => setViewMode("grid")} style={{ padding: "8px 10px", color: viewMode === "grid" ? "var(--accent)" : undefined }}>
          <LayoutGrid size={15} />
        </button>
        <button className="btn-ghost" onClick={() => setViewMode("list")} style={{ padding: "8px 10px", color: viewMode === "list" ? "var(--accent)" : undefined }}>
          <List size={15} />
        </button>
        <button className="btn-primary" onClick={() => setShowAdd(true)} style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
          <Plus size={15} /> Add Paper
        </button>
      </div>

      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {/* Filter sidebar */}
        {showFilters && (
          <div style={{ width: 220, borderRight: "1px solid var(--border)", padding: 16, overflowY: "auto", flexShrink: 0 }}>
            <FilterPanel filters={filters} onChange={setFilters} />
          </div>
        )}

        {/* Main content */}
        <div style={{ flex: 1, overflowY: "auto", padding: 16 }}>
          <div style={{ marginBottom: 12, fontSize: 12, color: "var(--text-muted)" }}>
            {loading ? "Loading…" : `${papers.length} paper${papers.length !== 1 ? "s" : ""}`}
          </div>

          {loading ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
              {[1, 2, 3, 4, 5, 6].map(i => <SkeletonCard key={i} />)}
            </div>
          ) : papers.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 60 }}>
              <span style={{ fontSize: 40, opacity: 0.25 }}>📚</span>
              <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>No papers found</div>
              <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Add papers using the button above</div>
              <button className="btn-primary" onClick={() => setShowAdd(true)}>Add Paper</button>
            </div>
          ) : viewMode === "grid" ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
              {papers.map(p => (
                <PaperCard key={p.id} paper={p} onClick={() => navigate(`/papers/${p.id}`)} onUpdate={handleUpdate} />
              ))}
            </div>
          ) : (
            <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
              {papers.map(p => (
                <PaperRow key={p.id} paper={p} onClick={() => navigate(`/papers/${p.id}`)} onUpdate={handleUpdate} />
              ))}
            </div>
          )}
        </div>
      </div>

      {showAdd && <AddPaperModal onClose={() => setShowAdd(false)} onAdded={handleAdded} />}
    </div>
  );
}

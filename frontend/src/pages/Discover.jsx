import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Download, CheckCircle, ExternalLink, RefreshCw, Sparkles, ChevronDown, ChevronUp } from "lucide-react";
import { discoverArxiv, discoverHuggingFace, importDiscovered } from "../api/discovery";
import { useToast } from "../components/Toast";

const TOPICS = [
  "Agent Memory", "Self-Evolving Agent", "RAG", "Multi-Agent Systems",
  "Transformers", "Diffusion Models", "Mamba / SSM", "KV Cache", "Model Acceleration",
  "Graph Neural Networks", "Reinforcement Learning", "LLM Fine-Tuning",
  "Convex Optimization", "High-Dimensional Statistics", "Probability Theory",
  "Linear Algebra", "Real Analysis", "Functional Analysis",
  "Mathematical Models", "Numerical Methods",
  "Computer Vision", "NLP", "Multimodal",
];

const SORT_OPTIONS = [
  { value: "submittedDate", label: "Newest First" },
  { value: "relevance", label: "Most Relevant" },
  { value: "lastUpdatedDate", label: "Recently Updated" },
];

// ─── Paper result card ────────────────────────────────────────────────────────

function DiscoveredPaperCard({ paper, onImport, importing }) {
  const [expanded, setExpanded] = useState(false);
  const authors = paper.authors || [];
  const authorStr = authors.length > 3 ? `${authors.slice(0, 3).join(", ")} +${authors.length - 3}` : authors.join(", ");

  return (
    <div style={{
      background: "var(--bg-surface)", border: `1px solid ${paper.already_imported ? "var(--success)" : "var(--border)"}`,
      borderRadius: 10, padding: 16, transition: "all 150ms ease",
    }}
      onMouseEnter={e => !paper.already_imported && (e.currentTarget.style.borderColor = "var(--border-hover)")}
      onMouseLeave={e => e.currentTarget.style.borderColor = paper.already_imported ? "var(--success)" : "var(--border)"}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Title */}
          <div style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.4, marginBottom: 6, color: "var(--text-primary)" }}>
            {paper.title}
          </div>

          {/* Authors + year */}
          <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 6 }}>
            {authorStr}
            {paper.year ? <span style={{ color: "var(--text-muted)" }}> · {paper.year}</span> : null}
            {paper.venue ? <span style={{ color: "var(--text-muted)" }}> · {paper.venue}</span> : null}
          </div>

          {/* HF metadata */}
          {paper.upvotes > 0 && (
            <div style={{ fontSize: 12, color: "var(--warning)", marginBottom: 6 }}>
              ▲ {paper.upvotes} upvotes
            </div>
          )}

          {/* Abstract preview */}
          {paper.abstract && (
            <div>
              <p style={{
                margin: 0, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6,
                display: expanded ? "block" : "-webkit-box",
                WebkitLineClamp: expanded ? undefined : 2,
                WebkitBoxOrient: "vertical",
                overflow: expanded ? "visible" : "hidden",
              }}>
                {paper.abstract}
              </p>
              {paper.abstract.length > 180 && (
                <button className="btn-ghost" onClick={() => setExpanded(!expanded)}
                  style={{ padding: "2px 0", fontSize: 11, display: "flex", alignItems: "center", gap: 3, marginTop: 2 }}>
                  {expanded ? <><ChevronUp size={11} /> Less</> : <><ChevronDown size={11} /> More</>}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flexShrink: 0, alignItems: "flex-end" }}>
          {paper.already_imported ? (
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "var(--success)" }}>
              <CheckCircle size={13} /> In Library
            </span>
          ) : (
            <button
              className="btn-primary"
              disabled={importing}
              onClick={() => onImport(paper.arxiv_id)}
              style={{ padding: "6px 12px", fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}
            >
              <Download size={12} />
              {importing ? "Importing…" : "Import"}
            </button>
          )}

          <div style={{ display: "flex", gap: 4 }}>
            {paper.arxiv_id && (
              <a href={`https://arxiv.org/abs/${paper.arxiv_id}`} target="_blank" rel="noopener noreferrer"
                style={{ fontSize: 11, color: "var(--accent)", textDecoration: "none", display: "flex", alignItems: "center", gap: 2 }}>
                arXiv <ExternalLink size={10} />
              </a>
            )}
            {paper.hf_page && (
              <a href={paper.hf_page} target="_blank" rel="noopener noreferrer"
                style={{ fontSize: 11, color: "var(--warning)", textDecoration: "none", display: "flex", alignItems: "center", gap: 2, marginLeft: 6 }}>
                HF <ExternalLink size={10} />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── arXiv topic search tab ───────────────────────────────────────────────────

function ArxivTab() {
  const [selectedTopics, setSelectedTopics] = useState([]);
  const [customQuery, setCustomQuery] = useState("");
  const [sortBy, setSortBy] = useState("submittedDate");
  const [maxResults, setMaxResults] = useState(20);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [importing, setImporting] = useState({});
  const toast = useToast();
  const navigate = useNavigate();

  const toggleTopic = (t) =>
    setSelectedTopics(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);

  const runSearch = async () => {
    if (selectedTopics.length === 0 && !customQuery.trim()) {
      toast("Select at least one topic or enter a query", "error");
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const data = await discoverArxiv({ topics: selectedTopics, custom_query: customQuery, max_results: maxResults, sort_by: sortBy });
      setResults(data);
    } catch (e) {
      toast(e.response?.data?.detail || "arXiv search failed", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async (arxivId) => {
    setImporting(prev => ({ ...prev, [arxivId]: true }));
    try {
      const paper = await importDiscovered(arxivId);
      toast(`Imported: ${paper.title.slice(0, 50)}…`, "success");
      setResults(prev => prev.map(r => r.arxiv_id === arxivId ? { ...r, already_imported: true } : r));
    } catch (e) {
      toast(e.response?.data?.detail || "Import failed", "error");
    } finally {
      setImporting(prev => ({ ...prev, [arxivId]: false }));
    }
  };

  return (
    <div>
      {/* Topic grid */}
      <div style={{ marginBottom: 16 }}>
        <div className="section-header">Select Topics</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {TOPICS.map(t => {
            const active = selectedTopics.includes(t);
            return (
              <button key={t} onClick={() => toggleTopic(t)} style={{
                background: active ? "var(--ai-tag-bg)" : "var(--bg-elevated)",
                color: active ? "var(--ai-tag-text)" : "var(--text-secondary)",
                border: `1px solid ${active ? "var(--ai-tag-border)" : "var(--border)"}`,
                borderRadius: 5, padding: "4px 10px", fontSize: 12, cursor: "pointer",
                transition: "all 150ms ease", fontFamily: "inherit",
              }}>
                {active && <span style={{ marginRight: 4, fontSize: 10 }}>✦</span>}
                {t}
              </button>
            );
          })}
        </div>
        {selectedTopics.length > 0 && (
          <button className="btn-ghost" onClick={() => setSelectedTopics([])} style={{ fontSize: 11, marginTop: 8, padding: "2px 0" }}>
            Clear all
          </button>
        )}
      </div>

      {/* Custom query + options row */}
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 200, position: "relative" }}>
          <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
          <input className="input" placeholder="Additional keywords (optional)…" value={customQuery}
            onChange={e => setCustomQuery(e.target.value)} onKeyDown={e => e.key === "Enter" && runSearch()}
            style={{ paddingLeft: 32 }} />
        </div>
        <select className="input" value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ width: 170 }}>
          {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select className="input" value={maxResults} onChange={e => setMaxResults(+e.target.value)} style={{ width: 110 }}>
          {[10, 20, 30, 50].map(n => <option key={n} value={n}>{n} results</option>)}
        </select>
        <button className="btn-primary" onClick={runSearch} disabled={loading}
          style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
          <Search size={14} />
          {loading ? "Searching…" : "Search arXiv"}
        </button>
      </div>

      {/* Results */}
      {loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="shimmer" style={{ height: 100, borderRadius: 10 }} />
          ))}
        </div>
      )}

      {!loading && searched && results.length === 0 && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: 60 }}>
          <span style={{ fontSize: 40, opacity: 0.25 }}>📡</span>
          <div style={{ fontWeight: 600 }}>No results found</div>
          <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Try different topics or a broader query</div>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
            {results.length} papers found · {results.filter(r => r.already_imported).length} already in library
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {results.map(r => (
              <DiscoveredPaperCard
                key={r.arxiv_id}
                paper={r}
                onImport={handleImport}
                importing={importing[r.arxiv_id]}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── HuggingFace Daily Papers tab ────────────────────────────────────────────

function HuggingFaceTab() {
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [date, setDate] = useState(""); // empty = latest
  const [importing, setImporting] = useState({});
  const toast = useToast();

  const load = useCallback(async (d) => {
    setLoading(true);
    try {
      // Pass date only when explicitly set; no date = HF returns latest batch
      const data = await discoverHuggingFace(d || undefined);
      setPapers(data);
    } catch (e) {
      toast(e.response?.data?.detail || "Failed to fetch HuggingFace papers", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]); // load latest on mount

  const handleImport = async (arxivId) => {
    if (!arxivId) { toast("No arXiv ID for this paper", "error"); return; }
    setImporting(prev => ({ ...prev, [arxivId]: true }));
    try {
      const paper = await importDiscovered(arxivId);
      toast(`Imported: ${paper.title.slice(0, 50)}…`, "success");
      setPapers(prev => prev.map(r => r.arxiv_id === arxivId ? { ...r, already_imported: true } : r));
    } catch (e) {
      toast(e.response?.data?.detail || "Import failed", "error");
    } finally {
      setImporting(prev => ({ ...prev, [arxivId]: false }));
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      {/* Date selector + refresh */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>Date:</span>
          <input type="date" className="input" value={date}
            max={today}
            placeholder="Latest"
            onChange={e => { setDate(e.target.value); load(e.target.value || undefined); }}
            style={{ width: 160 }} />
          {date && (
            <button className="btn-ghost" onClick={() => { setDate(""); load(); }} style={{ fontSize: 12, padding: "4px 8px" }}>
              Latest
            </button>
          )}
        </div>
        <button className="btn-secondary" onClick={() => load(date || undefined)}
          style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <RefreshCw size={13} /> Refresh
        </button>
        <div style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: 4 }}>
          {papers.length > 0 ? `${papers.length} papers` : ""}
          {!date && papers.length > 0 && <span style={{ marginLeft: 6, color: "var(--accent)" }}>· Latest batch</span>}
        </div>
      </div>

      {loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="shimmer" style={{ height: 110, borderRadius: 10 }} />
          ))}
        </div>
      )}

      {!loading && papers.length === 0 && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: 60 }}>
          <span style={{ fontSize: 40, opacity: 0.25 }}>🤗</span>
          <div style={{ fontWeight: 600 }}>No papers for this date</div>
          <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Try a different date or refresh</div>
        </div>
      )}

      {!loading && papers.length > 0 && (
        <div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
            {papers.filter(r => r.already_imported).length} of {papers.length} already in library
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {papers.map((r, i) => (
              <DiscoveredPaperCard
                key={r.arxiv_id || i}
                paper={r}
                onImport={handleImport}
                importing={importing[r.arxiv_id]}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Discover page ───────────────────────────────────────────────────────

export default function Discover() {
  const [tab, setTab] = useState("hf");

  const tabStyle = (t) => ({
    padding: "10px 20px", cursor: "pointer", fontSize: 13, fontWeight: 500,
    background: "none", border: "none",
    borderBottom: tab === t ? "2px solid var(--accent)" : "2px solid transparent",
    color: tab === t ? "var(--accent)" : "var(--text-secondary)",
    transition: "all 150ms ease", fontFamily: "inherit",
  });

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 4 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Discover</h1>
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Find and import papers into your library</span>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 24, marginLeft: -4 }}>
        <button style={tabStyle("hf")} onClick={() => setTab("hf")}>
          🤗 HuggingFace Daily
        </button>
        <button style={tabStyle("arxiv")} onClick={() => setTab("arxiv")}>
          ✦ arXiv by Topic
        </button>
      </div>

      {tab === "hf" && <HuggingFaceTab />}
      {tab === "arxiv" && <ArxivTab />}
    </div>
  );
}

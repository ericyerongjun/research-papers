import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Star, RefreshCw, ExternalLink, Download, Trash2, Sparkles, RotateCcw } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  getPaper, updatePaper, deletePaper, recategorize,
  removePaperTag, addPaperTag, getPdfUrl, exportNotes,
  getExplanation, regenerateExplanation,
} from "../api/papers";
import { getTags, createTag } from "../api/tags";
import { getCollections, addPaperToCollection } from "../api/collections";
import { TagBadge, SkeletonTagBadge, StatusPill } from "../components/TagBadge";
import NoteEditor from "../components/NoteEditor";
import RelatedPapers from "../components/RelatedPapers";
import { useToast } from "../components/Toast";

const STATUS_OPTIONS = ["unread", "reading", "read", "archived"];

// ── Tab constants ──────────────────────────────────────────────────────────────
const TABS = ["Overview", "AI Explanation", "PDF", "Notes"];

// ── Markdown styles ────────────────────────────────────────────────────────────
const mdComponents = {
  h1: ({ children }) => <h2 style={{ fontSize: 17, fontWeight: 700, marginTop: 24, marginBottom: 6, color: "var(--text-primary)" }}>{children}</h2>,
  h2: ({ children }) => <h3 style={{ fontSize: 15, fontWeight: 700, marginTop: 20, marginBottom: 6, color: "var(--text-primary)" }}>{children}</h3>,
  h3: ({ children }) => <h4 style={{ fontSize: 13, fontWeight: 700, marginTop: 16, marginBottom: 4, color: "var(--text-primary)" }}>{children}</h4>,
  p: ({ children }) => <p style={{ margin: "0 0 12px 0", fontSize: 13.5, lineHeight: 1.75, color: "var(--text-secondary)" }}>{children}</p>,
  ul: ({ children }) => <ul style={{ margin: "0 0 12px 0", paddingLeft: 20, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.75 }}>{children}</ul>,
  ol: ({ children }) => <ol style={{ margin: "0 0 12px 0", paddingLeft: 20, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.75 }}>{children}</ol>,
  li: ({ children }) => <li style={{ marginBottom: 4 }}>{children}</li>,
  strong: ({ children }) => <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>{children}</strong>,
  hr: () => <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "16px 0" }} />,
  code: ({ inline, children }) =>
    inline
      ? <code style={{ background: "var(--bg-elevated)", padding: "1px 6px", borderRadius: 4, fontSize: 12, fontFamily: "monospace", color: "var(--accent)" }}>{children}</code>
      : <pre style={{ background: "var(--bg-elevated)", padding: 12, borderRadius: 8, overflow: "auto", marginBottom: 12 }}><code style={{ fontSize: 12, fontFamily: "monospace", color: "var(--text-secondary)" }}>{children}</code></pre>,
};

// ── Explanation panel ──────────────────────────────────────────────────────────
function ExplanationPanel({ paperId }) {
  const toast = useToast();
  const [status, setStatus] = useState("pending");
  const [text, setText] = useState(null);
  const pollRef = useRef(null);

  const load = async () => {
    try {
      const data = await getExplanation(paperId);
      setStatus(data.explanation_status);
      setText(data.explanation);
    } catch {}
  };

  useEffect(() => {
    load();
  }, [paperId]);

  // Poll while generating
  useEffect(() => {
    if (status === "pending" || status === "generating") {
      pollRef.current = setInterval(async () => {
        try {
          const data = await getExplanation(paperId);
          setStatus(data.explanation_status);
          setText(data.explanation);
          if (data.explanation_status === "done") {
            clearInterval(pollRef.current);
          }
        } catch {}
      }, 4000);
    }
    return () => clearInterval(pollRef.current);
  }, [status]);

  const handleRegenerate = async () => {
    try {
      await regenerateExplanation(paperId);
      setStatus("pending");
      setText(null);
      toast("Re-generating explanation…", "info");
    } catch {
      toast("Failed to regenerate", "error");
    }
  };

  const isLoading = status === "pending" || status === "generating";

  return (
    <div>
      {/* Header row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Sparkles size={15} style={{ color: "var(--accent)" }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>AI-Generated Explanation</span>
          {isLoading && (
            <span style={{
              fontSize: 11, color: "var(--accent)", background: "rgba(99,102,241,0.1)",
              padding: "2px 8px", borderRadius: 20, fontWeight: 500,
            }}>
              Generating…
            </span>
          )}
        </div>
        {status === "done" && (
          <button onClick={handleRegenerate} className="btn-ghost"
            style={{ padding: "4px 8px", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
            <RotateCcw size={11} /> Regenerate
          </button>
        )}
      </div>

      {/* Loading skeleton */}
      {isLoading && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {[240, 180, 220, 160, 200].map((w, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="shimmer" style={{ height: 14, width: `${w}px`, borderRadius: 4, maxWidth: "100%" }} />
              <div className="shimmer" style={{ height: 12, width: "95%", borderRadius: 4 }} />
              <div className="shimmer" style={{ height: 12, width: "88%", borderRadius: 4 }} />
            </div>
          ))}
          <div style={{ marginTop: 8, padding: "12px 16px", background: "rgba(99,102,241,0.05)", borderRadius: 8, border: "1px solid rgba(99,102,241,0.15)", fontSize: 12, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ animation: "pulse 1.5s ease-in-out infinite", display: "inline-block" }}>✦</span>
            DeepSeek is reading and analysing the paper…
          </div>
        </div>
      )}

      {/* Rendered explanation */}
      {status === "done" && text && (
        <div style={{
          background: "var(--bg-surface)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: "20px 24px",
        }}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
            {text}
          </ReactMarkdown>
        </div>
      )}

      {/* Empty state */}
      {status === "done" && !text && (
        <div style={{ textAlign: "center", padding: 40, color: "var(--text-muted)", fontSize: 13 }}>
          <Sparkles size={28} style={{ opacity: 0.3, marginBottom: 8 }} />
          <p>No explanation yet.</p>
          <button className="btn-secondary" onClick={handleRegenerate} style={{ marginTop: 8 }}>
            Generate Now
          </button>
        </div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function PaperDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [paper, setPaper] = useState(null);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tags, setTags] = useState([]);
  const [collections, setCollections] = useState([]);
  const [newTagName, setNewTagName] = useState("");
  const [addingToCollection, setAddingToCollection] = useState(false);
  const [activeTab, setActiveTab] = useState("Overview");
  const pollRef = useRef(null);

  const load = async () => {
    try {
      const p = await getPaper(+id);
      setPaper(p);
      setNotes(p.notes || []);
    } catch {
      toast("Paper not found", "error");
      navigate("/library");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    getTags().then(setTags);
    getCollections().then(setCollections);
  }, [id]);

  // Poll while categorization pending
  useEffect(() => {
    if (!paper) return;
    if (paper.categorization_status === "pending") {
      pollRef.current = setInterval(async () => {
        try {
          const updated = await getPaper(+id);
          if (updated.categorization_status !== "pending") {
            clearInterval(pollRef.current);
            setPaper(updated);
          }
        } catch {}
      }, 3000);
    }
    return () => clearInterval(pollRef.current);
  }, [paper?.categorization_status]);

  const setStatus = async (status) => {
    const updated = await updatePaper(+id, { read_status: status });
    setPaper(updated);
    toast("Status updated", "success");
  };

  const toggleStar = async () => {
    const updated = await updatePaper(+id, { starred: !paper.starred });
    setPaper(updated);
  };

  const handleRecategorize = async () => {
    await recategorize(+id);
    setPaper(p => ({ ...p, categorization_status: "pending" }));
    toast("Re-categorizing…", "info");
  };

  const handleRemoveTag = async (tag) => {
    await removePaperTag(+id, tag.id);
    setPaper(p => ({ ...p, tags: p.tags.filter(t => t.id !== tag.id) }));
  };

  const handleAddTag = async () => {
    if (!newTagName.trim()) return;
    try {
      const tag = await createTag({ name: newTagName.trim() });
      await addPaperTag(+id, tag.id);
      setPaper(p => ({ ...p, tags: [...(p.tags || []), tag] }));
      setTags(prev => prev.find(t => t.id === tag.id) ? prev : [...prev, tag]);
      setNewTagName("");
      toast("Tag added", "success");
    } catch {
      toast("Failed to add tag", "error");
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete this paper permanently?")) return;
    await deletePaper(+id);
    toast("Paper deleted", "success");
    navigate("/library");
  };

  const handleExportNotes = async () => {
    const md = await exportNotes(+id);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url;
    a.download = `notes-${paper.title.slice(0, 30)}.md`; a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddToCollection = async (collectionId) => {
    await addPaperToCollection(collectionId, +id);
    toast("Added to collection", "success");
    setAddingToCollection(false);
  };

  if (loading) {
    return (
      <div style={{ flex: 1, padding: 32 }}>
        <div className="shimmer" style={{ height: 24, width: 200, borderRadius: 6, marginBottom: 24 }} />
        <div className="shimmer" style={{ height: 36, width: "60%", borderRadius: 8, marginBottom: 12 }} />
        <div className="shimmer" style={{ height: 100, borderRadius: 8 }} />
      </div>
    );
  }

  if (!paper) return null;

  const authors = Array.isArray(paper.authors) ? paper.authors : [];
  const isPending = paper.categorization_status === "pending";

  return (
    <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
      {/* ── Main content ── */}
      <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
        <button className="btn-ghost" onClick={() => navigate(-1)}
          style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 20, padding: "6px 0" }}>
          <ArrowLeft size={15} /> Back
        </button>

        {/* Title & actions */}
        <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 16 }}>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.3, flex: 1 }}>
            {paper.title}
          </h1>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            <button onClick={toggleStar} className="btn-ghost"
              style={{ padding: "6px 8px", color: paper.starred ? "var(--warning)" : undefined }}>
              <Star size={15} fill={paper.starred ? "currentColor" : "none"} />
            </button>
            <button onClick={handleDelete} className="btn-ghost" style={{ padding: "6px 8px", color: "var(--error)" }}>
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        {/* Metadata */}
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 16, fontSize: 13, color: "var(--text-secondary)" }}>
          {authors.length > 0 && <span>{authors.join(", ")}</span>}
          {paper.year && <span style={{ color: "var(--text-muted)" }}>· {paper.year}</span>}
          {paper.venue && <span style={{ color: "var(--text-muted)" }}>· {paper.venue}</span>}
          {paper.citation_count > 0 && <span style={{ color: "var(--text-muted)" }}>· {paper.citation_count} citations</span>}
          {paper.arxiv_id && (
            <a href={`https://arxiv.org/abs/${paper.arxiv_id}`} target="_blank" rel="noopener noreferrer"
              style={{ color: "var(--accent)", textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}>
              arXiv <ExternalLink size={11} />
            </a>
          )}
          {paper.doi && (
            <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noopener noreferrer"
              style={{ color: "var(--accent)", textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}>
              DOI <ExternalLink size={11} />
            </a>
          )}
        </div>

        {/* Status selector */}
        <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Status:</span>
          {STATUS_OPTIONS.map(s => (
            <button key={s} onClick={() => setStatus(s)}
              style={{
                background: paper.read_status === s ? "var(--bg-elevated)" : "transparent",
                border: `1px solid ${paper.read_status === s ? "var(--accent)" : "var(--border)"}`,
                color: paper.read_status === s ? "var(--accent)" : "var(--text-secondary)",
                borderRadius: 5, padding: "3px 10px", cursor: "pointer", fontSize: 12, fontWeight: 500,
                transition: "all 150ms ease",
              }}>
              {s}
            </button>
          ))}
        </div>

        {/* Tags */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
            {isPending
              ? <><SkeletonTagBadge /><SkeletonTagBadge /><SkeletonTagBadge /></>
              : paper.tags?.map(tag => <TagBadge key={tag.id} tag={tag} onRemove={handleRemoveTag} />)
            }
            <button onClick={handleRecategorize} className="btn-ghost"
              style={{ padding: "2px 8px", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
              <RefreshCw size={11} /> Re-categorize
            </button>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <input className="input" placeholder="Add tag…" value={newTagName}
              onChange={e => setNewTagName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleAddTag()}
              style={{ maxWidth: 200 }} />
            <button className="btn-secondary" onClick={handleAddTag} style={{ padding: "6px 12px", whiteSpace: "nowrap" }}>
              Add Tag
            </button>
          </div>
        </div>

        {/* ── Tabs ── */}
        <div style={{ display: "flex", gap: 0, borderBottom: "1px solid var(--border)", marginBottom: 20 }}>
          {TABS.map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              style={{
                background: "transparent", border: "none", cursor: "pointer",
                padding: "8px 16px", fontSize: 13, fontWeight: 500,
                color: activeTab === tab ? "var(--text-primary)" : "var(--text-muted)",
                borderBottom: activeTab === tab ? "2px solid var(--accent)" : "2px solid transparent",
                marginBottom: -1, transition: "color 150ms, border-color 150ms",
                display: "flex", alignItems: "center", gap: 6,
              }}>
              {tab === "AI Explanation" && <Sparkles size={12} style={{ color: activeTab === tab ? "var(--accent)" : "var(--text-muted)" }} />}
              {tab}
            </button>
          ))}
        </div>

        {/* ── Tab content ── */}

        {/* Overview tab */}
        {activeTab === "Overview" && (
          <div>
            {paper.abstract ? (
              <div style={{ background: "var(--bg-elevated)", borderRadius: 8, padding: 16, marginBottom: 20 }}>
                <div className="section-header">Abstract</div>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7, color: "var(--text-secondary)" }}>
                  {paper.abstract}
                </p>
              </div>
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 20 }}>No abstract available.</div>
            )}

            {/* Collections */}
            <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10, padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div className="section-header" style={{ margin: 0 }}>Collections</div>
                <button className="btn-ghost" onClick={() => setAddingToCollection(!addingToCollection)}
                  style={{ padding: "4px 8px", fontSize: 12 }}>
                  + Add to Collection
                </button>
              </div>
              {addingToCollection && (
                <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 12 }}>
                  {collections.map(c => (
                    <button key={c.id} className="btn-ghost" onClick={() => handleAddToCollection(c.id)}
                      style={{ textAlign: "left", padding: "8px 12px" }}>
                      📁 {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* AI Explanation tab */}
        {activeTab === "AI Explanation" && (
          <ExplanationPanel paperId={+id} />
        )}

        {/* PDF tab */}
        {activeTab === "PDF" && (
          <div>
            {paper.pdf_path ? (
              <>
                <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
                  <a href={getPdfUrl(paper.id)} target="_blank" rel="noopener noreferrer" className="btn-ghost"
                    style={{ padding: "4px 8px", display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                    <ExternalLink size={12} /> Open in new tab
                  </a>
                </div>
                <iframe src={getPdfUrl(paper.id)}
                  style={{ width: "100%", height: 680, border: "1px solid var(--border)", borderRadius: 8 }}
                  title="PDF Viewer" />
              </>
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: 13, padding: 40, textAlign: "center" }}>
                No PDF available for this paper.
              </div>
            )}
          </div>
        )}

        {/* Notes tab */}
        {activeTab === "Notes" && (
          <div>
            <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10, padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 4 }}>
                <button onClick={handleExportNotes} className="btn-ghost"
                  style={{ padding: "4px 8px", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
                  <Download size={11} /> Export Notes
                </button>
              </div>
              <NoteEditor paperId={+id} notes={notes} onNotesChange={setNotes} />
            </div>
          </div>
        )}
      </div>

      {/* ── Right sidebar ── */}
      <div style={{ width: 280, borderLeft: "1px solid var(--border)", padding: 20, overflowY: "auto", flexShrink: 0 }}>
        <RelatedPapers paperId={+id} />
      </div>
    </div>
  );
}

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search as SearchIcon } from "lucide-react";
import { getPapers } from "../api/papers";
import { semanticSearch } from "../api/search";
import PaperCard from "../components/PaperCard";
import SkeletonCard from "../components/SkeletonCard";

export default function Search() {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("fts");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const navigate = useNavigate();

  const runSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      if (tab === "fts") {
        const data = await getPapers({ search: query });
        setResults(data);
      } else {
        const data = await semanticSearch(query, 15);
        setResults(data);
      }
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const tabStyle = (t) => ({
    padding: "8px 20px", cursor: "pointer", fontSize: 13, fontWeight: 500,
    background: "none", border: "none",
    borderBottom: tab === t ? "2px solid var(--accent)" : "2px solid transparent",
    color: tab === t ? "var(--accent)" : "var(--text-secondary)",
    transition: "all 150ms ease",
  });

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
      <h1 style={{ margin: "0 0 24px", fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Search</h1>

      <div style={{ display: "flex", gap: 8, marginBottom: 0 }}>
        <div style={{ flex: 1, position: "relative" }}>
          <SearchIcon size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
          <input className="input" placeholder={tab === "fts" ? "Search by title, abstract, notes..." : "Ask anything about your library..."}
            value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === "Enter" && runSearch()}
            style={{ paddingLeft: 36 }} />
        </div>
        <button className="btn-primary" onClick={runSearch} disabled={loading || !query.trim()}>
          {loading ? "Searching…" : "Search"}
        </button>
      </div>

      <div style={{ display: "flex", borderBottom: "1px solid var(--border)", marginBottom: 20 }}>
        <button style={tabStyle("fts")} onClick={() => { setTab("fts"); setResults([]); setSearched(false); }}>Full-Text Search</button>
        <button style={tabStyle("semantic")} onClick={() => { setTab("semantic"); setResults([]); setSearched(false); }}>
          ✦ Semantic Search
        </button>
      </div>

      <div style={{ marginBottom: 12, fontSize: 12, color: "var(--text-muted)" }}>
        {tab === "fts"
          ? "Searches across titles, abstracts, and your notes using SQLite FTS5."
          : "Uses sentence embeddings to find papers by meaning, not just keywords."}
      </div>

      {loading && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
          {[1, 2, 3].map(i => <SkeletonCard key={i} />)}
        </div>
      )}

      {!loading && searched && results.length === 0 && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: 60 }}>
          <span style={{ fontSize: 40, opacity: 0.25 }}>🔍</span>
          <div style={{ fontWeight: 600 }}>No results found</div>
          <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Try different keywords or switch search mode</div>
        </div>
      )}

      {!loading && results.length > 0 && (
        <>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>{results.length} result{results.length !== 1 ? "s" : ""}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
            {results.map(p => (
              <div key={p.id} style={{ position: "relative" }}>
                {p.similarity !== undefined && (
                  <div style={{ position: "absolute", top: 10, right: 10, zIndex: 1, background: "var(--accent)", color: "white", borderRadius: 4, padding: "1px 6px", fontSize: 10, fontWeight: 600 }}>
                    {Math.round(p.similarity * 100)}%
                  </div>
                )}
                <PaperCard paper={p} onClick={() => navigate(`/papers/${p.id}`)} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { getRelated } from "../api/papers";
import { useNavigate } from "react-router-dom";

export default function RelatedPapers({ paperId }) {
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    getRelated(paperId)
      .then(setRelated)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [paperId]);

  if (loading) {
    return (
      <div>
        <div className="section-header">Related Papers</div>
        {[1, 2, 3].map(i => (
          <div key={i} className="shimmer" style={{ height: 60, borderRadius: 8, marginBottom: 8 }} />
        ))}
      </div>
    );
  }

  if (!related.length) {
    return (
      <div>
        <div className="section-header">Related Papers</div>
        <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No related papers found yet.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="section-header">Related Papers</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {related.map(p => (
          <div key={p.id} onClick={() => navigate(`/papers/${p.id}`)}
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 8, padding: 10, cursor: "pointer", transition: "all 150ms ease" }}
            onMouseEnter={e => e.currentTarget.style.borderColor = "var(--border-hover)"}
            onMouseLeave={e => e.currentTarget.style.borderColor = "var(--border)"}
          >
            <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)", marginBottom: 2, lineHeight: 1.4 }}>{p.title}</div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{p.year || "—"}</span>
              <span style={{ fontSize: 11, color: "var(--accent)" }}>{Math.round((p.similarity || 0) * 100)}% match</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

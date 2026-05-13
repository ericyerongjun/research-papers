import { Star, FileText } from "lucide-react";
import { TagBadge, SkeletonTagBadge, StatusPill } from "./TagBadge";
import { updatePaper } from "../api/papers";
import { useToast } from "./Toast";

export default function PaperCard({ paper, onClick, onUpdate }) {
  const toast = useToast();
  const isPending = paper.categorization_status === "pending";

  const toggleStar = async (e) => {
    e.stopPropagation();
    try {
      const updated = await updatePaper(paper.id, { starred: !paper.starred });
      onUpdate?.(updated);
    } catch {
      toast("Failed to update star", "error");
    }
  };

  const authors = Array.isArray(paper.authors) ? paper.authors : [];
  const authorStr = authors.length > 2
    ? `${authors[0]} et al.`
    : authors.join(", ");

  return (
    <div className="card" onClick={() => onClick?.(paper)} style={{ cursor: "pointer" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "var(--text-primary)", lineHeight: 1.4, letterSpacing: "-0.01em" }}>
          {paper.title}
        </h3>
        <button onClick={toggleStar} style={{ background: "none", border: "none", cursor: "pointer", color: paper.starred ? "var(--warning)" : "var(--text-muted)", flexShrink: 0, padding: 2 }}>
          <Star size={15} fill={paper.starred ? "currentColor" : "none"} />
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" }}>
        {authorStr && <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{authorStr}</span>}
        {paper.year && <span style={{ color: "var(--text-muted)", fontSize: 12 }}>· {paper.year}</span>}
        {paper.venue && <span style={{ color: "var(--text-muted)", fontSize: 12 }}>· {paper.venue}</span>}
        {paper.pdf_path && <FileText size={12} style={{ color: "var(--text-muted)" }} />}
      </div>

      {paper.abstract && (
        <p style={{ margin: "0 0 10px", color: "var(--text-secondary)", fontSize: 12, lineHeight: 1.5, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
          {paper.abstract}
        </p>
      )}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {isPending ? (
            <>
              <SkeletonTagBadge />
              <SkeletonTagBadge />
            </>
          ) : (
            paper.tags?.map(tag => <TagBadge key={tag.id} tag={tag} />)
          )}
        </div>
        <StatusPill status={paper.read_status} />
      </div>
    </div>
  );
}

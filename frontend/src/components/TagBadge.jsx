export function TagBadge({ tag, onRemove }) {
  const isAI = tag.source === "ai";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      background: isAI ? "var(--ai-tag-bg)" : "var(--bg-elevated)",
      color: isAI ? "var(--ai-tag-text)" : "var(--text-secondary)",
      border: `1px solid ${isAI ? "var(--ai-tag-border)" : "var(--border)"}`,
      borderRadius: 5, fontSize: 12, padding: "2px 8px", lineHeight: 1.6,
      whiteSpace: "nowrap",
    }}>
      {isAI && <span style={{ fontSize: 10 }}>✦</span>}
      {tag.name}
      {onRemove && (
        <button onClick={() => onRemove(tag)} style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", padding: 0, marginLeft: 2, opacity: 0.7, display: "flex", alignItems: "center" }}>×</button>
      )}
    </span>
  );
}

export function SkeletonTagBadge() {
  return (
    <span className="shimmer" style={{ display: "inline-block", width: 80, height: 22, borderRadius: 5 }} />
  );
}

export function StatusPill({ status }) {
  const styles = {
    unread: { background: "var(--status-unread-bg)", color: "var(--status-unread-text)" },
    reading: { background: "var(--status-reading-bg)", color: "var(--status-reading-text)" },
    read: { background: "var(--bg-elevated)", color: "var(--text-muted)" },
    archived: { background: "var(--bg-elevated)", color: "var(--text-muted)", opacity: 0.6 },
  };
  const s = styles[status] || styles.unread;
  return (
    <span style={{ ...s, borderRadius: 5, fontSize: 11, padding: "2px 8px", fontWeight: 500, textTransform: "capitalize" }}>
      {status}
    </span>
  );
}

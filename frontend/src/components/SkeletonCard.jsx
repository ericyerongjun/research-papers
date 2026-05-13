export default function SkeletonCard() {
  return (
    <div className="card" style={{ pointerEvents: "none" }}>
      <div className="shimmer" style={{ height: 18, borderRadius: 4, marginBottom: 10, width: "70%" }} />
      <div className="shimmer" style={{ height: 13, borderRadius: 4, marginBottom: 8, width: "40%" }} />
      <div className="shimmer" style={{ height: 12, borderRadius: 4, marginBottom: 4, width: "100%" }} />
      <div className="shimmer" style={{ height: 12, borderRadius: 4, marginBottom: 4, width: "90%" }} />
      <div className="shimmer" style={{ height: 12, borderRadius: 4, marginBottom: 12, width: "60%" }} />
      <div style={{ display: "flex", gap: 6 }}>
        <div className="shimmer" style={{ height: 22, borderRadius: 5, width: 70 }} />
        <div className="shimmer" style={{ height: 22, borderRadius: 5, width: 80 }} />
      </div>
    </div>
  );
}

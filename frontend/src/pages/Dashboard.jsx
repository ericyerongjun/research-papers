import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getStats } from "../api/papers";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { StatusPill, TagBadge } from "../components/TagBadge";
import { BookOpen, Library, TrendingUp, Tag } from "lucide-react";

const COLORS = ["#cc785c","#5c9e6e","#7b8fd4","#c9973a","#c45c5c","#9b6b9b","#4da6a8","#a8844d"];

function StatCard({ icon: Icon, label, value, sub }) {
  return (
    <div className="card" style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
      <div style={{ background: "var(--bg-elevated)", borderRadius: 8, padding: 10, color: "var(--accent)" }}>
        <Icon size={18} />
      </div>
      <div>
        <div style={{ fontSize: 24, fontWeight: 700, color: "var(--text-primary)", lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    getStats().then(setStats).catch(() => {});
  }, []);

  if (!stats) {
    return (
      <div style={{ flex: 1, padding: 32 }}>
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="shimmer" style={{ height: 80, borderRadius: 10, marginBottom: 12 }} />
        ))}
      </div>
    );
  }

  const topicData = stats.topic_distribution.map((t, i) => ({
    name: t.name, value: t.cnt, color: COLORS[i % COLORS.length]
  }));

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
      <h1 style={{ margin: "0 0 24px", fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Dashboard</h1>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12, marginBottom: 28 }}>
        <StatCard icon={Library} label="Total Papers" value={stats.total_papers} />
        <StatCard icon={BookOpen} label="Papers Read" value={stats.read_count} sub={`${stats.total_papers ? Math.round(stats.read_count / stats.total_papers * 100) : 0}% complete`} />
        <StatCard icon={TrendingUp} label="Added This Week" value={stats.papers_this_week} />
        <StatCard icon={Tag} label="Topics Tracked" value={stats.topic_distribution.length} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 28 }}>
        {/* Topic distribution */}
        <div className="card">
          <div className="section-header">Topic Distribution</div>
          {topicData.length === 0 ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No topics yet. Add papers to see distribution.</p>
          ) : (
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              <ResponsiveContainer width={140} height={140}>
                <PieChart>
                  <Pie data={topicData} cx="50%" cy="50%" innerRadius={35} outerRadius={60} dataKey="value" paddingAngle={2}>
                    {topicData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
                {topicData.slice(0, 6).map((t, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: t.color, flexShrink: 0 }} />
                    <span style={{ color: "var(--text-secondary)", flex: 1 }}>{t.name}</span>
                    <span style={{ color: "var(--text-muted)" }}>{t.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Tag cloud */}
        <div className="card">
          <div className="section-header">Tag Cloud</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {stats.tag_cloud.slice(0, 20).map((t, i) => (
              <span key={i} style={{
                background: t.source === "ai" ? "var(--ai-tag-bg)" : "var(--bg-elevated)",
                color: t.source === "ai" ? "var(--ai-tag-text)" : "var(--text-secondary)",
                border: `1px solid ${t.source === "ai" ? "var(--ai-tag-border)" : "var(--border)"}`,
                borderRadius: 5, padding: "2px 8px",
                fontSize: Math.max(10, Math.min(16, 10 + t.cnt * 2)),
              }}>
                {t.source === "ai" && <span style={{ fontSize: 9, marginRight: 2 }}>✦</span>}
                {t.name}
              </span>
            ))}
            {stats.tag_cloud.length === 0 && <span style={{ color: "var(--text-muted)", fontSize: 13 }}>No tags yet</span>}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        {/* Reading list */}
        <div className="card">
          <div className="section-header">Reading List</div>
          {stats.reading_list.length === 0 ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No papers in reading list.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {stats.reading_list.map(p => (
                <div key={p.id} onClick={() => navigate(`/papers/${p.id}`)}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, cursor: "pointer", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                  <span style={{ fontSize: 13, color: "var(--text-primary)", lineHeight: 1.4, flex: 1 }}>{p.title}</span>
                  <StatusPill status={p.read_status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recently added */}
        <div className="card">
          <div className="section-header">Recently Added</div>
          {stats.recent_papers.length === 0 ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No papers yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {stats.recent_papers.map(p => (
                <div key={p.id} onClick={() => navigate(`/papers/${p.id}`)}
                  style={{ cursor: "pointer", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 13, color: "var(--text-primary)", lineHeight: 1.4, marginBottom: 2 }}>{p.title}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{p.added_at?.slice(0, 10)} · {p.year || "—"}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

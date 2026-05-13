import { useState, useEffect } from "react";
import { getTags } from "../api/tags";

const STATUS_OPTIONS = ["", "unread", "reading", "read", "archived"];

export default function FilterPanel({ filters, onChange }) {
  const [tags, setTags] = useState([]);

  useEffect(() => {
    getTags().then(setTags).catch(() => {});
  }, []);

  const set = (key, val) => onChange({ ...filters, [key]: val });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <div className="section-header">Year Range</div>
        <div style={{ display: "flex", gap: 8 }}>
          <input className="input" type="number" placeholder="From" min="1900" max="2030"
            value={filters.year_min || ""} onChange={e => set("year_min", e.target.value ? +e.target.value : null)}
            style={{ width: "50%" }} />
          <input className="input" type="number" placeholder="To" min="1900" max="2030"
            value={filters.year_max || ""} onChange={e => set("year_max", e.target.value ? +e.target.value : null)}
            style={{ width: "50%" }} />
        </div>
      </div>

      <div>
        <div className="section-header">Status</div>
        <select className="input" value={filters.read_status || ""} onChange={e => set("read_status", e.target.value || null)}>
          {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s || "All"}</option>)}
        </select>
      </div>

      <div>
        <div className="section-header">Tags</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 200, overflowY: "auto" }}>
          {tags.map(tag => {
            const selected = (filters.tag_ids || []).includes(tag.id);
            return (
              <label key={tag.id} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <input type="checkbox" checked={selected} onChange={() => {
                  const current = filters.tag_ids || [];
                  set("tag_ids", selected ? current.filter(id => id !== tag.id) : [...current, tag.id]);
                }} />
                <span style={{ fontSize: 12, color: tag.source === "ai" ? "var(--ai-tag-text)" : "var(--text-secondary)" }}>
                  {tag.source === "ai" && <span style={{ marginRight: 3, fontSize: 10 }}>✦</span>}
                  {tag.name}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div>
        <div className="section-header">Sort By</div>
        <select className="input" value={filters.sort_by || "added_at"} onChange={e => set("sort_by", e.target.value)}>
          <option value="added_at">Date Added</option>
          <option value="year">Year</option>
          <option value="title">Title</option>
          <option value="citation_count">Citations</option>
        </select>
      </div>

      <div>
        <div className="section-header">Order</div>
        <select className="input" value={filters.sort_dir || "desc"} onChange={e => set("sort_dir", e.target.value)}>
          <option value="desc">Newest First</option>
          <option value="asc">Oldest First</option>
        </select>
      </div>

      <div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
          <input type="checkbox" checked={!!filters.starred} onChange={e => set("starred", e.target.checked ? true : null)} />
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>⭐ Starred only</span>
        </label>
      </div>

      <button className="btn-ghost" onClick={() => onChange({})} style={{ textAlign: "left", padding: "6px 0" }}>
        Clear Filters
      </button>
    </div>
  );
}

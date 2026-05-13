import { useState } from "react";
import { Pencil, Trash2, Plus } from "lucide-react";
import { addNote, updateNote, deleteNote } from "../api/papers";
import { useToast } from "./Toast";

function NoteItem({ note, paperId, onUpdated, onDeleted }) {
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(note.content);
  const [highlight, setHighlight] = useState(note.highlight_text || "");
  const [page, setPage] = useState(note.page_number || "");
  const toast = useToast();

  const save = async () => {
    try {
      const updated = await updateNote(paperId, note.id, {
        content,
        highlight_text: highlight || null,
        page_number: page ? +page : null,
      });
      onUpdated(updated);
      setEditing(false);
      toast("Note updated", "success");
    } catch {
      toast("Failed to update note", "error");
    }
  };

  const remove = async () => {
    if (!confirm("Delete this note?")) return;
    try {
      await deleteNote(paperId, note.id);
      onDeleted(note.id);
      toast("Note deleted", "success");
    } catch {
      toast("Failed to delete note", "error");
    }
  };

  if (editing) {
    return (
      <div style={{ background: "var(--bg-elevated)", borderRadius: 8, padding: 12, border: "1px solid var(--border)" }}>
        {note.highlight_text !== undefined && (
          <input className="input" placeholder="Highlight text..." value={highlight}
            onChange={e => setHighlight(e.target.value)} style={{ marginBottom: 8 }} />
        )}
        <input className="input" placeholder="Page number..." type="number" value={page}
          onChange={e => setPage(e.target.value)} style={{ marginBottom: 8 }} />
        <textarea className="input" rows={3} value={content} onChange={e => setContent(e.target.value)} style={{ marginBottom: 8 }} />
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn-primary" onClick={save} style={{ padding: "6px 12px" }}>Save</button>
          <button className="btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: "var(--bg-elevated)", borderRadius: 8, padding: 12, border: "1px solid var(--border)" }}>
      {note.highlight_text && (
        <blockquote style={{ margin: "0 0 8px", paddingLeft: 10, borderLeft: "2px solid var(--accent)", color: "var(--text-secondary)", fontSize: 12, fontStyle: "italic" }}>
          "{note.highlight_text}"
        </blockquote>
      )}
      <p style={{ margin: 0, color: "var(--text-primary)", fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{note.content}</p>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
          {note.page_number ? `Page ${note.page_number} · ` : ""}{note.created_at?.slice(0, 10)}
        </span>
        <div style={{ display: "flex", gap: 4 }}>
          <button className="btn-ghost" onClick={() => setEditing(true)} style={{ padding: "3px 6px" }}><Pencil size={13} /></button>
          <button className="btn-ghost" onClick={remove} style={{ padding: "3px 6px", color: "var(--error)" }}><Trash2 size={13} /></button>
        </div>
      </div>
    </div>
  );
}

export default function NoteEditor({ paperId, notes, onNotesChange }) {
  const [content, setContent] = useState("");
  const [highlight, setHighlight] = useState("");
  const [page, setPage] = useState("");
  const [adding, setAdding] = useState(false);
  const toast = useToast();

  const submit = async () => {
    if (!content.trim()) return;
    try {
      const note = await addNote(paperId, {
        content: content.trim(),
        highlight_text: highlight || null,
        page_number: page ? +page : null,
      });
      onNotesChange([note, ...notes]);
      setContent(""); setHighlight(""); setPage(""); setAdding(false);
      toast("Note added", "success");
    } catch {
      toast("Failed to add note", "error");
    }
  };

  const handleUpdated = (updated) => onNotesChange(notes.map(n => n.id === updated.id ? updated : n));
  const handleDeleted = (id) => onNotesChange(notes.filter(n => n.id !== id));

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <span className="section-header" style={{ margin: 0 }}>Notes ({notes.length})</span>
        <button className="btn-ghost" onClick={() => setAdding(!adding)} style={{ padding: "4px 8px", display: "flex", alignItems: "center", gap: 4 }}>
          <Plus size={13} /> Add Note
        </button>
      </div>

      {adding && (
        <div style={{ background: "var(--bg-elevated)", borderRadius: 8, padding: 12, border: "1px solid var(--accent)", marginBottom: 12 }}>
          <input className="input" placeholder="Highlighted text (optional)..." value={highlight}
            onChange={e => setHighlight(e.target.value)} style={{ marginBottom: 8 }} />
          <input className="input" placeholder="Page number (optional)..." type="number" value={page}
            onChange={e => setPage(e.target.value)} style={{ marginBottom: 8 }} />
          <textarea className="input" rows={3} placeholder="Your note..." value={content}
            onChange={e => setContent(e.target.value)} style={{ marginBottom: 8 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn-primary" onClick={submit} style={{ padding: "6px 12px" }}>Save</button>
            <button className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {notes.length === 0 && !adding && (
          <p style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", padding: "20px 0" }}>
            No notes yet. Click "Add Note" to start.
          </p>
        )}
        {notes.map(note => (
          <NoteItem key={note.id} note={note} paperId={paperId} onUpdated={handleUpdated} onDeleted={handleDeleted} />
        ))}
      </div>
    </div>
  );
}

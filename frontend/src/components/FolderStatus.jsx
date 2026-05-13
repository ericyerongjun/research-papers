import { useEffect, useState } from "react";
import { Folder, FolderOpen } from "lucide-react";
import { getFolderStatus } from "../api/discovery";
import { useToast } from "./Toast";

/**
 * Shown at the bottom of the sidebar. Polls the /folder/status endpoint
 * every 5 s and toasts when new PDFs are detected and ingested.
 */
export default function FolderStatus() {
  const [status, setStatus] = useState(null);
  const [prevUntracked, setPrevUntracked] = useState(null);
  const toast = useToast();

  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const s = await getFolderStatus();
        if (!mounted) return;
        // Toast when untracked count drops (= new paper was ingested)
        if (prevUntracked !== null && prevUntracked > 0 && s.untracked.length < prevUntracked) {
          toast(`${prevUntracked - s.untracked.length} PDF(s) ingested from /papers folder`, "success");
        }
        // Toast when new untracked files appear
        if (prevUntracked !== null && s.untracked.length > prevUntracked) {
          toast(`${s.untracked.length - prevUntracked} new PDF(s) detected in /papers — ingesting…`, "info");
        }
        setPrevUntracked(s.untracked.length);
        setStatus(s);
      } catch {}
    };

    poll();
    const id = setInterval(poll, 5000);
    return () => { mounted = false; clearInterval(id); };
  }, [prevUntracked]);

  if (!status) return null;

  const hasUntracked = status.untracked.length > 0;

  return (
    <div style={{
      margin: "8px 8px 0",
      padding: "10px 12px",
      background: "var(--bg-elevated)",
      border: `1px solid ${hasUntracked ? "var(--accent)" : "var(--border)"}`,
      borderRadius: 8,
      fontSize: 12,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
        {hasUntracked
          ? <FolderOpen size={13} style={{ color: "var(--accent)" }} />
          : <Folder size={13} style={{ color: "var(--text-muted)" }} />}
        <span style={{ fontWeight: 500, color: hasUntracked ? "var(--accent)" : "var(--text-muted)" }}>
          /papers
        </span>
      </div>
      <div style={{ color: "var(--text-muted)", lineHeight: 1.5 }}>
        {status.tracked} tracked · {status.total_pdfs} total
        {hasUntracked && (
          <div style={{ color: "var(--accent)", marginTop: 3, display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: "var(--accent)", animation: "pulse 1.5s infinite" }} />
            {status.untracked.length} ingesting…
          </div>
        )}
      </div>
      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }`}</style>
    </div>
  );
}

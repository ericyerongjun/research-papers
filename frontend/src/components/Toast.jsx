import { createContext, useContext, useState, useCallback } from "react";
import { X } from "lucide-react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = "info") => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500);
  }, []);

  const remove = (id) => setToasts(prev => prev.filter(t => t.id !== id));

  return (
    <ToastContext.Provider value={addToast}>
      {children}
      <div style={{ position: "fixed", bottom: 20, right: 20, zIndex: 9999, display: "flex", flexDirection: "column", gap: 8 }}>
        {toasts.map(t => (
          <div key={t.id} style={{
            background: "var(--bg-elevated)",
            border: `1px solid var(--border)`,
            borderLeft: `3px solid ${t.type === "error" ? "var(--error)" : t.type === "success" ? "var(--success)" : "var(--accent)"}`,
            borderRadius: 8,
            padding: "12px 16px",
            maxWidth: 320,
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
            animation: "slideIn 150ms ease",
          }}>
            <span style={{ flex: 1, color: "var(--text-primary)", fontSize: 13, lineHeight: 1.5 }}>{t.message}</span>
            <button onClick={() => remove(t.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 0, display: "flex", alignItems: "center" }}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <style>{`@keyframes slideIn { from { opacity: 0; transform: translateX(20px); } to { opacity: 1; transform: translateX(0); } }`}</style>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

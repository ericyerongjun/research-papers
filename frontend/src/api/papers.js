import client from "./client";

export const getPapers = (params = {}) => client.get("/papers", { params }).then(r => r.data);
export const getPaper = (id) => client.get(`/papers/${id}`).then(r => r.data);
export const updatePaper = (id, data) => client.put(`/papers/${id}`, data).then(r => r.data);
export const deletePaper = (id) => client.delete(`/papers/${id}`).then(r => r.data);

export const uploadPDF = (file) => {
  const form = new FormData();
  form.append("file", file);
  return client.post("/papers/upload", form, { headers: { "Content-Type": "multipart/form-data" } }).then(r => r.data);
};
export const addByArxiv = (arxiv_id) => client.post("/papers/arxiv", { arxiv_id }).then(r => r.data);
export const addByDOI = (doi) => client.post("/papers/doi", { doi }).then(r => r.data);

export const addNote = (paperId, data) => client.post(`/papers/${paperId}/notes`, data).then(r => r.data);
export const updateNote = (paperId, noteId, data) => client.put(`/papers/${paperId}/notes/${noteId}`, data).then(r => r.data);
export const deleteNote = (paperId, noteId) => client.delete(`/papers/${paperId}/notes/${noteId}`).then(r => r.data);

export const getRelated = (paperId) => client.get(`/papers/${paperId}/related`).then(r => r.data);
export const recategorize = (paperId) => client.post(`/papers/${paperId}/recategorize`).then(r => r.data);

export const addPaperTag = (paperId, tagId) => client.post(`/papers/${paperId}/tags`, { tag_id: tagId }).then(r => r.data);
export const removePaperTag = (paperId, tagId) => client.delete(`/papers/${paperId}/tags/${tagId}`).then(r => r.data);

export const getStats = () => client.get("/stats").then(r => r.data);
export const getGraph = () => client.get("/graph").then(r => r.data);

export const exportBibtex = (collectionId) => {
  const params = collectionId ? { collection_id: collectionId } : {};
  return client.get("/export/bibtex", { params }).then(r => r.data);
};
export const exportNotes = (paperId) => client.get(`/export/notes/${paperId}`).then(r => r.data);

export const getPdfUrl = (paperId) =>
  `${import.meta.env.VITE_API_URL || "http://localhost:8777"}/pdfs/${paperId}`;

export const getExplanation = (paperId) => client.get(`/papers/${paperId}/explanation`).then(r => r.data);
export const regenerateExplanation = (paperId) => client.post(`/papers/${paperId}/explanation/regenerate`).then(r => r.data);

import client from "./client";

export const getCollections = () => client.get("/collections").then(r => r.data);
export const getCollection = (id) => client.get(`/collections/${id}`).then(r => r.data);
export const createCollection = (data) => client.post("/collections", data).then(r => r.data);
export const updateCollection = (id, data) => client.put(`/collections/${id}`, data).then(r => r.data);
export const deleteCollection = (id) => client.delete(`/collections/${id}`).then(r => r.data);
export const addPaperToCollection = (collectionId, paperId) =>
  client.post(`/collections/${collectionId}/papers`, { paper_id: paperId }).then(r => r.data);
export const removePaperFromCollection = (collectionId, paperId) =>
  client.delete(`/collections/${collectionId}/papers/${paperId}`).then(r => r.data);

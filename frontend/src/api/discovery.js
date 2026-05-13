import client from "./client";

export const discoverArxiv = (data) =>
  client.post("/discover/arxiv", data).then(r => r.data);

export const discoverHuggingFace = (date) =>
  client.get("/discover/huggingface", { params: date ? { date } : {} }).then(r => r.data);

export const importDiscovered = (arxiv_id) =>
  client.post("/discover/import", { arxiv_id }).then(r => r.data);

export const getFolderStatus = () =>
  client.get("/folder/status").then(r => r.data);

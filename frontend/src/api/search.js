import client from "./client";

export const semanticSearch = (query, limit = 10) =>
  client.post("/search/semantic", { query, limit }).then(r => r.data);

import type { Mode, RaceState, TrainStatus, WeightInfo } from "./types";

const BASE = import.meta.env.VITE_API_BASE ?? "";

function detailOf(body: unknown, fallback: string): string {
  if (!body || typeof body !== "object" || !("detail" in body)) return fallback;
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0] && typeof detail[0] === "object" && "msg" in detail[0]) {
    return String((detail[0] as { msg: unknown }).msg);
  }
  return fallback;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    throw new Error(detailOf(body, `The stadium replied ${response.status}.`));
  }
  return response.json() as Promise<T>;
}

export const api = {
  createRace(body: { mode: Mode; seed?: number | null }) {
    return request<RaceState>("/api/races", { method: "POST", body: JSON.stringify(body) });
  },
  step(id: string, action: number, generation: number) {
    return request<RaceState>(`/api/races/${id}/step`, {
      method: "POST",
      body: JSON.stringify({ action, generation }),
    });
  },
  reset(id: string, body: { mode?: Mode; seed?: number | null; randomSeed?: boolean }) {
    return request<RaceState>(`/api/races/${id}/reset`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  setMode(id: string, mode: Mode) {
    return request<RaceState>(`/api/races/${id}/mode`, {
      method: "POST",
      body: JSON.stringify({ mode }),
    });
  },
  trainStatus() {
    return request<TrainStatus>("/api/train");
  },
  startTrain(body: { races: number; epochs: number; seed: number; warmStart: boolean }) {
    return request<TrainStatus>("/api/train", { method: "POST", body: JSON.stringify(body) });
  },
  startEval(n: number) {
    return request<TrainStatus>("/api/evaluate", {
      method: "POST",
      body: JSON.stringify({ n, seed0: 80000 }),
    });
  },
  weights() {
    return request<WeightInfo>("/api/weights");
  },
  saveWeights() {
    return request<WeightInfo>("/api/weights/save", { method: "POST" });
  },
  loadWeights() {
    return request<WeightInfo>("/api/weights/load", { method: "POST" });
  },
  restoreWeights() {
    return request<WeightInfo>("/api/weights/restore", { method: "POST" });
  },
  async uploadWeights(file: File) {
    const data = new FormData();
    data.append("file", file);
    const response = await fetch(`${BASE}/api/weights/upload`, { method: "POST", body: data });
    if (!response.ok) {
      let body: unknown = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }
      throw new Error(detailOf(body, "That file could not be loaded."));
    }
    return response.json() as Promise<WeightInfo>;
  },
};

import { useCallback, useEffect, useRef, useState } from "react";
export type Item = {
  key: string;
  value: string | number | boolean;
  frequency: number;
  recency: number;
};
export type Op = {
  op: "GET" | "PUT" | "STATE";
  key?: string;
  value?: string | number | boolean;
};
export type Event = Op & {
  number: number;
  hit: boolean | null;
  result: string;
  evicted: Item | null;
  node?: Item;
  explanation?: { candidates: Item[]; tie: boolean; reason: string };
};
export type Metrics = {
  capacity: number;
  size: number;
  hits: number;
  misses: number;
  hit_ratio: number;
  evictions: number;
  operations: number;
};
export type Snapshot = {
  metrics: Metrics;
  items: Item[];
  buckets: Record<string, string[]>;
  min_frequency: number;
  history: Event[];
  timeline: (Metrics & { number: number })[];
  evictions: Event[];
};
export type Comparison = Metrics & {
  policy: string;
  timeline: { number: number; hit_ratio: number }[];
};
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch("/api" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Invalid request. Check the inputs and try again.",
    );
  }
  return response.json();
}
export function useSession(initialCapacity = 8, persist = false) {
  const [id, setId] = useState("");
  const [data, setData] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const gate = useRef(false);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = persist
          ? localStorage.getItem("campuscache-session")
          : null;
        if (saved) {
          try {
            const s = await api<Snapshot>("/sessions/" + saved);
            if (active) {
              setId(saved);
              setData(s);
            }
            return;
          } catch {
            localStorage.removeItem("campuscache-session");
          }
        }
        const s = await api<Snapshot & { id: string }>("/sessions", {
          capacity: initialCapacity,
        });
        if (active) {
          setId(s.id);
          setData(s);
          if (persist) localStorage.setItem("campuscache-session", s.id);
        }
      } catch (e) {
        if (active)
          setError(
            e instanceof Error ? e.message : "Cannot connect to the backend",
          );
      }
    })();
    return () => {
      active = false;
    };
  }, [initialCapacity, persist]);
  const request = useCallback(
    async (path: string, body: unknown) => {
      if (!id || gate.current) return null;
      gate.current = true;
      setBusy(true);
      setError("");
      try {
        const s = await api<Snapshot>("/sessions/" + id + path, body);
        setData(s);
        return s;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Request failed");
        return null;
      } finally {
        gate.current = false;
        setBusy(false);
      }
    },
    [id],
  );
  const execute = useCallback(
    (operations: Op[]) => request("/operations", { operations }),
    [request],
  );
  const reset = useCallback(
    (capacity: number) => request("/reset", { capacity }),
    [request],
  );
  return { id, data, busy, error, setError, execute, reset };
}
export type Session = ReturnType<typeof useSession>;
export function parseCommand(raw: string): Op {
  const text = raw.trim();
  if (/^STATE(?:\(\))?$/i.test(text)) return { op: "STATE" };
  const match = /^(GET|PUT)\s*\(\s*(.*?)\s*\)$/i.exec(text);
  if (!match) throw new Error("Use GET(key), PUT(key, value), or STATE.");
  const op = match[1].toUpperCase() as "GET" | "PUT";
  const comma = match[2].indexOf(",");
  let key = (op === "PUT" ? match[2].slice(0, comma) : match[2]).trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  )
    key = key.slice(1, -1);
  if (!key || key.length > 100 || (op === "GET" && key.includes(",")))
    throw new Error(
      "Enter a key between 1 and 100 characters. GET accepts one key.",
    );
  if (op === "GET") return { op, key };
  if (comma < 1)
    throw new Error("PUT needs a key and a value, separated by a comma.");
  const valueText = match[2].slice(comma + 1).trim();
  if (!valueText) throw new Error("PUT needs a value.");
  let value;
  try {
    value = JSON.parse(valueText);
  } catch {
    value = valueText;
  }
  if (
    !["string", "number", "boolean"].includes(typeof value) ||
    (typeof value === "string" && value.length > 1000)
  )
    throw new Error(
      "Values must be a string, number, or boolean (up to 1000 characters).",
    );
  return { op, key, value };
}
export const SAMPLE: Op[] = [
  { op: "PUT", key: "DSA.pdf", value: 128 },
  { op: "PUT", key: "MATHS.pdf", value: 256 },
  { op: "PUT", key: "PHYSICS.pdf", value: 192 },
  { op: "PUT", key: "OS.pdf", value: 384 },
  { op: "PUT", key: "NETWORKS.pdf", value: 96 },
  { op: "PUT", key: "DBMS.pdf", value: 224 },
  { op: "GET", key: "DSA.pdf" },
  { op: "GET", key: "DSA.pdf" },
  { op: "GET", key: "OS.pdf" },
  { op: "GET", key: "MATHS.pdf" },
  { op: "GET", key: "DSA.pdf" },
  { op: "GET", key: "NOTES.pdf" },
  { op: "GET", key: "DBMS.pdf" },
  { op: "PUT", key: "AI.pdf", value: 512 },
  { op: "PUT", key: "ML.pdf", value: 448 },
  { op: "GET", key: "OS.pdf" },
  { op: "PUT", key: "CHEM.pdf", value: 160 },
  { op: "GET", key: "PHYSICS.pdf" },
];

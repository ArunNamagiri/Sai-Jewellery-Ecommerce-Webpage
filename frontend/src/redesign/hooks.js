import { useEffect, useRef, useState } from "react";

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export const inr = (v, digits = 2) =>
  v === undefined || v === null || !Number.isFinite(Number(v))
    ? "-"
    : Number(v).toLocaleString("en-IN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Animates a number from its previous value to the new one.
export function useCountUp(target, ms = 900) {
  const [val, setVal] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const to = Number(target);
    if (!Number.isFinite(to)) return;
    if (reduced()) {
      setVal(to);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let raf;
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = begin + (to - begin) * eased;
      setVal(cur);
      from.current = cur;
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return val;
}

// Loads gold + silver rates and keeps a small in-session history for the trend line.
export function useRates() {
  const [gold, setGold] = useState(null);
  const [silver, setSilver] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const [daily, setDaily] = useState([]);
  const [secondsLeft, setSecondsLeft] = useState(600);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [g, s] = await Promise.allSettled([
        fetch(`${API_URL}/api/gold-rates`).then((r) => r.json()),
        fetch(`${API_URL}/api/silver-rates`).then((r) => r.json()),
      ]);
      if (g.status === "fulfilled" && g.value?.success) {
        setGold(g.value.gold_rates);
        const p = Number(g.value.gold_rates?.rate_24k);
        if (Number.isFinite(p)) setHistory((h) => [...h.slice(-19), p]);
      } else {
        setError("Unable to load live gold rates.");
      }
      if (s.status === "fulfilled" && s.value?.success) setSilver(s.value.silver_rates);
      setSecondsLeft(600);
    } catch {
      setError("Unable to reach the server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch(`${API_URL}/api/gold-rates/history?days=30`)
      .then((r) => r.json())
      .then((d) => d?.success && Array.isArray(d.history) && setDaily(d.history))
      .catch(() => {});
    load();
    const poll = setInterval(load, 10 * 60 * 1000);
    const tick = setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { gold, silver, loading, error, history, daily, secondsLeft, reload: load };
}

// ---------- products ----------
export const productImages = (p) => {
  const urls = (p.images || []).map((i) => i.image_url).filter(Boolean);
  if (!urls.length && p.image_filename) urls.push(`${API_URL}/uploads/${p.image_filename}`);
  return urls;
};

export const isCustomOrder = (p) => p.availability_type === "custom_order" || Boolean(p.is_sample);
// Design-reference pieces are made-to-order and can be purchased even when
// they do not carry ready-stock quantities.
export const isPurchasable = (p) => isCustomOrder(p) || Number(p.stock_quantity) > 0;
export const maxQtyFor = (p) =>
  isCustomOrder(p) ? 10 : Math.max(1, Math.min(10, Number(p.stock_quantity) || 1));

// Loads the live catalogue (prices are calculated by the server from today's rates).
export function useProducts() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/products`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Failed to load products");
      setProducts(data.products || []);
      setError("");
    } catch (e) {
      setError(e.message || "Unable to load the catalogue.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // keep prices and stock fresh while the page stays open
    const poll = setInterval(() => load(true), 5 * 60 * 1000);
    const onVisible = () => document.visibilityState === "visible" && load(true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { products, loading, error, reload: () => load() };
}

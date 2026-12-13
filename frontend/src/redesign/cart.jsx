import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { productImages, maxQtyFor, isPurchasable } from "./hooks";

const CartContext = createContext(null);
const KEY = "sai_cart_v1";

const load = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const snapshot = (p) => ({
  id: p.id,
  name: p.name,
  image: productImages(p)[0] || "",
  price: Number(p.calculated_price) || 0,
  metal: p.metal_type,
  purity: p.purity,
  weight: Number(p.weight_grams) || 0,
  maxQty: maxQtyFor(p),
  available: isPurchasable(p),
});

export function CartProvider({ children }) {
  const [items, setItems] = useState(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      /* storage can be blocked; the cart then lasts for this visit only */
    }
  }, [items]);

  const add = useCallback((product, qty = 1) => {
    setItems((cur) => {
      const snap = snapshot(product);
      const found = cur.find((i) => i.id === snap.id);
      if (found) {
        return cur.map((i) => (i.id === snap.id ? { ...snap, qty: Math.min(snap.maxQty, i.qty + qty) } : i));
      }
      if (cur.length >= 20) return cur;
      return [...cur, { ...snap, qty: Math.min(snap.maxQty, qty) }];
    });
  }, []);

  const setQty = useCallback((id, qty) => {
    setItems((cur) =>
      cur.map((i) => (i.id === id ? { ...i, qty: Math.max(1, Math.min(i.maxQty, qty)) } : i))
    );
  }, []);

  const remove = useCallback((id) => setItems((cur) => cur.filter((i) => i.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);

  // Refresh prices/stock of cart lines from a fresh catalogue load.
  const sync = useCallback((products) => {
    const byId = new Map(products.map((p) => [p.id, p]));
    setItems((cur) =>
      cur.map((i) => {
        const p = byId.get(i.id);
        if (!p) return { ...i, available: false };
        const s = snapshot(p);
        return { ...s, qty: Math.min(i.qty, s.maxQty) };
      })
    );
  }, []);

  const count = items.reduce((n, i) => n + i.qty, 0);
  const subtotal = useMemo(() => items.reduce((n, i) => n + i.price * i.qty, 0), [items]);
  const has = useCallback((id) => items.some((i) => i.id === id), [items]);
  const qtyOf = useCallback((id) => items.find((i) => i.id === id)?.qty || 0, [items]);

  return (
    <CartContext.Provider value={{ items, add, setQty, remove, clear, sync, count, subtotal, has, qtyOf }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);

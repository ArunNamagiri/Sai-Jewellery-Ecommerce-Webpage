import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { createPortal } from "react-dom";
import { useProducts, productImages, isPurchasable, isCustomOrder, inr } from "../hooks";
import { useCart } from "../cart";
import { useToast } from "../toast";
import { PlaceholderArt } from "../Icons";

const METALS = [
  { key: "all", label: "All" },
  { key: "gold", label: "Gold" },
  { key: "silver", label: "Silver" },
];

function stockLabel(p) {
  if (p.is_sample) return { text: "Design reference", tone: "info" };
  if (isCustomOrder(p)) return { text: "Made to order", tone: "info" };
  const n = Number(p.stock_quantity);
  if (n <= 0) return { text: "Out of stock", tone: "bad" };
  if (n <= 3) return { text: `Only ${n} left`, tone: "warn" };
  return { text: "In stock", tone: "ok" };
}

function Photo({ product, index = 0 }) {
  const urls = productImages(product);
  const [failed, setFailed] = useState(false);
  const url = urls[index];
  if (!url || failed) return <PlaceholderArt metal={product.metal_type} />;
  return <img src={url} alt={product.name} loading="lazy" onError={() => setFailed(true)} />;
}

function Card({ p, onOpen, onAdd, onOrderNow, inCart }) {
  const stock = stockLabel(p);
  const buyable = isPurchasable(p);
  return (
    <article className="pcard">
      <button className="pcard-img" onClick={(event) => onOpen(p, event)} aria-label={`View ${p.name}`}>
        <Photo product={p} />
        <span className={`metal-tag ${p.metal_type}`}>{p.metal_type} {p.purity}</span>
      </button>
      <div className="pcard-body">
        <div className="pcard-meta">
          <span className={`stock ${stock.tone}`}>{stock.text}</span>
          <span>{Number(p.weight_grams)} g</span>
        </div>
        <h3>{p.name}</h3>
        {p.category && <p className="muted small">{p.category}</p>}
        <div className="pcard-price">
          <b>{`\u20B9${inr(p.calculated_price, 0)}`}</b>
          <span className="muted small">live rate price</span>
        </div>
        {inCart > 0 && <p className="small" style={{ color: "var(--gold-d)", fontWeight: 600, margin: "-4px 0 10px" }}>In your cart: {inCart}</p>}
        <div className="pcard-actions">
          <button className="sx-btn ghost" onClick={(event) => onOpen(p, event)}>Details</button>
          {buyable ? (
            <>
              <button className="sx-btn" onClick={() => onAdd(p)}>{inCart ? "Add one more" : "Add to cart"}</button>
              <button className="sx-btn pcard-order" onClick={() => onOrderNow(p)}>Order now</button>
            </>
          ) : (
            <Link className="sx-btn" to="/contact">Enquire</Link>
          )}
        </div>
      </div>
    </article>
  );
}

function Modal({ p, anchorRect, onClose, onAdd, onOrderNow }) {
  const urls = productImages(p);
  const [idx, setIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [modalPosition, setModalPosition] = useState({ top: 24, left: 24, width: "min(920px, calc(100vw - 32px))" });
  const buyable = isPurchasable(p);
  const stock = stockLabel(p);
  const maxQty = isCustomOrder(p) ? 10 : Math.max(1, Math.min(10, Number(p.stock_quantity) || 1));

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    const place = () => {
      const width = Math.min(920, window.innerWidth - 32);
      const height = Math.min(760, window.innerHeight - 32);
      if (window.innerWidth <= 760 || !anchorRect) {
        setModalPosition({ top: 16, left: 16, width: `calc(100vw - 32px)` });
        return;
      }
      const left = Math.max(16, Math.min(window.innerWidth - width - 16, anchorRect.left + anchorRect.width / 2 - width / 2));
      const top = Math.max(16, Math.min(window.innerHeight - height - 16, anchorRect.top + 18));
      setModalPosition({ top, left, width });
    };
    place();
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      document.body.style.overflow = "";
    };
  }, [onClose, anchorRect]);

  const makingLabel =
    p.making_charge_mode === "per_gram"
      ? `Making charges (\u20B9${inr(p.making_charge_per_gram, 0)}/g)`
      : "Making charges";

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal modal-anchored" style={modalPosition} role="dialog" aria-modal="true" aria-label={p.name} onClick={(e) => e.stopPropagation()}>
        <button className="modal-x" onClick={onClose} aria-label="Close">x</button>
        <div className="modal-grid">
          <div>
            <div className="modal-photo"><Photo product={p} index={idx} /></div>
            {urls.length > 1 && (
              <div className="thumbs">
                {urls.map((u, i) => (
                  <button key={u} className={i === idx ? "on" : ""} onClick={() => setIdx(i)} aria-label={`Photo ${i + 1}`}>
                    <img src={u} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <span className={`metal-tag inline ${p.metal_type}`}>{p.metal_type} {p.purity}</span>
            <h3 className="modal-title">{p.name}</h3>
            <p className="muted">{p.description || "Crafted by Sai Jewellery Store."}</p>
            <dl className="specs">
              <div><dt>Weight</dt><dd>{Number(p.weight_grams)} g</dd></div>
              {p.sku && <div><dt>SKU</dt><dd>{p.sku}</dd></div>}
              {p.craftsmanship_type && <div><dt>Craft</dt><dd>{String(p.craftsmanship_type).replace(/_/g, " ")}</dd></div>}
              <div><dt>Availability</dt><dd><span className={`stock ${stock.tone}`}>{stock.text}</span></dd></div>
            </dl>
            <div className="breakup">
              <div><span>{`Metal (${Number(p.weight_grams)} g x \u20B9${inr(p.gold_rate_per_gram)}/g)`}</span><span>{`\u20B9${inr(p.gold_value)}`}</span></div>
              <div><span>{makingLabel}</span><span>{`\u20B9${inr(p.making_charges)}`}</span></div>
              {Number(p.stone_price) > 0 && <div><span>Stone setting</span><span>{`\u20B9${inr(p.stone_price)}`}</span></div>}
              <div className="total"><span>Total</span><span>{`\u20B9${inr(p.calculated_price)}`}</span></div>
            </div>
            <p className="muted small">Price follows today's live metal rate. The final amount is confirmed again at checkout.</p>
            {buyable ? (
              <div className="buy-row">
                <div className="stepper" aria-label="Quantity">
                  <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease">-</button>
                  <span>{qty}</span>
                  <button onClick={() => setQty((q) => Math.min(maxQty, q + 1))} aria-label="Increase">+</button>
                </div>
                <button className="sx-btn" onClick={() => { onAdd(p, qty); onClose(); }}>Add to cart</button>
                <button className="sx-btn ghost" onClick={() => { onOrderNow(p, qty); onClose(); }}>Order now</button>
              </div>
            ) : (
              <div className="buy-row"><Link className="sx-btn" to="/contact" onClick={onClose}>Enquire about this piece</Link></div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Shop() {
  const { products, loading, error, reload } = useProducts();
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(null);

  const metal = params.get("metal") || "all";
  const cat = params.get("cat") || "all";
  const sort = params.get("sort") || "new";
  const q = params.get("q") || "";
  const inStockOnly = params.get("stock") === "1";

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (!v || v === "all" || (k === "sort" && v === "new")) next.delete(k);
    else next.set(k, v);
    if (k === "metal") next.delete("cat");
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (products.length) cart.sync(products);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products]);

  const counts = useMemo(() => {
    const c = { all: products.length, gold: 0, silver: 0 };
    products.forEach((p) => { if (c[p.metal_type] !== undefined) c[p.metal_type] += 1; });
    return c;
  }, [products]);

  const categories = useMemo(() => {
    const set = new Set();
    products.filter((p) => metal === "all" || p.metal_type === metal).forEach((p) => p.category && set.add(p.category));
    return [...set].sort();
  }, [products, metal]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    let list = products.filter((p) => {
      if (metal !== "all" && p.metal_type !== metal) return false;
      if (cat !== "all" && p.category !== cat) return false;
      if (inStockOnly && !isPurchasable(p)) return false;
      if (term && !`${p.name} ${p.category} ${p.purity} ${p.description || ""}`.toLowerCase().includes(term)) return false;
      return true;
    });
    if (sort === "low") list = [...list].sort((a, b) => a.calculated_price - b.calculated_price);
    if (sort === "high") list = [...list].sort((a, b) => b.calculated_price - a.calculated_price);
    if (sort === "name") list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [products, metal, cat, q, sort, inStockOnly]);

  const add = (p, qty = 1) => {
    cart.add(p, qty);
    toast(`${p.name} added to your cart.`);
  };

  const orderNow = (p, qty = 1) => {
    cart.add(p, qty);
    toast(`${p.name} added to your cart. Opening cart...`);
    navigate("/cart");
  };

  const openDetails = (product, event) => {
    const rect = event?.currentTarget?.getBoundingClientRect?.();
    setOpen({ product, rect: rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null });
  };

  return (
    <section className="shop">
      <header className="page-head rise" style={{ "--d": "0ms" }}>
        <div>
          <p className="eyebrow">SHOP</p>
          <h2>Gold and Silver Jewellery</h2>
          <p className="muted">Prices are calculated from today's live metal rates and refresh automatically.</p>
        </div>
        <Link className="sx-btn ghost" to="/dashboard">Today's rates</Link>
      </header>

      <div className="toolbar rise" style={{ "--d": "80ms" }}>
        <div className="tabs" role="tablist" aria-label="Metal">
          {METALS.map((m) => (
            <button key={m.key} role="tab" aria-selected={metal === m.key} className={`tab ${metal === m.key ? "on" : ""}`} onClick={() => setParam("metal", m.key)}>
              {m.label} <i>{counts[m.key]}</i>
            </button>
          ))}
        </div>
        <input type="search" value={q} onChange={(e) => setParam("q", e.target.value)} placeholder="Search necklace, ring, payal..." aria-label="Search products" />
        <select value={sort} onChange={(e) => setParam("sort", e.target.value)} aria-label="Sort">
          <option value="new">Newest</option>
          <option value="low">Price: low to high</option>
          <option value="high">Price: high to low</option>
          <option value="name">Name A to Z</option>
        </select>
        <label className="check"><input type="checkbox" checked={inStockOnly} onChange={(e) => setParam("stock", e.target.checked ? "1" : "")} /> Available now</label>
      </div>

      {categories.length > 0 && (
        <div className="chips rise" style={{ "--d": "120ms" }}>
          <button className={`chip ${cat === "all" ? "on" : ""}`} onClick={() => setParam("cat", "all")}>All types</button>
          {categories.map((c) => (
            <button key={c} className={`chip ${cat === c ? "on" : ""}`} onClick={() => setParam("cat", c)}>{c}</button>
          ))}
        </div>
      )}

      {error && (
        <div className="alert" role="alert">{error} <button className="link-btn" onClick={reload}>Try again</button></div>
      )}

      {loading && (
        <div className="pgrid">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton tall" />)}</div>
      )}

      {!loading && !error && shown.length === 0 && (
        <div className="panel empty">
          <h3>No pieces match</h3>
          <p className="muted">Try another search, or ask us about a custom design.</p>
          <Link className="sx-btn" to="/contact">Send an enquiry</Link>
        </div>
      )}

      <div className="pgrid">
        {shown.map((p, i) => (
          <div key={p.id} className="rise" style={{ "--d": `${Math.min(i, 8) * 60}ms` }}>
            <Card p={p} onOpen={openDetails} onAdd={add} onOrderNow={orderNow} inCart={cart.qtyOf(p.id)} />
          </div>
        ))}
      </div>

      {open &&
        createPortal(
          <div className="sx-app sx-portal">
            <Modal p={open.product} anchorRect={open.rect} onClose={() => setOpen(null)} onAdd={add} onOrderNow={orderNow} />
          </div>,
          document.body
        )}
    </section>
  );
}

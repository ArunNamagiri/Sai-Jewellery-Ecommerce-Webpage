import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../useAuth";
import { API_URL, inr } from "../hooks";

const STEPS = ["placed", "confirmed", "processing", "shipped", "delivered"];

function Progress({ status }) {
  const raw = String(status || "").toLowerCase();
  const s = ({ requested: "placed", ready: "shipped", completed: "delivered" })[raw] || raw;
  const idx = STEPS.indexOf(s);
  if (s === "cancelled" || s === "canceled") return <div className="cancelled">Order cancelled</div>;
  const at = idx === -1 ? 0 : idx;
  return (
    <ol className="steps" aria-label={`Order status: ${status}`}>
      {STEPS.map((st, i) => (
        <li key={st} className={i <= at ? "on" : ""}>
          <i />
          <span>{st}</span>
        </li>
      ))}
    </ol>
  );
}

export default function Orders() {
  const { user, session, signIn, ready } = useAuth();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    if (!session?.access_token) return;
    let on = true;
    setError("");
    fetch(`${API_URL}/api/orders/mine`, { headers: { Authorization: `Bearer ${session.access_token}` } })
      .then((r) => r.json())
      .then((d) => {
        if (!on) return;
        if (!d.success) throw new Error(d.message || "Unable to load orders.");
        setOrders(d.orders);
      })
      .catch((e) => on && setError(e.message));
    return () => {
      on = false;
    };
  }, [session]);

  const shown = useMemo(
    () => (orders || []).filter((o) => filter === "all" || String(o.payment_status || "").toLowerCase() === filter),
    [orders, filter]
  );
  const spent = useMemo(
    () => (orders || []).filter((o) => String(o.payment_status || "").toLowerCase() === "paid").reduce((a, o) => a + Number(o.total_amount || 0), 0),
    [orders]
  );

  if (ready && !user) {
    return (
      <section className="orders">
        <div className="panel gate rise">
          <h3>Sign in to see your orders</h3>
          <p className="muted">Your order history is private to your account.</p>
          <button className="sx-btn google" onClick={signIn}><span className="g">G</span> Continue with Google</button>
        </div>
      </section>
    );
  }

  return (
    <section className="orders">
      <header className="page-head rise" style={{ "--d": "0ms" }}>
        <div>
          <p className="eyebrow">ORDERS</p>
          <h2>Your orders</h2>
          <p className="muted">Status, payment and items for every order.</p>
        </div>
      </header>

      {error && <div className="alert" role="alert">{error}</div>}

      {orders && (
        <div className="stats rise" style={{ "--d": "80ms" }}>
          <div><b>{orders.length}</b><span>Total orders</span></div>
          <div><b>{orders.filter((o) => String(o.payment_status).toLowerCase() === "paid").length}</b><span>Paid</span></div>
          <div><b>{`\u20B9${inr(spent, 0)}`}</b><span>Paid total</span></div>
        </div>
      )}

      <div className="chips rise" style={{ "--d": "140ms" }}>
        {["all", "paid", "pending", "failed"].map((f) => (
          <button key={f} className={`chip ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>

      {!orders && !error && <div className="skeletons">{[0, 1, 2].map((i) => <div key={i} className="skeleton" />)}</div>}

      {orders && shown.length === 0 && (
        <div className="panel empty rise">
          <h3>No orders here yet</h3>
          <p className="muted">When you place an order it will show up here.</p>
          <Link className="sx-btn" to="/dashboard">See today's rates</Link>
        </div>
      )}

      <div className="order-list">
        {shown.map((o, i) => {
          const open = openId === o.id;
          return (
            <article key={o.id} className="order rise" style={{ "--d": `${200 + i * 70}ms` }}>
              <button className="order-head" onClick={() => setOpenId(open ? null : o.id)} aria-expanded={open}>
                <div>
                  <strong>Order #{o.id}</strong>
                  <span className="muted small">{new Date(o.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
                </div>
                <span className={`pill ${String(o.payment_status || "").toLowerCase()}`}>{o.payment_status || "unknown"}</span>
                <b>{`\u20B9${inr(o.total_amount)}`}</b>
                <span className={`chev ${open ? "up" : ""}`} aria-hidden="true" />
              </button>
              <Progress status={o.status} />
              <div className={`order-body ${open ? "open" : ""}`}>
                <div className="inner">
                  <table>
                    <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
                    <tbody>
                      {o.items.map((it, k) => (
                        <tr key={k}>
                          <td>{it.name}</td>
                          <td>{it.quantity}</td>
                          <td>{`\u20B9${inr(it.unit_price)}`}</td>
                          <td>{`\u20B9${inr(it.line_total)}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {Number(o.discount_amount || 0) > 0 && <p className="muted small">Coupon {o.coupon_code} discount: −{`₹${inr(o.discount_amount)}`}</p>}
                  <p className="muted small">Need help with this order? <Link to="/contact">Contact us</Link> and mention order #{o.id}.</p>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

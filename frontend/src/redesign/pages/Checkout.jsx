import React, { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { useAuth } from "../useAuth";
import { useCart } from "../cart";
import { useToast } from "../toast";
import { API_URL, inr } from "../hooks";
import PhoneField from "../PhoneField";

const rupee = (n) => `\u20B9${inr(n, 0)}`;

const loadCashfree = () =>
  new Promise((resolve, reject) => {
    if (window.Cashfree) return resolve();
    const s = document.createElement("script");
    s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    s.onload = resolve;
    s.onerror = () => reject(new Error("Unable to load the payment page. Check your connection and try again."));
    document.body.appendChild(s);
  });

export default function Checkout() {
  const { user, session, signIn, ready } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("online");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    setName((n) => n || user.name || "");
    const parsed = parsePhoneNumberFromString(String(user.phone || "").trim());
    setPhone((cur) => cur || (parsed?.isValid() ? parsed.number : ""));
  }, [user]);

  // A cart emptied by a successful order should not strand the customer here.
  if (cart.items.length === 0 && !busy) return <Navigate to="/cart" replace />;

  const unavailable = cart.items.filter((i) => !i.available);
  const canCheckout = cart.items.length > 0 && unavailable.length === 0;
  const subtotal = appliedCoupon?.subtotal ?? cart.subtotal;
  const total = appliedCoupon?.total ?? cart.subtotal;

  const authHeaders = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` });
  const lineItems = () => cart.items.map((i) => ({ product_id: i.id, quantity: i.qty }));

  const validate = () => {
    if (name.trim().length < 2) return "Please enter your name.";
    const p = parsePhoneNumberFromString(phone.trim());
    if (!p || !p.isValid()) return "Please enter a valid mobile number.";
    if (!canCheckout) return "Remove unavailable items from your cart before checkout.";
    return "";
  };

  const orderBody = () =>
    JSON.stringify({
      name: name.trim(),
      phone: parsePhoneNumberFromString(phone.trim())?.number || "",
      items: lineItems(),
      coupon_code: appliedCoupon?.code || null,
    });

  const choose = (method) => {
    setPaymentMethod(method);
    setAppliedCoupon(null); // eligibility depends on payment method
    setError("");
  };

  const applyCoupon = async () => {
    if (!couponInput.trim()) return setError("Enter a coupon code.");
    setCouponBusy(true);
    setError("");
    try {
      const res = await fetch(`${API_URL}/api/coupons/validate`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ code: couponInput.trim(), items: lineItems(), payment_method: paymentMethod }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Coupon could not be applied.");
      setAppliedCoupon({ code: data.code, discount: Number(data.discount), total: Number(data.total), subtotal: Number(data.subtotal) });
      toast(`Coupon ${data.code} applied.`);
    } catch (e) {
      setAppliedCoupon(null);
      setError(e.message);
    } finally {
      setCouponBusy(false);
    }
  };

  const payOnline = async () => {
    const v = validate();
    if (v) return setError(v);
    setError("");
    setBusy("pay");
    try {
      const res = await fetch(`${API_URL}/api/payments/cashfree/create-order`, { method: "POST", headers: authHeaders(), body: orderBody() });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Unable to start payment.");
      if (!data.payment_session_id) throw new Error("The payment provider did not return a session.");
      await loadCashfree();
      const cf = window.Cashfree({ mode: data.cashfree_mode || "sandbox" });
      await cf.checkout({ paymentSessionId: data.payment_session_id, redirectTarget: "_self" });
    } catch (e) {
      setError(e.message);
      setBusy("");
    }
  };

  const placeCod = async () => {
    const v = validate();
    if (v) return setError(v);
    setError("");
    setBusy("cod");
    try {
      const res = await fetch(`${API_URL}/api/orders`, { method: "POST", headers: authHeaders(), body: orderBody() });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Unable to place your order request.");
      cart.clear();
      toast(data.message || "Order request received.");
      nav("/orders");
    } catch (e) {
      setError(e.message);
      setBusy("");
    }
  };

  if (!ready) return null;

  if (!user) {
    return (
      <section className="cart">
        <div className="panel empty rise">
          <h3>Sign in to checkout</h3>
          <p className="muted">Your cart is saved. Sign in to continue to payment.</p>
          <button className="sx-btn google" onClick={signIn}><span className="g">G</span> Continue with Google</button>
        </div>
      </section>
    );
  }

  return (
    <section className="cart checkout">
      <header className="page-head rise" style={{ "--d": "0ms" }}>
        <div>
          <p className="eyebrow">CHECKOUT</p>
          <h2>Review and pay</h2>
          <p className="muted">Prices are confirmed by the server at the moment you pay.</p>
        </div>
        <Link to="/cart" className="sx-btn ghost">Back to cart</Link>
      </header>

      <div className="cart-grid">
        <div className="cart-lines">
          <div className="panel rise" style={{ "--d": "60ms" }}>
            <h4>1. Contact details</h4>
            <div className="form">
              <label>Name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
              <label>Mobile number<PhoneField value={phone} onChange={setPhone} /></label>
              <p className="muted small">Signed in as {user.email}</p>
            </div>
          </div>

          <div className="panel rise" style={{ "--d": "120ms" }}>
            <h4>2. Payment method</h4>
            <div className="payment-choice-group" role="group" aria-label="Choose payment method">
              <label className={`payment-choice ${paymentMethod === "online" ? "selected" : ""}`}>
                <input type="radio" name="payment-method" value="online" checked={paymentMethod === "online"} onChange={() => choose("online")} />
                <span><strong>Pay online with Cashfree</strong><small>UPI, cards, net banking and wallets on Cashfree's secure page</small></span>
              </label>
              <label className={`payment-choice ${paymentMethod === "cod" ? "selected" : ""}`}>
                <input type="radio" name="payment-method" value="cod" checked={paymentMethod === "cod"} onChange={() => choose("cod")} />
                <span><strong>Pay at store / Cash on Delivery</strong><small>Send an order request and settle payment with the store</small></span>
              </label>
            </div>
          </div>

          <div className="panel rise" style={{ "--d": "180ms" }}>
            <h4>3. Items ({cart.count})</h4>
            <div className="co-items">
              {cart.items.map((i) => (
                <div key={i.id} className={`co-item ${i.available ? "" : "off"}`}>
                  <div className="cline-img">{i.image ? <img src={i.image} alt={i.name} loading="lazy" /> : <span>{i.metal}</span>}</div>
                  <div className="cline-info">
                    <strong>{i.name}</strong>
                    <span className="muted small">{i.metal} {i.purity} | {i.weight} g | Qty {i.qty}</span>
                    {!i.available && <span className="stock bad">No longer available. Remove it in your cart.</span>}
                  </div>
                  <b className="cline-price">{rupee(i.price * i.qty)}</b>
                </div>
              ))}
            </div>
          </div>
        </div>

        <aside className="panel summary rise" style={{ "--d": "150ms" }}>
          <h4>Order summary</h4>
          <div className="sum-row"><span>Subtotal</span><b>{rupee(subtotal)}</b></div>
          <div className="form" style={{ margin: "14px 0" }}>
            <label>Coupon code
              <div style={{ display: "flex", gap: 8 }}>
                <input value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="Enter coupon code" disabled={!!appliedCoupon} />
                {appliedCoupon
                  ? <button type="button" className="sx-btn ghost" onClick={() => { setAppliedCoupon(null); setCouponInput(""); }}>Remove</button>
                  : <button type="button" className="sx-btn" onClick={applyCoupon} disabled={couponBusy}>{couponBusy ? "Checking..." : "Apply"}</button>}
              </div>
            </label>
            {appliedCoupon && <div className="sum-row"><span>Discount ({appliedCoupon.code})</span><b style={{ color: "#16803c" }}>−{rupee(appliedCoupon.discount)}</b></div>}
          </div>
          <div className="sum-row total"><strong>{paymentMethod === "online" ? "Amount to pay" : "Estimated total"}</strong><strong>{rupee(total)}</strong></div>

          {error && <div className="alert" role="alert">{error}</div>}

          {paymentMethod === "online" ? (
            <button className="sx-btn payment-submit" onClick={payOnline} disabled={!!busy || !canCheckout}>
              {busy === "pay" ? "Opening secure payment..." : `Pay ${rupee(total)}`}
            </button>
          ) : (
            <button className="sx-btn payment-submit" onClick={placeCod} disabled={!!busy || !canCheckout}>
              {busy === "cod" ? "Sending order..." : "Place order — pay at store / COD"}
            </button>
          )}
          <p className="muted small" style={{ marginTop: 10 }}>
            {paymentMethod === "online"
              ? "You will be redirected to Cashfree to complete payment, then brought back here."
              : "No payment is taken now. The store will confirm your order."}
          </p>
        </aside>
      </div>
    </section>
  );
}

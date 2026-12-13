import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { useAuth } from "../useAuth";
import { useCart } from "../cart";
import { useToast } from "../toast";
import { API_URL, inr, useProducts } from "../hooks";
import PhoneField from "../PhoneField";

const loadCashfree = () =>
  new Promise((resolve, reject) => {
    if (window.Cashfree) return resolve();
    const s = document.createElement("script");
    s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    s.onload = resolve;
    s.onerror = () => reject(new Error("Unable to load the payment page. Check your connection and try again."));
    document.body.appendChild(s);
  });

export default function Cart() {
  const { user, session, signIn } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const { products } = useProducts();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("online");

  useEffect(() => {
    if (user) {
      setName((n) => n || user.name || "");

      const savedPhone = String(user.phone || "").trim();
      const parsed = parsePhoneNumberFromString(savedPhone);

      setPhone((current) => current || (parsed?.isValid() ? parsed.number : ""));
    }
  }, [user]);

  const unavailable = cart.items.filter((i) => !i.available);
  const canCheckout = cart.items.length > 0 && unavailable.length === 0;

  const validate = () => {
    if (name.trim().length < 2) {
      return "Please enter your name.";
    }

    const parsedPhone = parsePhoneNumberFromString(phone.trim());

    if (!parsedPhone || !parsedPhone.isValid()) {
      return "Please enter a valid mobile number.";
    }

    if (!canCheckout) {
      return "Remove unavailable items before checkout.";
    }

    return "";
  };

  const body = () => {
    const parsedPhone = parsePhoneNumberFromString(phone.trim());

    return JSON.stringify({
      name: name.trim(),
      phone: parsedPhone?.number || "",
      items: cart.items.map((i) => ({
        product_id: i.id,
        quantity: i.qty,
      })),
      coupon_code: appliedCoupon?.code || null,
    });
  };

  const applyCoupon = async () => {
    if (!session?.access_token) return setError("Please sign in to apply a coupon.");
    if (!couponInput.trim()) return setError("Enter a coupon code.");
    setCouponBusy(true); setError("");
    try {
      const res = await fetch(`${API_URL}/api/coupons/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ code: couponInput.trim(), items: cart.items.map((i) => ({ product_id: i.id, quantity: i.qty })), payment_method: paymentMethod === "cod" ? "cod" : "online" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Coupon could not be applied.");
      setAppliedCoupon({ code: data.code, discount: Number(data.discount), total: Number(data.total), subtotal: Number(data.subtotal) });
      toast(`Coupon ${data.code} applied successfully.`);
    } catch (e) { setAppliedCoupon(null); setError(e.message); }
    finally { setCouponBusy(false); }
  };
  const headers = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` });

  const payOnline = async () => {
    const v = validate();
    if (v) return setError(v);
    setError("");
    setBusy("pay");
    try {
      const res = await fetch(`${API_URL}/api/payments/cashfree/create-order`, { method: "POST", headers: headers(), body: body() });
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

  const requestOrder = async () => {
    const v = validate();
    if (v) return setError(v);
    setError("");
    setBusy("request");
    try {
      const res = await fetch(`${API_URL}/api/orders`, { method: "POST", headers: headers(), body: body() });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Unable to place your order request.");
      cart.clear();
      toast(data.message || "Order request received.");
      nav("/orders");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  if (cart.items.length === 0) {
    return (
      <section className="cart">
        <div className="panel empty rise">
          <h3>Your cart is empty</h3>
          <p className="muted">Browse our gold and silver collection and add pieces you love.</p>
          <Link className="sx-btn" to="/shop">Start shopping</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="cart">
      <header className="page-head rise" style={{ "--d": "0ms" }}>
        <div>
          <p className="eyebrow">CART</p>
          <h2>Your cart</h2>
          <p className="muted">{cart.count} {cart.count === 1 ? "item" : "items"}. Prices update with the live metal rate.</p>
        </div>
      </header>

      <div className="cart-grid">
        <div className="cart-lines">
          {cart.items.map((i, k) => (
            <div key={i.id} className={`cline rise ${i.available ? "" : "off"}`} style={{ "--d": `${k * 60}ms` }}>
              <div className="cline-img">{i.image ? <img src={i.image} alt={i.name} loading="lazy" /> : <span>{i.metal}</span>}</div>
              <div className="cline-info">
                <strong>{i.name}</strong>
                <span className="muted small">{i.metal} {i.purity} | {i.weight} g</span>
                {!i.available && <span className="stock bad">No longer available. Remove to continue.</span>}
              </div>
              <div className="stepper" aria-label={`Quantity for ${i.name}`}>
                <button onClick={() => cart.setQty(i.id, i.qty - 1)} aria-label="Decrease">-</button>
                <span>{i.qty}</span>
                <button onClick={() => cart.setQty(i.id, i.qty + 1)} aria-label="Increase" disabled={i.qty >= i.maxQty}>+</button>
              </div>
              <b className="cline-price">{`\u20B9${inr(i.price * i.qty, 0)}`}</b>
              <button className="link-btn" onClick={() => cart.remove(i.id)}>Remove</button>
            </div>
          ))}
        </div>

        <aside className="panel summary rise" style={{ "--d": "150ms" }}>
          <h4>Order summary</h4>
          <div className="sum-row"><span>Subtotal</span><b>{`\u20B9${inr(appliedCoupon?.subtotal ?? cart.subtotal, 0)}`}</b></div>
          <div className="form" style={{ margin: "14px 0" }}>
            <label>Coupon code
              <div style={{ display: "flex", gap: 8 }}>
                <input value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="Enter coupon code" disabled={!!appliedCoupon} />
                {appliedCoupon ? <button type="button" className="sx-btn ghost" onClick={() => { setAppliedCoupon(null); setCouponInput(""); }}>Remove</button> : <button type="button" className="sx-btn" onClick={applyCoupon} disabled={couponBusy || !user}>{couponBusy ? "Checking..." : "Apply"}</button>}
              </div>
            </label>
            {appliedCoupon && <div className="sum-row"><span>Discount ({appliedCoupon.code})</span><b style={{ color: "#16803c" }}>−{`\u20B9${inr(appliedCoupon.discount, 0)}`}</b></div>}
            {appliedCoupon && <div className="sum-row"><strong>Estimated total</strong><strong>{`\u20B9${inr(appliedCoupon.total, 0)}`}</strong></div>}
          </div>
          <p className="muted small">The server recalculates prices and coupon eligibility when you place the order.</p>

          {!user ? (
            <div className="gate-mini">
              <p className="muted">Sign in to place your order.</p>
              <button className="sx-btn google" onClick={signIn}><span className="g">G</span> Continue with Google</button>
            </div>
          ) : (
            <div className="form">
              <label>Name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
              <label>Mobile number<PhoneField value={phone} onChange={setPhone} /></label>
              {error && <div className="alert" role="alert">{error}</div>}
              <div className="payment-choice-group" role="group" aria-label="Choose payment method">
                <p className="payment-choice-heading">Choose how you want to pay</p>
                <label className={`payment-choice ${paymentMethod === "online" ? "selected" : ""}`}>
                  <input type="radio" name="payment-method" value="online" checked={paymentMethod === "online"} onChange={() => { setPaymentMethod("online"); setAppliedCoupon(null); }} />
                  <span><strong>Pay online with Cashfree</strong><small>Secure online payment using supported payment methods</small></span>
                </label>
                <label className={`payment-choice ${paymentMethod === "cod" ? "selected" : ""}`}>
                  <input type="radio" name="payment-method" value="cod" checked={paymentMethod === "cod"} onChange={() => { setPaymentMethod("cod"); setAppliedCoupon(null); }} />
                  <span><strong>Pay at store / Cash on Delivery</strong><small>Submit your order request and confirm payment with the store</small></span>
                </label>
              </div>
              {paymentMethod === "online" ? (
                <button className="sx-btn payment-submit" onClick={payOnline} disabled={!!busy || !canCheckout}>{busy === "pay" ? "Opening Cashfree..." : "Continue to secure payment"}</button>
              ) : (
                <button className="sx-btn payment-submit" onClick={requestOrder} disabled={!!busy || !canCheckout}>{busy === "request" ? "Sending order..." : "Place order — pay at store / COD"}</button>
              )}
            </div>
          )}
          <Link to="/shop" className="small back">Continue shopping</Link>
        </aside>
      </div>
    </section>
  );
}

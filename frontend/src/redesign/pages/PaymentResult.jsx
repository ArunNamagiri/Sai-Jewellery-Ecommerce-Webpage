import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../useAuth";
import { useCart } from "../cart";
import { API_URL } from "../hooks";

const MAX_CHECKS = 6;
const WAIT_MS = 3000;

// Cashfree returns the customer to /payment/result?payment_order_id=<id>.
// The outcome is always confirmed with the server, never trusted from the URL.
export default function PaymentResult() {
  const { session, ready, signIn } = useAuth();
  const cart = useCart();
  const loc = useLocation();
  const orderId = new URLSearchParams(loc.search).get("payment_order_id");
  const [state, setState] = useState("checking"); // checking | paid | failed | pending | error
  const [message, setMessage] = useState("");
  const [round, setRound] = useState(0);
  const cleared = useRef(false);
  const token = session?.access_token;
  const retry = () => { setState("checking"); setRound((r) => r + 1); };

  useEffect(() => {
    if (!orderId || !token) return;
    let active = true;
    let timer;
    const check = async (n) => {
      try {
        const r = await fetch(`${API_URL}/api/payments/cashfree/status/${encodeURIComponent(orderId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const d = await r.json();
        if (!active) return;
        if (!r.ok || !d.success) throw new Error(d.message || "Unable to verify payment.");
        if (d.payment_status === "paid") {
          if (!cleared.current) { cleared.current = true; cart.clear(); }
          return setState("paid");
        }
        if (d.payment_status === "failed") return setState("failed");
        if (d.payment_status === "unpaid") return setState("cod");
        if (n + 1 < MAX_CHECKS) timer = setTimeout(() => check(n + 1), WAIT_MS);
        else setState("pending");
      } catch (e) {
        if (!active) return;
        setMessage(e.message);
        setState("error");
      }
    };
    check(0);
    return () => { active = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, token, round]);

  const card = (icon, title, text, actions, tone = "") => (
    <section className="cart">
      <div className={`panel empty rise pay-result ${tone}`}>
        <div className="pay-icon" aria-hidden="true">{icon}</div>
        <h3>{title}</h3>
        <p className="muted">{text}</p>
        {orderId && <p className="small muted">Order reference: <b>#{orderId}</b></p>}
        <div className="pay-actions">{actions}</div>
      </div>
    </section>
  );

  if (!orderId) {
    return card("?", "No payment to show", "Open this page from a payment, or check your orders.",
      <Link className="sx-btn" to="/orders">View my orders</Link>);
  }
  if (!ready) return null;
  if (!token) {
    return card("🔒", "Sign in to see your payment", "Sign in with the account you used for checkout.",
      <button className="sx-btn google" onClick={signIn}><span className="g">G</span> Continue with Google</button>);
  }

  if (state === "checking") return card("…", "Confirming your payment", "Please wait while we confirm with the payment provider. Do not close this page.", null);
  if (state === "paid") {
    return card("✓", "Payment successful", "Thank you for shopping with Sai Jewellery. Your order is confirmed and the store will be in touch.",
      <>
        <Link className="sx-btn" to="/orders">View my orders</Link>
        <Link className="sx-btn ghost" to="/shop">Continue shopping</Link>
      </>, "ok");
  }
  if (state === "cod") {
    return card("🧾", "Order placed, payment pending", "No online payment was taken. Please pay at the store or on delivery. The store will confirm your order.",
      <>
        <Link className="sx-btn" to="/orders">View my orders</Link>
        <Link className="sx-btn ghost" to="/shop">Continue shopping</Link>
      </>);
  }
  if (state === "failed") {
    return card("✕", "Payment was not completed", "No money was taken for this attempt, or any amount debited will be refunded by your bank. Your cart is still saved.",
      <>
        <Link className="sx-btn" to="/checkout">Try again</Link>
        <Link className="sx-btn ghost" to="/cart">Back to cart</Link>
      </>, "bad");
  }
  if (state === "pending") {
    return card("⏳", "Payment is still processing", "We have not received confirmation yet. This can take a few minutes. Check again shortly before paying a second time.",
      <>
        <button className="sx-btn" onClick={retry}>Check again</button>
        <Link className="sx-btn ghost" to="/orders">View my orders</Link>
      </>);
  }
  return card("!", "Could not verify payment", message || "Something went wrong while checking your payment.",
    <>
      <button className="sx-btn" onClick={retry}>Try again</button>
      <Link className="sx-btn ghost" to="/orders">View my orders</Link>
    </>, "bad");
}

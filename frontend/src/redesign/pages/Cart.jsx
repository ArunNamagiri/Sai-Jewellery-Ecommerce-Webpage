import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../useAuth";
import { useCart } from "../cart";
import { inr } from "../hooks";

export default function Cart() {
  const { user, signIn } = useAuth();
  const cart = useCart();

  const unavailable = cart.items.filter((i) => !i.available);
  const canCheckout = cart.items.length > 0 && unavailable.length === 0;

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
          <div className="sum-row"><span>Subtotal</span><b>{`\u20B9${inr(cart.subtotal, 0)}`}</b></div>
          <p className="muted small">Coupons, contact details and payment method are chosen on the next step. The server recalculates the final price when you pay.</p>
          {unavailable.length > 0 && <div className="alert" role="alert">Remove unavailable items to continue.</div>}
          {user ? (
            canCheckout
              ? <Link className="sx-btn payment-submit" to="/checkout">Proceed to checkout</Link>
              : <button className="sx-btn payment-submit" disabled>Proceed to checkout</button>
          ) : (
            <div className="gate-mini">
              <p className="muted">Sign in to continue to checkout.</p>
              <button className="sx-btn google" onClick={signIn}><span className="g">G</span> Continue with Google</button>
            </div>
          )}
          <Link to="/shop" className="small back">Continue shopping</Link>
        </aside>
      </div>
    </section>
  );
}

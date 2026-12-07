import React, { useEffect, useState } from "react";
import { NavLink, Routes, Route, useLocation, useNavigate, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./useAuth";
import { CartProvider, useCart } from "./cart";
import { ToastProvider, useToast } from "./toast";
import { API_URL } from "./hooks";
import { HomeIcon, ChartIcon, MailIcon, ReceiptIcon, GemIcon, CartIcon, MenuIcon } from "./Icons";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import Shop from "./pages/Shop";
import Cart from "./pages/Cart";
import Contact from "./pages/Contact";
import Orders from "./pages/Orders";
import "./redesign.css";

const NAV = [
  { to: "/", label: "Home", icon: <HomeIcon />, end: true },
  { to: "/dashboard", label: "Live Rates", icon: <ChartIcon /> },
  { to: "/shop", label: "Gold and Silver", icon: <GemIcon /> },
  { to: "/cart", label: "Cart", icon: <CartIcon />, cart: true },
  { to: "/orders", label: "My Orders", icon: <ReceiptIcon /> },
  { to: "/contact", label: "Contact", icon: <MailIcon /> },
];

function Sidebar({ open, close }) {
  const { user, signIn, signOut } = useAuth();
  const { count } = useCart();
  return (
    <aside className={`sx-side ${open ? "open" : ""}`}>
      <div className="sx-brand">
        <span className="sx-logo">SAI</span>
        <span className="sx-brand-text">Jewellery Store</span>
      </div>
      <nav className="sx-nav" aria-label="Main">
        {NAV.map((n, i) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            onClick={close}
            className={({ isActive }) => `sx-link ${isActive ? "active" : ""}`}
            style={{ animationDelay: `${i * 70}ms` }}
          >
            {n.icon}
            <span>{n.label}</span>
            {n.cart && count > 0 && <em className="badge">{count}</em>}
          </NavLink>
        ))}
      </nav>
      <div className="sx-user">
        {user ? (
          <>
            <div className="sx-user-name" title={user.email}>{user.name}</div>
            <button className="sx-btn ghost" onClick={signOut}>Sign out</button>
          </>
        ) : (
          <button className="sx-btn" onClick={signIn}>Sign in with Google</button>
        )}
      </div>
    </aside>
  );
}

// Cashfree sends the customer back to /?payment_order_id=... after paying.
// The result is always confirmed with the server, never trusted from the URL.
function PaymentReturn() {
  const { session } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    const orderId = new URLSearchParams(loc.search).get("payment_order_id");
    if (!orderId || !session?.access_token) return;
    let active = true;
    fetch(`${API_URL}/api/payments/cashfree/status/${encodeURIComponent(orderId)}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok || !d.success) throw new Error(d.message || "Unable to verify payment.");
        if (!active) return;
        if (d.payment_status === "paid") {
          cart.clear();
          toast(`Payment received for order #${orderId}. Thank you for shopping with Sai Jewellery.`);
        } else {
          toast(`Payment status for order #${orderId}: ${d.payment_status}.`, "warn");
        }
        nav("/orders", { replace: true });
      })
      .catch((e) => active && toast(e.message, "bad"));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.search, session?.access_token]);

  return null;
}

function Layout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const { count } = useCart();
  return (
    <div className="sx-app">
      <PaymentReturn />
      <button className="sx-burger" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">
        <MenuIcon />
        {count > 0 && <em className="badge">{count}</em>}
      </button>
      <Sidebar open={open} close={() => setOpen(false)} />
      {open && <div className="sx-scrim" onClick={() => setOpen(false)} />}
      <main className="sx-main">
        <div className="sx-page" key={loc.pathname}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export default function Shell() {
  return (
    <AuthProvider>
      <ToastProvider>
        <CartProvider>
          <Layout />
        </CartProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

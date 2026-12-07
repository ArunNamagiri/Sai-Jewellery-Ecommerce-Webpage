import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../useAuth";
import { RingGraphic } from "../Icons";

const particles = Array.from({ length: 22 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  size: 3 + ((i * 7) % 6),
  delay: `${(i * 0.7) % 9}s`,
  dur: `${9 + ((i * 5) % 8)}s`,
}));

export default function Home() {
  const { user, signIn, ready } = useAuth();
  return (
    <section className="home">
      <div className="particles" aria-hidden="true">
        {particles.map((p, i) => (
          <span key={i} style={{ left: p.left, width: p.size, height: p.size, animationDelay: p.delay, animationDuration: p.dur }} />
        ))}
      </div>

      <div className="home-grid">
        <div className="home-copy">
          <p className="eyebrow rise" style={{ "--d": "0ms" }}>TIMELESS CRAFT. MODERN ELEGANCE.</p>
          <h1 className="rise" style={{ "--d": "120ms" }}>
            Jewellery that <em>tells your story.</em>
          </h1>
          <p className="lead rise" style={{ "--d": "240ms" }}>
            Gold, silver and bridal pieces made for your most meaningful moments. See today's rates,
            shop the collection, pay securely and track your orders in one place.
          </p>

          <div className="rise login-card" style={{ "--d": "360ms" }}>
            {user ? (
              <>
                <h3>Welcome back, {user.name.split(" ")[0]}</h3>
                <p>You are signed in. Pick up where you left off.</p>
                <div className="row">
                  <Link className="sx-btn" to="/shop">Shop gold and silver</Link>
                  <Link className="sx-btn ghost" to="/orders">My orders</Link>
                </div>
              </>
            ) : (
              <>
                <h3>Sign in to continue</h3>
                <p>Use your Google account to send enquiries and see your orders.</p>
                <button className="sx-btn google" onClick={signIn} disabled={!ready}>
                  <span className="g">G</span> Continue with Google
                </button>
                <Link className="skip" to="/shop">Browse the collection as a guest</Link>
              </>
            )}
          </div>
        </div>

        <div className="home-art rise" style={{ "--d": "200ms" }}>
          <div className="glow" />
          <RingGraphic />
        </div>
      </div>

      <div className="tiles">
        {[
          ["/dashboard", "Live Rates", "24K, 22K, 18K gold and 999 / 925 silver, refreshed every 10 minutes."],
          ["/shop", "Gold and Silver", "Browse pieces priced from today's live metal rate, with making charges shown clearly."],
          ["/contact", "Ask Us Anything", "Send a message. It reaches the store owner's admin panel directly."],
        ].map(([to, t, d], i) => (
          <Link key={to} to={to} className="tile rise" style={{ "--d": `${480 + i * 120}ms` }}>
            <h4>{t}</h4>
            <p>{d}</p>
            <span className="arrow">Open</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

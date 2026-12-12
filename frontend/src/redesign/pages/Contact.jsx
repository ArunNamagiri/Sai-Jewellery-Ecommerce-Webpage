import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../useAuth";
import { API_URL } from "../hooks";
import { CheckIcon } from "../Icons";

const TOPICS = [
  "I want a price for a custom design.",
  "Is this piece available in my size?",
  "I need help with my order.",
  "I am looking for bridal jewellery.",
];

export default function Contact() {
  const { user, session, signIn } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const [sent, setSent] = useState([]);

  useEffect(() => {
    if (user) {
      setName((n) => n || user.name);
      setPhone((p) => p || user.phone);
    }
  }, [user]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\+?[0-9][0-9\s-]{8,19}$/.test(phone.trim())) return setError("Please enter a valid mobile number.");
    if (name.trim().length < 2) return setError("Please enter your name.");
    if (message.trim().length < 2) return setError("Please type your message.");
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/api/enquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim(), message: message.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Unable to send your message.");
      setDone(data);
      setSent((s) => [{ text: message.trim(), at: new Date() }, ...s]);
      setMessage("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="contact">
      <header className="page-head rise" style={{ "--d": "0ms" }}>
        <div>
          <p className="eyebrow">CONTACT</p>
          <h2>Send us a message</h2>
          <p className="muted">Your message is saved in the store's admin panel under Enquiries, and the owner will call you back.</p>
        </div>
      </header>

      <div className="contact-grid">
        <div className="panel rise" style={{ "--d": "100ms" }}>
          {done ? (
            <div className="success">
              <div className="check"><CheckIcon /></div>
              <h3>Message received</h3>
              <p className="muted">We will contact you shortly on {phone}.</p>
              <div className="row center">
                {done.whatsapp_url && <a className="sx-btn" href={done.whatsapp_url} target="_blank" rel="noreferrer">Also message on WhatsApp</a>}
                <button className="sx-btn ghost" onClick={() => setDone(null)}>Send another</button>
              </div>
            </div>
          ) : !user ? (
            <div className="gate">
              <h3>Sign in to send a message</h3>
              <p className="muted">This keeps spam away and lets us link your message to your orders.</p>
              <button className="sx-btn google" onClick={signIn}><span className="g">G</span> Continue with Google</button>
            </div>
          ) : (
            <form onSubmit={submit} className="form">
              <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} autoComplete="name" /></label>
              <label>Mobile number<input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9+\s-]/g, ""))} inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" /></label>
              <div className="chips" aria-label="Quick topics">
                {TOPICS.map((t) => <button type="button" key={t} className="chip" onClick={() => setMessage(t)}>{t}</button>)}
              </div>
              <label>Message<textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} placeholder="Tell us what you are looking for" /></label>
              <div className="count">{message.length} / 2000</div>
              {error && <div className="alert" role="alert">{error}</div>}
              <button className="sx-btn" disabled={busy}>{busy ? "Sending..." : "Send message"}</button>
            </form>
          )}
        </div>

        <aside className="panel rise" style={{ "--d": "200ms" }}>
          <h4>Sent this visit</h4>
          {sent.length === 0 ? (
            <p className="muted">Messages you send will appear here.</p>
          ) : (
            <ul className="sent">
              {sent.map((m, i) => (
                <li key={i}><span>{m.at.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>{m.text}</li>
              ))}
            </ul>
          )}
          <p className="muted small">Want to check an order instead? <Link to="/orders">Go to Orders</Link>.</p>
        </aside>
      </div>
    </section>
  );
}

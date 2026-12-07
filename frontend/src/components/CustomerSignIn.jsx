import React, { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import "./CustomerSignIn.css";

export default function CustomerSignIn({ mode = "login" }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const isRegister = mode === "register";

  const continueWithGoogle = async () => {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/` },
      });
      if (error) throw error;
    } catch (error) {
      setMessage(error.message || "Unable to start Google sign-in.");
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-visual" aria-label="Sai Jewellery Store">
        <div className="auth-brand-mark">SAI</div>
        <p className="auth-kicker">TIMELESS CRAFT · MODERN ELEGANCE</p>
        <h1>Jewellery that tells your story.</h1>
        <p className="auth-visual-copy">Discover thoughtfully selected gold, silver and bridal pieces made for your most meaningful moments.</p>
        <div className="auth-visual-footer">SAI JEWELLERY STORE <span>✦</span> FINE GOLD & BRIDAL JEWELLERY</div>
      </section>
      <section className="auth-panel">
        <Link to="/" className="auth-back">← Back to store</Link>
        <div className="auth-card">
          <span className="auth-eyebrow">WELCOME TO SAI</span>
          <h2>{isRegister ? "Create your account" : "Welcome back"}</h2>
          <p className="auth-description">{isRegister ? "Create an account to save your favourites and manage your orders." : "Sign in to access your cart, enquiries and order history."}</p>
          <button className="google-signin-button" type="button" onClick={continueWithGoogle} disabled={busy}>
            <span className="google-g">G</span>{busy ? "Connecting to Google…" : "Continue with Google"}
          </button>
          {message && <p className="auth-error" role="alert">{message}</p>}
          <p className="auth-terms">By continuing, you agree to our store terms and privacy policy.</p>
          <div className="auth-switch">{isRegister ? "Already have an account?" : "New to Sai Jewellery?"} <Link to={isRegister ? "/signin" : "/register"}>{isRegister ? "Sign in" : "Create account"}</Link></div>
        </div>
        <p className="auth-help">Need assistance? Contact Sai Jewellery Store.</p>
      </section>
    </main>
  );
}

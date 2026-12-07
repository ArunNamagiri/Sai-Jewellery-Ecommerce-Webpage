import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let on = true;
    supabase.auth.getSession().then(({ data }) => {
      if (on) {
        setSession(data.session || null);
        setReady(true);
      }
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_e, s) => setSession(s || null));
    return () => {
      on = false;
      subscription.unsubscribe();
    };
  }, []);

  const meta = session?.user?.user_metadata || {};
  const user = session?.user
    ? {
        id: session.user.id,
        email: session.user.email || "",
        name: meta.full_name || meta.name || session.user.email || "Customer",
        phone: meta.phone || "",
        avatar: meta.avatar_url || "",
      }
    : null;

  const signIn = () =>
    supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
  const signOut = () => supabase.auth.signOut();

  return (
    <AuthContext.Provider value={{ session, user, ready, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

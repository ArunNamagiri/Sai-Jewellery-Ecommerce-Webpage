import React, { useEffect, useState } from "react";

const COUNTRIES = [
  { code: "+91", label: "India +91", len: 10, ph: "98765 43210" },
  { code: "+1", label: "USA / Canada +1", len: 10, ph: "2025550123" },
  { code: "+44", label: "UK +44", len: 10, ph: "7400123456" },
  { code: "+971", label: "UAE +971", len: 9, ph: "501234567" },
  { code: "+65", label: "Singapore +65", len: 8, ph: "81234567" },
  { code: "+61", label: "Australia +61", len: 9, ph: "412345678" },
];

const BY_LENGTH = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length);

function split(value) {
  const v = String(value || "").replace(/[\s-]/g, "");
  if (v.startsWith("+")) {
    const c = BY_LENGTH.find((x) => v.startsWith(x.code));
    if (c) return { code: c.code, national: v.slice(c.code.length).replace(/\D/g, "") };
  }
  let d = v.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  return { code: "+91", national: d.replace(/^0+/, "") };
}

// Keeps the parent's value as one string like "+919876543210",
// so existing validation and the API do not change.
export default function PhoneField({ value, onChange }) {
  const [state, setState] = useState(() => split(value));
  const country = COUNTRIES.find((c) => c.code === state.code) || COUNTRIES[0];

  useEffect(() => {
    const incoming = split(value);
    setState((s) => {
      if (!value && !s.national) return s;
      return `${s.code}${s.national}` === `${incoming.code}${incoming.national}` ? s : incoming;
    });
  }, [value]);

  const update = (code, raw) => {
    const len = COUNTRIES.find((c) => c.code === code).len;
    const national = raw.replace(/\D/g, "").slice(0, len);
    setState({ code, national });
    onChange(national ? `${code}${national}` : "");
  };

  return (
    <div style={{ display: "flex", gap: 8 }}>
      <select
        value={state.code}
        onChange={(e) => update(e.target.value, state.national)}
        aria-label="Country code"
        style={{ flex: "0 0 auto", width: "auto" }}
      >
        {COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>{c.label}</option>
        ))}
      </select>
      <input
        value={state.national}
        onChange={(e) => update(state.code, e.target.value)}
        inputMode="numeric"
        autoComplete="tel-national"
        maxLength={country.len}
        placeholder={country.ph}
        style={{ flex: 1, minWidth: 0 }}
      />
    </div>
  );
}
import React from "react";

const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

export const HomeIcon = () => (
  <svg {...base}><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>
);
export const ChartIcon = () => (
  <svg {...base}><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-8" /><path d="M22 20H2" /></svg>
);
export const MailIcon = () => (
  <svg {...base}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>
);
export const BagIcon = () => (
  <svg {...base}><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 016 0v2" /></svg>
);
export const MenuIcon = () => (
  <svg {...base}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
);
export const CheckIcon = () => (
  <svg width="44" height="44" viewBox="0 0 52 52" aria-hidden="true">
    <circle className="chk-ring" cx="26" cy="26" r="23" fill="none" stroke="currentColor" strokeWidth="3" />
    <path className="chk-tick" d="M15 27l8 8 15-17" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// Animated ring + gem hero graphic.
export const RingGraphic = () => (
  <svg className="ring-art" viewBox="0 0 300 300" role="img" aria-label="Gold ring with a gemstone">
    <defs>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f6e3a1" />
        <stop offset="0.5" stopColor="#c9a24d" />
        <stop offset="1" stopColor="#8a6a25" />
      </linearGradient>
      <linearGradient id="gem" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.5" stopColor="#d8b4ff" />
        <stop offset="1" stopColor="#7a3fd1" />
      </linearGradient>
    </defs>
    <circle className="ring-orbit" cx="150" cy="170" r="108" fill="none" stroke="rgba(201,162,77,.25)" strokeDasharray="3 9" />
    <ellipse cx="150" cy="180" rx="86" ry="86" fill="none" stroke="url(#gold)" strokeWidth="18" />
    <ellipse cx="150" cy="180" rx="86" ry="86" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="3" strokeDasharray="40 300" className="ring-shine" />
    <g className="gem">
      <polygon points="150,48 182,72 170,108 130,108 118,72" fill="url(#gem)" stroke="#f6e3a1" strokeWidth="2" />
      <polyline points="118,72 150,84 182,72" fill="none" stroke="rgba(255,255,255,.7)" strokeWidth="1.5" />
      <polyline points="150,84 130,108 170,108 150,84" fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="1.5" />
    </g>
    <g className="spark s1"><path d="M60 70l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#f6e3a1" /></g>
    <g className="spark s2"><path d="M242 110l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#f6e3a1" /></g>
    <g className="spark s3"><path d="M228 40l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff" /></g>
  </svg>
);

export const GemIcon = () => (
  <svg {...base}><path d="M12 3l8 6-8 12L4 9l8-6z" /><path d="M4 9h16M12 3l-3 6 3 12 3-12-3-6z" /></svg>
);
export const CartIcon = () => (
  <svg {...base}><path d="M3 4h2l2.4 11h10.2L20 7H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></svg>
);
export const ReceiptIcon = () => (
  <svg {...base}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" /><path d="M9 8h6M9 12h6" /></svg>
);
export const PlaceholderArt = ({ metal }) => (
  <svg viewBox="0 0 120 120" className="ph-art" fill="none" aria-hidden="true">
    <circle cx="60" cy="68" r="26" stroke={metal === "silver" ? "#78716A" : "#B89558"} strokeWidth="3.5" />
    <polygon points="60,20 73,33 60,44 47,33" fill="#FAF8F5" stroke={metal === "silver" ? "#78716A" : "#B89558"} strokeWidth="1.8" />
  </svg>
);

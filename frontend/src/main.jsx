import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";

import App from "./App";
import AdminApp from "./admin/AdminApp";
import CustomerSignIn from "./components/CustomerSignIn";
import Shell from "./redesign/Shell";

import "./index.css";
import "./responsive.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/admin/*" element={<AdminApp />} />
        <Route path="/signin" element={<CustomerSignIn />} />
        <Route path="/register" element={<CustomerSignIn mode="register" />} />
        {/* previous storefront kept available while you migrate */}
        <Route path="/classic/*" element={<App />} />
        {/* new sidebar site: / /dashboard /contact /orders */}
        <Route path="/*" element={<Shell />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);

import React, { useEffect, useState } from "react";

const CATEGORIES = [
  "Necklaces",
  "Earrings",
  "Bangles",
  "Rings",
  "Bridal Jewellery",
  "Bracelets",
  "Silver Jewellery",
  "Pendants",
  "Chains",
];

const EMPTY_FORM = {
  id: null,
  name: "",
  category: "Rings",
  metal_type: "gold",
  purity: "22K",
  weight_grams: "",
  making_charges: "",
  making_charge_mode: "per_gram",
  making_charge_per_gram: "500",
  uses_default_making_charge: "true",
  stone_price: "",
  in_stock: "1",
  stock_quantity: "1",
  sku: "",
  craftsmanship_type: "machine_made",
  availability_type: "ready_stock",
  is_sample: "false",
  description: "",
};

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  borderRadius: "6px",
  border: "1px solid #dcd6cd",
  fontSize: "0.9rem",
};

const labelStyle = {
  display: "block",
  fontSize: "0.68rem",
  fontWeight: 700,
  letterSpacing: "0.5px",
  color: "#555",
  marginBottom: "5px",
};

export default function AdminDashboard({ apiUrl, token, username, onLogout }) {
  const [tab, setTab] = useState("products"); // "products" | "enquiries" | "silver"

  const authHeaders = { Authorization: `Bearer ${token}` };

  return (
    <div>
      <header
        style={{
          background: "#4b1020",
          color: "#fff",
          padding: "18px 32px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontFamily: "serif", fontWeight: "normal" }}>
            Owner Dashboard
          </h2>
          <span style={{ fontSize: "0.7rem", color: "#b08d57" }}>
            Signed in as {username}
          </span>
        </div>

        <nav style={{ display: "flex", gap: "20px", alignItems: "center" }}>
          <span
            onClick={() => setTab("products")}
            style={{
              cursor: "pointer",
              color: tab === "products" ? "#b08d57" : "#fff",
            }}
          >
            Products
          </span>
          <span
            onClick={() => setTab("enquiries")}
            style={{
              cursor: "pointer",
              color: tab === "enquiries" ? "#b08d57" : "#fff",
            }}
          >
            Enquiries
          </span>
          <span
            onClick={() => setTab("orders")}
            style={{
              cursor: "pointer",
              color: tab === "orders" ? "#b08d57" : "#fff",
            }}
          >
            Orders
          </span>
          <span
            onClick={() => setTab("making")}
            style={{
              cursor: "pointer",
              color: tab === "making" ? "#b08d57" : "#fff",
            }}
          >
            Making Charge
          </span>
          <span
            onClick={() => setTab("coupons")}
            style={{
              cursor: "pointer",
              color: tab === "coupons" ? "#b08d57" : "#fff",
            }}
          >
            Coupons
          </span>
          <span
            onClick={() => setTab("silver")}
            style={{
              cursor: "pointer",
              color: tab === "silver" ? "#b08d57" : "#fff",
            }}
          >
            Silver Rate
          </span>
          <span
            onClick={() => setTab("account")}
            style={{
              cursor: "pointer",
              color: tab === "account" ? "#b08d57" : "#fff",
            }}
          >
            Account & Security
          </span>
          <a href="/" style={{ color: "#fff", fontSize: "0.85rem" }}>
            View Store
          </a>
          <span
            onClick={onLogout}
            style={{ cursor: "pointer", color: "#aaa", fontSize: "0.85rem" }}
          >
            Logout
          </span>
        </nav>
      </header>

      <main
        style={{ maxWidth: "1100px", margin: "35px auto", padding: "0 24px" }}
      >
        {tab === "products" ? (
          <ProductsTab apiUrl={apiUrl} authHeaders={authHeaders} />
        ) : tab === "enquiries" ? (
          <EnquiriesTab apiUrl={apiUrl} authHeaders={authHeaders} />
        ) : tab === "orders" ? (
          <OrdersTab apiUrl={apiUrl} authHeaders={authHeaders} />
        ) : tab === "making" ? (
          <MakingChargeTab apiUrl={apiUrl} authHeaders={authHeaders} />
        ) : tab === "coupons" ? (
          <CouponsTab apiUrl={apiUrl} authHeaders={authHeaders} />
        ) : tab === "silver" ? (
          <SilverRateTab apiUrl={apiUrl} authHeaders={authHeaders} />
        ) : (
          <AccountSecurityTab
            apiUrl={apiUrl}
            authHeaders={authHeaders}
            onLogout={onLogout}
          />
        )}
      </main>
    </div>
  );
}

// ============================================================
// PRODUCTS TAB
// ============================================================

function ProductsTab({ apiUrl, authHeaders }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [files, setFiles] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [defaultMakingCharge, setDefaultMakingCharge] = useState(500);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiUrl}/api/admin/products`, {
        headers: authHeaders,
      });
      const data = await res.json();
      if (data.success) setProducts(data.products);
    } catch (err) {
      console.error("Failed to load products", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
    fetch(`${apiUrl}/api/admin/making-charge`, { headers: authHeaders })
      .then((response) => response.json())
      .then((data) => {
        if (data.success)
          setDefaultMakingCharge(Number(data.default_making_charge_per_gram));
      })
      .catch((error) =>
        console.error("Unable to load default making charge", error),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAddForm = () => {
    setForm({
      ...EMPTY_FORM,
      making_charge_per_gram: String(defaultMakingCharge),
    });
    setExistingImages([]);
    setFiles([]);
    setError("");
    setShowForm(true);
  };

  const openEditForm = (product) => {
    setForm({
      id: product.id,
      name: product.name || "",
      category: product.category || "Rings",
      metal_type: product.metal_type || "gold",
      purity: product.purity || "",
      weight_grams: product.weight_grams ?? "",
      making_charges: product.making_charges ?? "",
      making_charge_mode: product.making_charge_mode || "fixed",
      making_charge_per_gram: product.making_charge_per_gram ?? "500",
      uses_default_making_charge: String(
        product.uses_default_making_charge ?? false,
      ),
      stone_price: product.stone_price ?? "",
      in_stock: String(product.in_stock ?? 1),
      stock_quantity: String(
        product.stock_quantity ?? (product.in_stock ? 1 : 0),
      ),
      sku: product.sku || "",
      craftsmanship_type: product.craftsmanship_type || "machine_made",
      availability_type: product.availability_type || "ready_stock",
      is_sample: String(product.is_sample ?? false),
      description: product.description || "",
    });
    setExistingImages(product.images || []);
    setFiles([]);
    setError("");
    setShowForm(true);
  };

  const handleDeleteProduct = async (id) => {
    if (!window.confirm("Delete this product permanently?")) return;
    try {
      const res = await fetch(`${apiUrl}/api/admin/products/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      loadProducts();
    } catch (err) {
      alert(err.message || "Failed to delete product");
    }
  };

  const handleDeleteImage = async (productId, imageId) => {
    try {
      const res = await fetch(
        `${apiUrl}/api/admin/products/${productId}/images/${imageId}`,
        {
          method: "DELETE",
          headers: authHeaders,
        },
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setExistingImages((prev) => prev.filter((img) => img.id !== imageId));
    } catch (err) {
      alert(err.message || "Failed to delete image");
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      const body = new FormData();
      body.append("name", form.name);
      body.append("category", form.category);
      body.append("metal_type", form.metal_type);
      body.append("purity", form.purity);
      body.append("weight_grams", form.weight_grams || 0);
      body.append("making_charges", form.making_charges || 0);
      body.append("making_charge_mode", form.making_charge_mode);
      body.append("making_charge_per_gram", form.making_charge_per_gram || 500);
      body.append(
        "uses_default_making_charge",
        form.uses_default_making_charge,
      );
      body.append("stone_price", form.stone_price || 0);
      body.append("stock_quantity", form.stock_quantity || 0);
      body.append("in_stock", Number(form.stock_quantity || 0) > 0 ? 1 : 0);
      body.append("sku", form.sku);
      body.append("craftsmanship_type", form.craftsmanship_type);
      body.append("availability_type", form.availability_type);
      body.append("is_sample", form.is_sample);
      body.append("description", form.description);

      for (const file of files) {
        body.append("images", file);
      }

      const isEdit = Boolean(form.id);
      const url = isEdit
        ? `${apiUrl}/api/admin/products/${form.id}`
        : `${apiUrl}/api/admin/products`;

      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: authHeaders, // no Content-Type: browser sets multipart boundary
        body,
      });

      const data = await res.json();
      if (!data.success) {
        const details = Array.isArray(data.errors)
          ? `: ${data.errors.join(" ")}`
          : "";
        throw new Error((data.message || "Save failed") + details);
      }

      setShowForm(false);
      loadProducts();
    } catch (err) {
      setError(err.message || "Failed to save product");
    } finally {
      setSaving(false);
    }
  };

  const handleBulkImport = async () => {
    if (!importFile) return;
    setImporting(true);
    setImportMessage("");
    try {
      const body = new FormData();
      body.append("file", importFile);
      const response = await fetch(`${apiUrl}/api/admin/products/import`, {
        method: "POST",
        headers: authHeaders,
        body,
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Import failed");
      setImportMessage(data.message);
      setImportFile(null);
      await loadProducts();
    } catch (err) {
      setImportMessage(err.message || "Import failed");
    } finally {
      setImporting(false);
    }
  };

  const purityOptions =
    form.metal_type === "silver" ? ["999", "925"] : ["24K", "22K", "18K"];

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "22px",
        }}
      >
        <h3
          style={{
            margin: 0,
            fontFamily: "serif",
            fontWeight: "normal",
            fontSize: "1.4rem",
          }}
        >
          Products ({products.length})
        </h3>
        <button onClick={openAddForm} style={primaryButtonStyle}>
          + Add Product
        </button>
      </div>

      <section
        style={{
          background: "#fff",
          border: "1px solid #e2dacd",
          borderRadius: "10px",
          padding: "18px",
          marginBottom: "22px",
        }}
      >
        <strong>Bulk catalogue import</strong>
        <p style={{ color: "#666", fontSize: "0.85rem", margin: "6px 0 12px" }}>
          Import up to 250 products per CSV file. Excel workbooks should be
          saved as CSV UTF-8 first.
        </p>
        <div
          style={{
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => setImportFile(e.target.files?.[0] || null)}
          />
          <button
            type="button"
            disabled={!importFile || importing}
            onClick={handleBulkImport}
            style={secondaryButtonStyle}
          >
            {importing ? "Importing..." : "Import CSV"}
          </button>
          <a
            href="/catalogue-import-template.csv"
            download
            style={{ color: "#7b1e32" }}
          >
            Download CSV template
          </a>
        </div>
        {importMessage && (
          <p
            role="status"
            style={{
              marginBottom: 0,
              color: importMessage.includes("successfully")
                ? "#176b2c"
                : "#b42318",
            }}
          >
            {importMessage}
          </p>
        )}
      </section>

      {showForm && (
        <form
          onSubmit={handleSave}
          style={{
            background: "#fff",
            border: "1px solid #e2dacd",
            borderRadius: "10px",
            padding: "24px",
            marginBottom: "28px",
          }}
        >
          <h4 style={{ marginTop: 0 }}>
            {form.id ? "Edit Product" : "New Product"}
          </h4>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "16px",
              marginBottom: "16px",
            }}
          >
            <div>
              <label style={labelStyle}>NAME</label>
              <input
                style={inputStyle}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>CATEGORY</label>
              <select
                style={inputStyle}
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>METAL</label>
              <select
                style={inputStyle}
                value={form.metal_type}
                onChange={(e) => {
                  const metal = e.target.value;
                  setForm({
                    ...form,
                    metal_type: metal,
                    purity: metal === "silver" ? "999" : "22K",
                  });
                }}
              >
                <option value="gold">Gold</option>
                <option value="silver">Silver</option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>PURITY</label>
              <select
                style={inputStyle}
                value={form.purity}
                onChange={(e) => setForm({ ...form, purity: e.target.value })}
              >
                {purityOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>WEIGHT (grams)</label>
              <input
                type="number"
                step="0.001"
                style={inputStyle}
                value={form.weight_grams}
                onChange={(e) =>
                  setForm({ ...form, weight_grams: e.target.value })
                }
              />
            </div>

            <div>
              <label style={labelStyle}>MAKING CHARGE TYPE</label>
              <select
                style={inputStyle}
                value={form.making_charge_mode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    making_charge_mode: e.target.value,
                    uses_default_making_charge:
                      e.target.value === "fixed" ? "false" : "true",
                  })
                }
              >
                <option value="per_gram">Per gram</option>
                <option value="fixed">Fixed amount (legacy)</option>
              </select>
            </div>

            {form.making_charge_mode === "per_gram" ? (
              <>
                <div>
                  <label style={labelStyle}>RATE SOURCE</label>
                  <select
                    style={inputStyle}
                    value={form.uses_default_making_charge}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        uses_default_making_charge: e.target.value,
                      })
                    }
                  >
                    <option value="true">Use store default</option>
                    <option value="false">Custom product rate</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>MAKING CHARGE (₹ / gram)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    style={inputStyle}
                    value={form.making_charge_per_gram}
                    disabled={form.uses_default_making_charge === "true"}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        making_charge_per_gram: e.target.value,
                      })
                    }
                  />
                </div>
              </>
            ) : (
              <div>
                <label style={labelStyle}>FIXED MAKING CHARGE (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  style={inputStyle}
                  value={form.making_charges}
                  onChange={(e) =>
                    setForm({ ...form, making_charges: e.target.value })
                  }
                />
              </div>
            )}

            <div>
              <label style={labelStyle}>SKU (optional)</label>
              <input
                style={inputStyle}
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle}>CRAFTSMANSHIP</label>
              <select
                style={inputStyle}
                value={form.craftsmanship_type}
                onChange={(e) =>
                  setForm({ ...form, craftsmanship_type: e.target.value })
                }
              >
                <option value="handmade">Handmade</option>
                <option value="machine_made">Machine-made</option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>AVAILABILITY</label>
              <select
                style={inputStyle}
                value={form.availability_type}
                onChange={(e) =>
                  setForm({ ...form, availability_type: e.target.value })
                }
              >
                <option value="ready_stock">Ready stock</option>
                <option value="custom_order">
                  Custom-designed / made to order
                </option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>STOCK QUANTITY</label>
              <input
                type="number"
                min="0"
                step="1"
                style={inputStyle}
                value={form.stock_quantity}
                onChange={(e) =>
                  setForm({ ...form, stock_quantity: e.target.value })
                }
              />
            </div>

            <div>
              <label style={labelStyle}>CATALOGUE SAMPLE?</label>
              <select
                style={inputStyle}
                value={form.is_sample}
                onChange={(e) =>
                  setForm({ ...form, is_sample: e.target.value })
                }
              >
                <option value="false">No — actual product</option>
                <option value="true">Yes — sample / reference only</option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>STONE PRICE (₹)</label>
              <input
                type="number"
                step="0.01"
                style={inputStyle}
                value={form.stone_price}
                onChange={(e) =>
                  setForm({ ...form, stone_price: e.target.value })
                }
              />
            </div>

            <div>
              <label style={labelStyle}>IN STOCK (qty)</label>
              <input
                type="number"
                style={inputStyle}
                value={form.in_stock}
                onChange={(e) => setForm({ ...form, in_stock: e.target.value })}
              />
            </div>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <label style={labelStyle}>DESCRIPTION</label>
            <textarea
              rows="3"
              style={inputStyle}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
          </div>

          {existingImages.length > 0 && (
            <div style={{ marginBottom: "16px" }}>
              <label style={labelStyle}>EXISTING PHOTOS</label>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                {existingImages.map((img) => (
                  <div key={img.id} style={{ position: "relative" }}>
                    <img
                      src={img.image_url}
                      alt=""
                      style={{
                        width: "70px",
                        height: "70px",
                        objectFit: "cover",
                        borderRadius: "6px",
                        border: "1px solid #e2dacd",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteImage(form.id, img.id)}
                      title="Remove photo"
                      style={{
                        position: "absolute",
                        top: "-6px",
                        right: "-6px",
                        background: "#c53030",
                        color: "#fff",
                        border: "none",
                        borderRadius: "50%",
                        width: "20px",
                        height: "20px",
                        cursor: "pointer",
                        fontSize: "0.7rem",
                        lineHeight: "20px",
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginBottom: "16px" }}>
            <label style={labelStyle}>
              {existingImages.length > 0 ? "ADD MORE PHOTOS" : "PHOTOS"} (up to
              8)
            </label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files))}
            />
            {files.length > 0 && (
              <p style={{ fontSize: "0.8rem", color: "#666" }}>
                {files.length} file(s) selected
              </p>
            )}
          </div>

          {error && (
            <div style={{ color: "#c53030", marginBottom: "14px" }}>
              {error}
            </div>
          )}

          <div style={{ display: "flex", gap: "12px" }}>
            <button type="submit" disabled={saving} style={primaryButtonStyle}>
              {saving
                ? "Saving..."
                : form.id
                  ? "Save Changes"
                  : "Create Product"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              style={secondaryButtonStyle}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p>Loading products...</p>
      ) : products.length === 0 ? (
        <p style={{ color: "#666" }}>
          No products yet. Click "+ Add Product" to create one.
        </p>
      ) : (
        <div style={{ display: "grid", gap: "12px" }}>
          {products.map((p) => (
            <div
              key={p.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                background: "#fff",
                border: "1px solid #e2dacd",
                borderRadius: "8px",
                padding: "14px 18px",
              }}
            >
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "6px",
                  overflow: "hidden",
                  background: "#f0eae1",
                  flexShrink: 0,
                }}
              >
                {p.images?.[0]?.image_url && (
                  <img
                    src={p.images[0].image_url}
                    alt=""
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                    }}
                  />
                )}
              </div>

              <div style={{ flex: 1 }}>
                <strong>{p.name}</strong>{" "}
                <span style={{ fontSize: "0.75rem", color: "#888" }}>
                  {p.metal_type === "silver" ? "Silver" : "Gold"} • {p.purity} •{" "}
                  {p.category}
                </span>
                <div style={{ fontSize: "0.75rem", color: "#888" }}>
                  {p.weight_grams}g • Qty:{" "}
                  {p.stock_quantity ?? (p.in_stock ? 1 : 0)} •
                  {p.craftsmanship_type === "handmade"
                    ? " Handmade"
                    : " Machine-made"}{" "}
                  •
                  {p.availability_type === "custom_order"
                    ? " Custom order"
                    : " Ready stock"}
                  {p.is_sample ? " • SAMPLE" : ""} • {p.images?.length || 0}{" "}
                  photo(s)
                </div>
              </div>

              <button
                onClick={() => openEditForm(p)}
                style={secondaryButtonStyle}
              >
                Edit
              </button>
              <button
                onClick={() => handleDeleteProduct(p.id)}
                style={dangerButtonStyle}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// CUSTOMER ORDERS TAB
// ============================================================

function OrdersTab({ apiUrl, authHeaders }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOrders = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${apiUrl}/api/admin/orders`, {
        headers: authHeaders,
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to load orders");
      setOrders(data.orders || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateStatus = async (id, status) => {
    try {
      const response = await fetch(`${apiUrl}/api/admin/orders/${id}/status`, {
        method: "PATCH",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to update order");
      await loadOrders();
    } catch (err) {
      setError(err.message);
    }
  };

  const updatePaymentStatus = async (id, payment_status) => {
    try {
      const response = await fetch(
        `${apiUrl}/api/admin/orders/${id}/payment-status`,
        {
          method: "PATCH",
          headers: { ...authHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({ payment_status }),
        },
      );
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to update payment status");
      await loadOrders();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section>
      <h3 style={{ fontFamily: "serif", fontWeight: "normal" }}>
        Customer Orders
      </h3>
      {error && (
        <p role="alert" style={{ color: "#b42318" }}>
          {error}
        </p>
      )}
      {loading ? (
        <p>Loading orders...</p>
      ) : orders.length === 0 ? (
        <p>No customer orders yet.</p>
      ) : (
        <div style={{ display: "grid", gap: "14px" }}>
          {orders.map((order) => (
            <article
              key={order.id}
              style={{
                background: "#fff",
                border: "1px solid #e2dacd",
                borderRadius: "10px",
                padding: "18px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "12px",
                  flexWrap: "wrap",
                }}
              >
                <strong>
                  Order #{order.id} — ₹
                  {Number(order.total_amount).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                  })}
                </strong>
                <div style={{ display: "grid", gap: "7px", minWidth: "190px" }}>
                  <label style={{ ...labelStyle, marginBottom: 0 }}>
                    Order / delivery status
                  </label>
                  <select
                    aria-label={`Order ${order.id} delivery status`}
                    value={order.status}
                    onChange={(event) =>
                      updateStatus(order.id, event.target.value)
                    }
                    style={inputStyle}
                  >
                    {[
                      { value: "requested", label: "Placed / Requested" },
                      { value: "confirmed", label: "Confirmed" },
                      { value: "processing", label: "Processing" },
                      { value: "shipped", label: "Shipped" },
                      { value: "delivered", label: "Delivered" },
                      { value: "cancelled", label: "Cancelled" },
                    ].map((status) => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                  <label style={{ ...labelStyle, marginBottom: 0 }}>
                    Payment status
                  </label>
                  <select
                    aria-label={`Order ${order.id} payment status`}
                    value={order.payment_status || "unpaid"}
                    onChange={(event) =>
                      updatePaymentStatus(order.id, event.target.value)
                    }
                    style={inputStyle}
                  >
                    {["unpaid", "pending", "paid", "failed", "refunded"].map(
                      (status) => (
                        <option key={status} value={status}>
                          {status.charAt(0).toUpperCase() + status.slice(1)}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              </div>
              <p style={{ color: "#666", fontSize: "0.85rem" }}>
                {order.customer_name} · {order.customer_phone} ·{" "}
                {order.customer_email || "No email"}
              </p>
              <ul style={{ paddingLeft: "20px", color: "#555" }}>
                {(order.items || []).map((item, index) => (
                  <li key={`${order.id}-${index}`}>
                    {item.name} × {item.quantity} — ₹
                    {Number(item.line_total).toLocaleString("en-IN")}
                  </li>
                ))}
              </ul>
              {Number(order.discount_amount || 0) > 0 && (
                <p style={{ color: "#16803c", fontSize: "0.82rem" }}>
                  Coupon {order.coupon_code}: −₹
                  {Number(order.discount_amount).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                  })}
                </p>
              )}
              <small style={{ color: "#888" }}>
                Payment: {order.payment_status} · Order placed:{" "}
                {new Date(order.created_at).toLocaleString("en-IN")}
              </small>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

// ============================================================
// GLOBAL MAKING CHARGE SETTINGS
// ============================================================

function MakingChargeTab({ apiUrl, authHeaders }) {
  const [rate, setRate] = useState("500");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch(`${apiUrl}/api/admin/making-charge`, { headers: authHeaders })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success)
          throw new Error(data.message || "Unable to load setting");
        setRate(String(data.default_making_charge_per_gram));
      })
      .catch((error) => setMessage(error.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveRate = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`${apiUrl}/api/admin/making-charge`, {
        method: "PUT",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ default_making_charge_per_gram: Number(rate) }),
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to save setting");
      setMessage(
        `Default rate saved. ${data.updated_following_products} products using the default were updated.`,
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  const applyToAll = async () => {
    const confirmed = window.confirm(
      "This will replace every product's current making-charge mode and rate with the store default. Individual custom rates and legacy fixed charges will be overwritten. Continue?",
    );
    if (!confirmed) return;

    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(
        `${apiUrl}/api/admin/making-charge/apply-all`,
        {
          method: "PUT",
          headers: { ...authHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({ confirm: true }),
        },
      );
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to apply rate");
      setMessage(
        `₹${data.applied_rate}/g applied to ${data.updated_products} products.`,
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      style={{
        maxWidth: "720px",
        background: "#fff",
        border: "1px solid #e2dacd",
        borderRadius: "10px",
        padding: "26px",
      }}
    >
      <h3 style={{ marginTop: 0, fontFamily: "serif", fontWeight: "normal" }}>
        Default Making Charge
      </h3>
      <p style={{ color: "#666", lineHeight: 1.6 }}>
        This rate applies to gold and silver products marked “Use store
        default”. Product-specific custom rates remain unchanged when you save
        the default.
      </p>
      <form onSubmit={saveRate}>
        <label style={labelStyle}>DEFAULT MAKING CHARGE (₹ / GRAM)</label>
        <input
          type="number"
          min="0"
          step="0.01"
          required
          style={inputStyle}
          value={rate}
          onChange={(event) => setRate(event.target.value)}
          disabled={loading || saving}
        />
        <div
          style={{
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            marginTop: "16px",
          }}
        >
          <button
            type="submit"
            disabled={loading || saving}
            style={primaryButtonStyle}
          >
            {saving ? "Saving..." : "Save default rate"}
          </button>
          <button
            type="button"
            disabled={loading || saving}
            onClick={applyToAll}
            style={dangerButtonStyle}
          >
            Apply to all products
          </button>
        </div>
      </form>
      {message && (
        <p
          role="status"
          style={{
            marginBottom: 0,
            marginTop: "16px",
            color: message.toLowerCase().includes("unable")
              ? "#b42318"
              : "#176b2c",
          }}
        >
          {message}
        </p>
      )}
      <p
        style={{
          color: "#888",
          fontSize: "0.8rem",
          marginBottom: 0,
          marginTop: "18px",
        }}
      >
        “Apply to all products” is a separate destructive action and requires
        confirmation.
      </p>
    </section>
  );
}

// ============================================================
// CUSTOMER ENQUIRIES TAB
// ============================================================

function EnquiriesTab({ apiUrl, authHeaders }) {
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadEnquiries = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${apiUrl}/api/admin/enquiries`, {
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(data.message || "Failed to load enquiries");
      setEnquiries(data.enquiries || []);
    } catch (err) {
      setError(err.message || "Failed to load enquiries");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEnquiries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateStatus = async (id, status) => {
    try {
      const res = await fetch(`${apiUrl}/api/admin/enquiries/${id}`, {
        method: "PATCH",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(data.message || "Failed to update enquiry");
      setEnquiries((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, ...data.enquiry } : item,
        ),
      );
    } catch (err) {
      alert(err.message || "Failed to update enquiry");
    }
  };

  const deleteEnquiry = async (id) => {
    if (!window.confirm("Delete this enquiry permanently?")) return;
    try {
      const res = await fetch(`${apiUrl}/api/admin/enquiries/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(data.message || "Failed to delete enquiry");
      setEnquiries((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      alert(err.message || "Failed to delete enquiry");
    }
  };

  const whatsappUrl = (phone, name, message) => {
    const raw = String(phone || "")
      .replace(/\D/g, "")
      .replace(/^0+/, "");
    const digits = raw.length === 10 ? `91${raw}` : raw;
    const text = `Hello ${name || ""},\n\nThank you for contacting Sai Jewellery.\n\nYour enquiry:\n${message || ""}\n\nWe will assist you shortly.`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  };

  const statusLabel = (status) => {
    if (status === "follow-up") return "FOLLOW-UP";
    return String(status || "NEW").toUpperCase();
  };

  if (loading) return <p>Loading enquiries...</p>;
  if (error) return <p style={{ color: "#c53030" }}>{error}</p>;

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "22px",
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontFamily: "serif",
              fontWeight: "normal",
              fontSize: "1.4rem",
            }}
          >
            Customer Enquiries ({enquiries.length})
          </h3>
          <p style={{ margin: "5px 0 0", color: "#777", fontSize: "0.8rem" }}>
            Contact form submissions are saved here until you complete them.
          </p>
        </div>
        <button onClick={loadEnquiries} style={secondaryButtonStyle}>
          Refresh
        </button>
      </div>

      {enquiries.length === 0 ? (
        <div
          style={{
            background: "#fff",
            border: "1px solid #e2dacd",
            borderRadius: "10px",
            padding: "28px",
            color: "#777",
          }}
        >
          No customer enquiries yet.
        </div>
      ) : (
        <div style={{ display: "grid", gap: "14px" }}>
          {enquiries.map((item) => (
            <div
              key={item.id}
              style={{
                background: "#fff",
                border: "1px solid #e2dacd",
                borderRadius: "10px",
                padding: "18px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "12px",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <strong style={{ fontSize: "1rem" }}>
                    {item.customer_name}
                  </strong>
                  <div style={{ marginTop: "5px", fontSize: "0.85rem" }}>
                    📱 {item.phone}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: "0.7rem",
                    fontWeight: 700,
                    letterSpacing: "0.5px",
                    padding: "5px 9px",
                    borderRadius: "20px",
                    background: item.status === "new" ? "#fff3cd" : "#f0eadf",
                    color: "#6b5200",
                  }}
                >
                  {statusLabel(item.status)}
                </span>
              </div>

              <div
                style={{
                  margin: "14px 0",
                  padding: "12px 14px",
                  background: "#faf8f4",
                  borderRadius: "6px",
                  whiteSpace: "pre-wrap",
                  lineHeight: 1.5,
                }}
              >
                {item.message}
              </div>

              <div
                style={{
                  color: "#888",
                  fontSize: "0.72rem",
                  marginBottom: "14px",
                }}
              >
                {item.created_at
                  ? new Date(item.created_at).toLocaleString()
                  : ""}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <a
                  href={`tel:${item.phone}`}
                  style={{ ...secondaryButtonStyle, textDecoration: "none" }}
                >
                  📞 Call
                </a>
                <a
                  href={whatsappUrl(
                    item.phone,
                    item.customer_name,
                    item.message,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  style={{ ...primaryButtonStyle, textDecoration: "none" }}
                >
                  💬 WhatsApp
                </a>
                <select
                  value={item.status}
                  onChange={(e) => updateStatus(item.id, e.target.value)}
                  style={{ ...inputStyle, width: "auto", minWidth: "140px" }}
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="follow-up">Follow-up</option>
                  <option value="completed">Completed</option>
                </select>
                <button
                  onClick={() => deleteEnquiry(item.id)}
                  style={dangerButtonStyle}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// COUPON MANAGEMENT
// ============================================================
function CouponsTab({ apiUrl, authHeaders }) {
  const blank = {
    code: "",
    description: "",
    discount_type: "percentage",
    discount_value: "10",
    max_discount: "",
    min_order_amount: "0",
    usage_limit: "",
    per_customer_limit: "1",
    first_order_only: false,
    applicable_metal: "all",
    applicable_categories: [],
    allow_cod: true,
    starts_at: "",
    expires_at: "",
    is_active: true,
  };
  const [coupons, setCoupons] = useState([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [customers, setCustomers] = useState([]);
  const [selectedCoupon, setSelectedCoupon] = useState(null);
  const [redemptions, setRedemptions] = useState([]);
  const [assignments, setAssignments] = useState([]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiUrl}/api/admin/coupons`, {
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(data.message || "Unable to load coupons");
      setCoupons(data.coupons || []);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const payload = {
        ...form,
        code: form.code.trim().toUpperCase(),
        discount_value: Number(form.discount_value),
        max_discount:
          form.max_discount === "" ? null : Number(form.max_discount),
        min_order_amount: Number(form.min_order_amount),
        usage_limit: form.usage_limit === "" ? null : Number(form.usage_limit),
        per_customer_limit: Number(form.per_customer_limit),
        starts_at: form.starts_at
          ? new Date(form.starts_at).toISOString()
          : null,
        expires_at: form.expires_at
          ? new Date(form.expires_at).toISOString()
          : null,
      };
      const res = await fetch(
        `${apiUrl}/api/admin/coupons${editing ? `/${editing}` : ""}`,
        {
          method: editing ? "PUT" : "POST",
          headers: { ...authHeaders, "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(data.message || "Unable to save coupon");
      setForm(blank);
      setEditing(null);
      setMessage(editing ? "Coupon updated." : "Coupon created.");
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };
  const edit = (coupon) => {
    setEditing(coupon.id);
    setForm({
      ...blank,
      ...coupon,
      discount_value: String(coupon.discount_value),
      max_discount:
        coupon.max_discount == null ? "" : String(coupon.max_discount),
      min_order_amount: String(coupon.min_order_amount),
      usage_limit: coupon.usage_limit == null ? "" : String(coupon.usage_limit),
      per_customer_limit: String(coupon.per_customer_limit),
      applicable_categories: coupon.applicable_categories || [],
      starts_at: coupon.starts_at
        ? new Date(coupon.starts_at).toISOString().slice(0, 16)
        : "",
      expires_at: coupon.expires_at
        ? new Date(coupon.expires_at).toISOString().slice(0, 16)
        : "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const status = async (coupon) => {
    const res = await fetch(`${apiUrl}/api/admin/coupons/${coupon.id}/status`, {
      method: "PATCH",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !coupon.is_active }),
    });
    const data = await res.json();
    if (!res.ok || !data.success)
      return setMessage(data.message || "Unable to change status");
    await load();
  };
  const remove = async (coupon) => {
    if (!window.confirm(`Delete coupon ${coupon.code}?`)) return;
    const res = await fetch(`${apiUrl}/api/admin/coupons/${coupon.id}`, {
      method: "DELETE",
      headers: authHeaders,
    });
    const data = await res.json();
    if (!res.ok || !data.success)
      return setMessage(data.message || "Unable to delete coupon");
    await load();
  };
  const searchCustomers = async (value) => {
    setCustomerQuery(value);
    if (value.trim().length < 2) {
      setCustomers([]);
      return;
    }
    const res = await fetch(
      `${apiUrl}/api/admin/coupons/customers/search?q=${encodeURIComponent(value)}`,
      { headers: authHeaders },
    );
    const data = await res.json();
    setCustomers(data.customers || []);
  };
  const loadAssignments = async (coupon) => {
    if (!coupon) {
      setAssignments([]);
      return;
    }
    const res = await fetch(
      `${apiUrl}/api/admin/coupons/${coupon.id}/assignments`,
      { headers: authHeaders },
    );
    const data = await res.json();
    setAssignments(data.assignments || []);
  };
  const revoke = async (customerId) => {
    if (
      !selectedCoupon ||
      !window.confirm("Revoke this customer's coupon assignment?")
    )
      return;
    const res = await fetch(
      `${apiUrl}/api/admin/coupons/${selectedCoupon.id}/assign/${customerId}`,
      { method: "DELETE", headers: authHeaders },
    );
    const data = await res.json();
    if (!res.ok || !data.success)
      setMessage(data.message || "Unable to revoke assignment.");
    else {
      setMessage("Coupon assignment revoked.");
      loadAssignments(selectedCoupon);
    }
  };
  const assign = async (customer) => {
    if (!selectedCoupon) return;
    const res = await fetch(
      `${apiUrl}/api/admin/coupons/${selectedCoupon.id}/assign`,
      {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ customer_id: customer.customer_id }),
      },
    );
    const data = await res.json();
    setMessage(
      data.success
        ? `Coupon assigned to ${customer.customer_name}.`
        : data.message || "Assignment failed.",
    );
    if (data.success) loadAssignments(selectedCoupon);
  };
  const showHistory = async (coupon) => {
    setSelectedCoupon(coupon);
    const res = await fetch(
      `${apiUrl}/api/admin/coupons/${coupon.id}/redemptions`,
      { headers: authHeaders },
    );
    const data = await res.json();
    setRedemptions(data.redemptions || []);
  };
  const field = (label, key, type = "text", extra = {}) => (
    <label
      style={{
        display: "block",
        fontSize: "0.8rem",
        color: "#554",
        marginBottom: 12,
      }}
    >
      {label}
      <input
        type={type}
        value={form[key] ?? ""}
        onChange={(e) => update(key, e.target.value)}
        style={{ ...inputStyle, marginTop: 5 }}
        {...extra}
      />
    </label>
  );

  return (
    <div style={{ display: "grid", gap: 22 }}>
      <section
        style={{
          background: "#fff",
          border: "1px solid #e2dacd",
          borderRadius: 10,
          padding: 24,
        }}
      >
        <h3 style={{ marginTop: 0, fontFamily: "serif", fontWeight: "normal" }}>
          {editing ? "Edit coupon" : "Create coupon"}
        </h3>
        <form onSubmit={submit}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))",
              gap: 12,
            }}
          >
            {field("Coupon code", "code", "text", {
              required: true,
              maxLength: 50,
              placeholder: "WELCOME10",
            })}
            {field("Description", "description")}
            <label style={{ fontSize: "0.8rem" }}>
              Discount type
              <select
                value={form.discount_type}
                onChange={(e) => update("discount_type", e.target.value)}
                style={{ ...inputStyle, marginTop: 5 }}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed amount (₹)</option>
              </select>
            </label>
            {field("Discount value", "discount_value", "number", {
              min: "0.01",
              step: "0.01",
              required: true,
            })}
            {field("Maximum discount (₹, optional)", "max_discount", "number", {
              min: 0,
              step: "0.01",
            })}
            {field("Minimum order (₹)", "min_order_amount", "number", {
              min: 0,
              step: "0.01",
            })}
            {field(
              "Total usage limit (blank = unlimited)",
              "usage_limit",
              "number",
              { min: 0, step: 1 },
            )}
            {field("Per-customer limit", "per_customer_limit", "number", {
              min: 1,
              step: 1,
              required: true,
            })}
            <label style={{ fontSize: "0.8rem" }}>
              Eligible metal
              <select
                value={form.applicable_metal}
                onChange={(e) => update("applicable_metal", e.target.value)}
                style={{ ...inputStyle, marginTop: 5 }}
              >
                <option value="all">All metals</option>
                <option value="gold">Gold only</option>
                <option value="silver">Silver only</option>
              </select>
            </label>
            {field("Starts at", "starts_at", "datetime-local")}
            {field("Expires at", "expires_at", "datetime-local")}
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 16,
              margin: "8px 0 18px",
              fontSize: "0.85rem",
            }}
          >
            <label>
              <input
                type="checkbox"
                checked={form.first_order_only}
                onChange={(e) => update("first_order_only", e.target.checked)}
              />{" "}
              First order only
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.allow_cod}
                onChange={(e) => update("allow_cod", e.target.checked)}
              />{" "}
              Allow pay at store / COD
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => update("is_active", e.target.checked)}
              />{" "}
              Active
            </label>
          </div>
          <div style={{ marginBottom: 18 }}>
            <strong style={{ fontSize: "0.8rem" }}>
              Eligible categories (leave all unchecked for all categories)
            </strong>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 12,
                marginTop: 8,
              }}
            >
              {CATEGORIES.map((category) => (
                <label key={category} style={{ fontSize: "0.8rem" }}>
                  <input
                    type="checkbox"
                    checked={form.applicable_categories.includes(category)}
                    onChange={(e) =>
                      update(
                        "applicable_categories",
                        e.target.checked
                          ? [...form.applicable_categories, category]
                          : form.applicable_categories.filter(
                              (x) => x !== category,
                            ),
                      )
                    }
                  />{" "}
                  {category}
                </label>
              ))}
            </div>
          </div>
          {message && (
            <p
              style={{
                color:
                  message.includes("created") ||
                  message.includes("updated") ||
                  message.includes("assigned")
                    ? "#16803c"
                    : "#c53030",
                fontSize: "0.85rem",
              }}
            >
              {message}
            </p>
          )}
          <button type="submit" disabled={saving} style={primaryButtonStyle}>
            {saving ? "Saving..." : editing ? "Save changes" : "Create coupon"}
          </button>
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm(blank);
              }}
              style={{ ...secondaryButtonStyle, marginLeft: 8 }}
            >
              Cancel edit
            </button>
          )}
        </form>
      </section>
      <section
        style={{
          background: "#fff",
          border: "1px solid #e2dacd",
          borderRadius: 10,
          padding: 24,
        }}
      >
        <h3 style={{ marginTop: 0, fontFamily: "serif", fontWeight: "normal" }}>
          Coupons
        </h3>
        {loading ? (
          <p>Loading coupons...</p>
        ) : coupons.length === 0 ? (
          <p>No coupons created yet.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "0.82rem",
              }}
            >
              <thead>
                <tr>
                  {[
                    "Code",
                    "Discount",
                    "Usage",
                    "Redemptions",
                    "Total discount",
                    "Status",
                    "Actions",
                  ].map((x) => (
                    <th
                      key={x}
                      style={{
                        textAlign: "left",
                        padding: 9,
                        borderBottom: "1px solid #ddd",
                      }}
                    >
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>
                      <strong>{c.code}</strong>
                      <div style={{ color: "#888" }}>{c.description}</div>
                    </td>
                    <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>
                      {c.discount_type === "percentage"
                        ? `${c.discount_value}%`
                        : `₹${c.discount_value}`}
                    </td>
                    <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>
                      {c.usage_count}
                      {c.usage_limit == null ? " / ∞" : ` / ${c.usage_limit}`}
                    </td>
                    <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>
                      {c.redemption_count}
                    </td>
                    <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>
                      ₹{Number(c.total_discount || 0).toLocaleString("en-IN")}
                    </td>
                    <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>
                      {c.is_active ? "Active" : "Inactive"}
                    </td>
                    <td
                      style={{
                        padding: 9,
                        borderBottom: "1px solid #eee",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <button
                        onClick={() => edit(c)}
                        style={secondaryButtonStyle}
                      >
                        Edit
                      </button>{" "}
                      <button
                        onClick={() => status(c)}
                        style={secondaryButtonStyle}
                      >
                        {c.is_active ? "Deactivate" : "Activate"}
                      </button>{" "}
                      <button
                        onClick={() => showHistory(c)}
                        style={secondaryButtonStyle}
                      >
                        History
                      </button>{" "}
                      <button
                        onClick={() => remove(c)}
                        style={dangerButtonStyle}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section
        style={{
          background: "#fff",
          border: "1px solid #e2dacd",
          borderRadius: 10,
          padding: 24,
        }}
      >
        <h3 style={{ marginTop: 0, fontFamily: "serif", fontWeight: "normal" }}>
          Assign coupon to a customer
        </h3>
        <label style={{ display: "block", maxWidth: 420 }}>
          Choose coupon
          <select
            value={selectedCoupon?.id || ""}
            onChange={(e) => {
              const c = coupons.find((x) => String(x.id) === e.target.value);
              setSelectedCoupon(c || null);
              loadAssignments(c || null);
            }}
            style={{ ...inputStyle, marginTop: 5 }}
          >
            <option value="">Select coupon</option>
            {coupons.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "block", maxWidth: 420, marginTop: 12 }}>
          Search customer by name, email or phone
          <input
            value={customerQuery}
            onChange={(e) => searchCustomers(e.target.value)}
            style={{ ...inputStyle, marginTop: 5 }}
            placeholder="Type at least 2 characters"
          />
        </label>
        {customers.map((c) => (
          <div
            key={c.customer_id}
            style={{
              display: "flex",
              gap: 10,
              alignItems: "center",
              padding: "9px 0",
              borderBottom: "1px solid #eee",
              fontSize: "0.82rem",
            }}
          >
            <span style={{ flex: 1 }}>
              {c.customer_name} · {c.customer_email || c.customer_phone}
            </span>
            <button
              disabled={!selectedCoupon}
              onClick={() => assign(c)}
              style={secondaryButtonStyle}
            >
              Assign
            </button>
          </div>
        ))}
        {assignments.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <strong>Currently assigned customers</strong>
            {assignments.map((c) => (
              <div
                key={c.customer_id}
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "center",
                  padding: "9px 0",
                  borderBottom: "1px solid #eee",
                  fontSize: "0.82rem",
                }}
              >
                <span style={{ flex: 1 }}>
                  {c.customer_name || c.customer_id} ·{" "}
                  {c.customer_email || c.customer_phone || ""}
                </span>
                <button
                  onClick={() => revoke(c.customer_id)}
                  style={dangerButtonStyle}
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      {selectedCoupon && (
        <section
          style={{
            background: "#fff",
            border: "1px solid #e2dacd",
            borderRadius: 10,
            padding: 24,
          }}
        >
          <h3 style={{ marginTop: 0 }}>
            Redemption history — {selectedCoupon.code}
          </h3>
          {redemptions.length ? (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: "0.82rem" }}>
                <thead>
                  <tr>
                    <th align="left">Customer</th>
                    <th align="left">Order</th>
                    <th align="left">Discount</th>
                    <th align="left">Status</th>
                    <th align="left">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {redemptions.map((r) => (
                    <tr key={r.id}>
                      <td>
                        {r.customer_name || r.customer_id}
                        <div>{r.customer_email}</div>
                      </td>
                      <td>#{r.order_id || "—"}</td>
                      <td>
                        ₹{Number(r.discount_amount).toLocaleString("en-IN")}
                      </td>
                      <td>{r.status}</td>
                      <td>{new Date(r.redeemed_at).toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No redemptions yet.</p>
          )}
        </section>
      )}
    </div>
  );
}

// ============================================================
// SILVER RATE TAB
// ============================================================

function SilverRateTab({ apiUrl, authHeaders }) {
  const [rate999, setRate999] = useState("");
  const [rate925, setRate925] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch(`${apiUrl}/api/admin/silver-rate`, { headers: authHeaders })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setRate999(String(data.rate_999 ?? ""));
          setRate925(String(data.rate_925 ?? ""));
        }
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      const res = await fetch(`${apiUrl}/api/admin/silver-rate`, {
        method: "PUT",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          rate_999: Number(rate999),
          rate_925: Number(rate925),
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setMessage("Silver rate updated.");
    } catch (err) {
      setMessage(err.message || "Failed to update silver rate");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p>Loading...</p>;

  return (
    <div
      style={{
        background: "#fff",
        border: "1px solid #e2dacd",
        borderRadius: "10px",
        padding: "28px",
        maxWidth: "420px",
      }}
    >
      <h3 style={{ marginTop: 0, fontFamily: "serif", fontWeight: "normal" }}>
        Silver Rate (per gram)
      </h3>
      <p style={{ fontSize: "0.8rem", color: "#888", marginBottom: "20px" }}>
        Set manually — unlike gold, silver rates aren't pulled from a live API.
        Update this whenever your rate changes.
      </p>

      <form onSubmit={handleSave}>
        <div style={{ marginBottom: "16px" }}>
          <label style={labelStyle}>999 (FINE SILVER) — ₹/gram</label>
          <input
            type="number"
            step="0.01"
            style={inputStyle}
            value={rate999}
            onChange={(e) => setRate999(e.target.value)}
            required
          />
        </div>

        <div style={{ marginBottom: "20px" }}>
          <label style={labelStyle}>925 (STERLING SILVER) — ₹/gram</label>
          <input
            type="number"
            step="0.01"
            style={inputStyle}
            value={rate925}
            onChange={(e) => setRate925(e.target.value)}
            required
          />
        </div>

        {message && (
          <p
            style={{
              fontSize: "0.85rem",
              color: message.includes("updated") ? "#16803c" : "#c53030",
            }}
          >
            {message}
          </p>
        )}

        <button type="submit" disabled={saving} style={primaryButtonStyle}>
          {saving ? "Saving..." : "Save Rate"}
        </button>
      </form>
    </div>
  );
}

function AccountSecurityTab({ apiUrl, authHeaders, onLogout }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");

    if (newPassword.length < 12) {
      setMessage("New password must contain at least 12 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage("New password and confirmation do not match.");
      return;
    }

    setSaving(true);

    try {
      const res = await fetch(`${apiUrl}/api/admin/change-password`, {
        method: "PUT",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Password change failed.");
      }

      window.alert("Password changed successfully. Please log in again.");
      onLogout();
    } catch (error) {
      setMessage(error.message || "Unable to change password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        background: "#fff",
        border: "1px solid #e2dacd",
        borderRadius: "10px",
        padding: "28px",
        maxWidth: "480px",
      }}
    >
      <h3 style={{ marginTop: 0, fontFamily: "serif", fontWeight: "normal" }}>
        Account & Security
      </h3>

      <p style={{ color: "#777", fontSize: "0.85rem", lineHeight: 1.6 }}>
        Change your administrator password securely. You will need to log in
        again after changing it.
      </p>

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: "16px" }}>
          <label style={labelStyle}>CURRENT PASSWORD</label>
          <input
            type="password"
            autoComplete="current-password"
            style={inputStyle}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>

        <div style={{ marginBottom: "16px" }}>
          <label style={labelStyle}>NEW PASSWORD</label>
          <input
            type="password"
            autoComplete="new-password"
            style={inputStyle}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={12}
            required
          />
          <small style={{ color: "#888" }}>Minimum 12 characters.</small>
        </div>

        <div style={{ marginBottom: "20px" }}>
          <label style={labelStyle}>CONFIRM NEW PASSWORD</label>
          <input
            type="password"
            autoComplete="new-password"
            style={inputStyle}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={12}
            required
          />
        </div>

        {message && (
          <p style={{ color: "#c53030", fontSize: "0.85rem" }}>{message}</p>
        )}

        <button type="submit" disabled={saving} style={primaryButtonStyle}>
          {saving ? "Updating..." : "Change Password"}
        </button>
      </form>
    </div>
  );
}

const primaryButtonStyle = {
  padding: "10px 20px",
  background: "#4b1020",
  color: "#fff",
  border: "none",
  borderRadius: "6px",
  fontWeight: 600,
  cursor: "pointer",
};

const secondaryButtonStyle = {
  padding: "9px 16px",
  background: "#f0eadf",
  color: "#4b1020",
  border: "1px solid #dcd6cd",
  borderRadius: "6px",
  cursor: "pointer",
};

const dangerButtonStyle = {
  padding: "9px 16px",
  background: "#fde8e8",
  color: "#c53030",
  border: "none",
  borderRadius: "6px",
  cursor: "pointer",
};

import React, { useState, useEffect } from "react";
import MarketRates from "./components/MarketRates";
import SilverRates from "./components/SilverRates";
import "./App.css";
import { supabase } from "./lib/supabaseClient";
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function App() {
  // =========================
  // USER
  // =========================

  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);

  // =========================
  // NAVIGATION
  // =========================

  const [currentView, setCurrentView] = useState("catalog");

  // =========================
  // CONTACT ENQUIRY
  // =========================

  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactMessage, setContactMessage] = useState("");
  const [contactAttachments, setContactAttachments] = useState([]);
  const [contactSending, setContactSending] = useState(false);
  const [contactSuccess, setContactSuccess] = useState("");

  useEffect(() => {
    if (currentView === "contact") {
      setContactName(user?.name || "");
      setContactPhone(user?.phone || "");
    }
  }, [currentView, user]);

  // =========================
  // GOOGLE AUTH SESSION
  // =========================

  useEffect(() => {
    let isMounted = true;

    const loadGoogleSession = async () => {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.error("Unable to retrieve Google session:", error.message);
        return;
      }

      if (isMounted) {
        setSession(data.session || null);
        if (data.session?.user) {
          const metadata = data.session.user.user_metadata || {};
          const profile = {
            id: data.session.user.id,
            email: data.session.user.email || "",
            name:
              metadata.full_name ||
              metadata.name ||
              data.session.user.email ||
              "Customer",
            phone: metadata.phone || "",
          };
          setUser(profile);
          setContactName(profile.name);
          setContactPhone(profile.phone);
        }
      }
    };

    loadGoogleSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession || null);
      if (nextSession?.user) {
        const metadata = nextSession.user.user_metadata || {};
        const profile = {
          id: nextSession.user.id,
          email: nextSession.user.email || "",
          name:
            metadata.full_name ||
            metadata.name ||
            nextSession.user.email ||
            "Customer",
          phone: metadata.phone || "",
        };
        setUser(profile);
      } else {
        setUser(null);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const requireCustomerSignIn = async (featureName) => {
    if (session?.access_token) return true;
    alert(
      `Please sign in to use ${featureName}. You can continue browsing the catalogue as a guest.`,
    );
    window.location.href = "/signin";
    return false;
  };

  const submitContactEnquiry = async () => {
    if (!contactName.trim() || !contactPhone.trim() || !contactMessage.trim()) {
      alert("Please enter your name, mobile number, and message.");
      return;
    }

    setContactSending(true);
    setContactSuccess("");

    try {
      if (!session?.access_token) {
        alert("Please sign in with Google to send an enquiry.");
        window.location.href = "/signin";
        return;
      }

      const formData = new FormData();

      formData.append("name", contactName.trim());
      formData.append("phone", contactPhone.trim());
      formData.append("message", contactMessage.trim());

      contactAttachments.forEach((file) => {
        formData.append("attachments", file);
      });

      const response = await fetch(`${API_URL}/api/enquiries`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: formData,
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to send enquiry.");
      }

      setContactMessage("");
      setContactAttachments([]);
      setContactSuccess(
        "Your enquiry was received. We will contact you shortly.",
      );

      if (data.whatsapp_url) {
        window.location.href = data.whatsapp_url;
      }
    } catch (error) {
      alert(error.message || "Unable to send enquiry.");
    } finally {
      setContactSending(false);
    }
  };

  // =========================
  // DATA
  // =========================

  const [products, setProducts] = useState([]);
  const [goldRates, setGoldRates] = useState(null);

  // =========================
  // METAL (gold / silver)
  // =========================

  const [selectedMetal, setSelectedMetal] = useState("gold");

  const categories = [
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

  const [cart, setCart] = useState([]);
  const [myOrders, setMyOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // =========================
  // FILTERS
  // =========================

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [sortOrder, setSortOrder] = useState("newest");
  const [loading, setLoading] = useState(false);

  // =========================
  // PRODUCTS
  // =========================

  const fetchCatalogData = async () => {
    setLoading(true);

    try {
      let url = `${API_URL}/api/products`;

      const params = new URLSearchParams();

      params.append("sort", sortOrder);
      params.append("metal", selectedMetal);

      if (selectedCategory) {
        params.append("category", selectedCategory);
      }

      if (searchQuery) {
        params.append("q", searchQuery);
      }

      url += `?${params.toString()}`;

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error("Failed to fetch products");
      }

      const data = await response.json();

      if (data.success) {
        setProducts(data.products || []);

        if (data.gold_rates) {
          setGoldRates(data.gold_rates);
        }
      } else {
        setProducts([]);
      }
    } catch (error) {
      console.error("Failed to load catalog:", error);

      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  // Public catalogue: browsing does not require customer sign-in.
  useEffect(() => {
    fetchCatalogData();
  }, [selectedCategory, sortOrder, selectedMetal]);

  useEffect(() => {
    if (currentView !== "orders" || !session?.access_token) return;
    let active = true;
    setOrdersLoading(true);
    fetch(`${API_URL}/api/orders/mine`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success)
          throw new Error(data.message || "Unable to load orders");
        if (active) setMyOrders(data.orders || []);
      })
      .catch((error) => {
        console.error("Unable to load customer orders:", error);
        if (active) setMyOrders([]);
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentView, session]);

  // =========================
  // SEARCH
  // =========================

  const handleSearchSubmit = (e) => {
    e.preventDefault();

    fetchCatalogData();
  };

  // =========================
  // CART
  // =========================

  const addToCart = async (product) => {
    if (!(await requireCustomerSignIn("the shopping cart"))) return;
    if (
      product.is_sample ||
      (product.availability_type !== "custom_order" &&
        Number(product.stock_quantity ?? product.in_stock) < 1)
    ) {
      alert(
        product.is_sample
          ? "This is a sample/reference design and cannot be ordered."
          : "This product is currently out of stock.",
      );
      return;
    }
    setCart((previous) => {
      const existing = previous.find((item) => item.id === product.id);

      if (existing) {
        return previous.map((item) =>
          item.id === product.id
            ? {
                ...item,
                qty: item.qty + 1,
              }
            : item,
        );
      }

      return [
        ...previous,
        {
          ...product,
          qty: 1,
        },
      ];
    });

    alert(`${product.name} added to cart!`);
  };

  const removeFromCart = (productId) => {
    setCart((previous) => previous.filter((item) => item.id !== productId));
  };

  const cartTotal = cart.reduce(
    (sum, item) => sum + Number(item.calculated_price || 0) * item.qty,
    0,
  );

  // =========================
  // TIMER FORMAT
  // =========================

  const formatTimer = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;

    return `${String(minutes).padStart(
      2,
      "0",
    )}:${String(secs).padStart(2, "0")}`;
  };

  const placeOrder = async () => {
    if (!(await requireCustomerSignIn("checkout"))) return;
    if (!cart.length) return;
    const phone = String(contactPhone || user?.phone || "").trim();
    if (!phone) {
      setCurrentView("contact");
      alert("Please add your mobile number before checkout.");
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/payments/cashfree/create-order`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            name: user?.name || "Customer",
            phone,
            items: cart.map((item) => ({
              product_id: item.id,
              quantity: item.qty,
            })),
          }),
        },
      );
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to start payment.");
      if (!data.payment_session_id)
        throw new Error("Cashfree did not return a payment session.");

      const loadCashfree = () =>
        new Promise((resolve, reject) => {
          if (window.Cashfree) return resolve();
          const script = document.createElement("script");
          script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
          script.async = true;
          script.onload = resolve;
          script.onerror = () =>
            reject(
              new Error(
                "Unable to load the Cashfree checkout. Please try again.",
              ),
            );
          document.body.appendChild(script);
        });
      await loadCashfree();
      const cashfree = window.Cashfree({
        mode: data.cashfree_mode || "sandbox",
      });
      await cashfree.checkout({
        paymentSessionId: data.payment_session_id,
        redirectTarget: "_self",
      });
    } catch (error) {
      alert(error.message || "Unable to start payment.");
    }
  };

  // Verify payment status on the server after Cashfree redirects back.
  useEffect(() => {
    const orderId = new URLSearchParams(window.location.search).get(
      "payment_order_id",
    );
    if (!orderId || !session?.access_token) return;
    let active = true;
    fetch(
      `${API_URL}/api/payments/cashfree/status/${encodeURIComponent(orderId)}`,
      {
        headers: { Authorization: `Bearer ${session.access_token}` },
      },
    )
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success)
          throw new Error(data.message || "Unable to verify payment.");
        if (!active) return;
        if (data.payment_status === "paid") {
          setCart([]);
          setCurrentView("orders");
          alert(
            `Payment successful for order #${orderId}. Thank you for shopping with Sai Jewellery Store!`,
          );
        } else {
          setCurrentView("orders");
          alert(
            `Payment status for order #${orderId}: ${data.payment_status}. Check My Orders for updates.`,
          );
        }
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
      })
      .catch((error) =>
        console.error("Payment return verification:", error.message),
      );
    return () => {
      active = false;
    };
  }, [session]);

  // =========================
  // LOGOUT
  // =========================

  const logout = async () => {
    try {
      const { error } = await supabase.auth.signOut({
        scope: "local",
      });

      if (error) {
        console.error("Supabase logout error:", error.message);
      }
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      localStorage.removeItem("ai_jewellery_user");

      setUser(null);
      setCart([]);
      setMyOrders([]);
      setCurrentView("catalog");
    }
  };

  // ============================================================
  // MAIN STORE
  // ============================================================

  return (
    <div
      className="store-app"
      style={{
        fontFamily: "Inter, system-ui, sans-serif",
        backgroundColor: "#fcf8f2",
        minHeight: "100vh",
        color: "#4b1020",
      }}
    >
      {/* GOLD RATE DISCLAIMER BAR */}

      <div
        style={{
          background: "#3a2f1c",
          color: "#f0eadf",
          padding: "8px 24px",
          textAlign: "center",
          fontSize: "0.75rem",
          letterSpacing: "0.3px",
        }}
      >
        Gold and silver rates shown are indicative and updated periodically —
        they may differ from real-time market rates. Please confirm the final
        price with us before purchase.
      </div>

      {/* HEADER */}

      <header
        style={{
          background: "#4b1020",
          color: "#fff",
          padding: "20px 48px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "20px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "15px",
          }}
        >
          <div
            style={{
              width: "38px",
              height: "38px",
              border: "1px solid #b08d57",
              borderRadius: "50%",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              color: "#b08d57",
              fontFamily: "serif",
            }}
          >
            Sai
          </div>

          <div>
            <h2
              style={{
                margin: 0,
                fontFamily: "serif",
                fontSize: "1.1rem",
                fontWeight: "normal",
              }}
            >
              Sai Jewellery Store
            </h2>

            <span
              style={{
                fontSize: "0.65rem",
                color: "#b08d57",
                letterSpacing: "1.5px",
                textTransform: "uppercase",
              }}
            >
              Fine Gold & Bridal Jewellery
            </span>
          </div>
        </div>

        <nav
          style={{
            display: "flex",
            gap: "25px",
            fontSize: "0.9rem",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <span
            onClick={() => setCurrentView("catalog")}
            style={{
              cursor: "pointer",
            }}
          >
            Home
          </span>

          <span
            onClick={() => setCurrentView("catalog")}
            style={{
              cursor: "pointer",
              color: currentView === "catalog" ? "#b08d57" : "#fff",
            }}
          >
            Catalog
          </span>

          <span
            onClick={async () => {
              if (await requireCustomerSignIn("customer enquiries"))
                setCurrentView("contact");
            }}
            style={{
              cursor: "pointer",
            }}
          >
            Contact
          </span>

          <span
            onClick={async () => {
              if (await requireCustomerSignIn("the shopping cart"))
                setCurrentView("cart");
            }}
            style={{
              cursor: "pointer",
            }}
          >
            Cart ({cart.reduce((sum, item) => sum + item.qty, 0)})
          </span>

          <span
            onClick={async () => {
              if (await requireCustomerSignIn("your order history"))
                setCurrentView("orders");
            }}
            style={{ cursor: "pointer" }}
          >
            My Orders
          </span>

          {user ? (
            <span
              onClick={logout}
              style={{ cursor: "pointer", fontSize: "0.8rem", color: "#aaa" }}
            >
              Logout
            </span>
          ) : (
            <button
              onClick={() => {
                window.location.href = "/signin";
              }}
              style={{
                padding: "9px 18px",
                background: "#d8b978",
                color: "#35101d",
                border: "1px solid #e7ce98",
                borderRadius: "999px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Sign in
            </button>
          )}
        </nav>
      </header>

      <main
        style={{
          maxWidth: "1320px",
          margin: "40px auto",
          padding: "0 24px",
        }}
      >
        {/* =====================================================
            CATALOG
        ====================================================== */}

        {currentView === "catalog" && (
          <>
            {/* LUXURY EDITORIAL HERO */}
            <section className="sai-hero">
              <div className="sai-hero-copy">
                <span className="sai-overline">THE ART OF FINE JEWELLERY</span>
                <h1>
                  Made to be
                  <br />
                  <em>remembered.</em>
                </h1>
                <p>
                  Discover exceptional gold and silver creations, thoughtfully
                  chosen for the moments that become part of your story.
                </p>
                <div className="sai-hero-actions">
                  <button
                    className="sai-button-primary"
                    onClick={() =>
                      document
                        .getElementById("jewellery-collection")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    Explore the collection <span>↗</span>
                  </button>
                  <button
                    className="sai-button-link"
                    onClick={() => setCurrentView("contact")}
                  >
                    Speak with our team <span>→</span>
                  </button>
                </div>
                <div className="sai-hero-note">
                  <span className="sai-note-line"></span> TIMELESS CRAFT ·
                  PERSONAL MEANING
                </div>
              </div>
              <div
                className="sai-hero-art"
                role="img"
                aria-label="Fine gold jewellery editorial photograph"
              >
                <div className="sai-art-frame"></div>
                <div className="sai-art-caption">
                  <span>THE SIGNATURE EDIT</span>
                  <strong>Pieces to treasure, always.</strong>
                </div>
                <div className="sai-art-index">
                  01 <i>/</i> 03
                </div>
              </div>
              <div className="sai-hero-watermark">SAI</div>
            </section>
            <div
              id="jewellery-collection"
              style={{
                marginBottom: "30px",
              }}
            >
              <p
                style={{
                  textTransform: "uppercase",
                  fontSize: "0.7rem",
                  color: "#9b7445",
                  letterSpacing: "2.5px",
                  fontWeight: 600,
                  margin: 0,
                }}
              >
                Our Collection
              </p>

              <h1
                style={{
                  fontFamily: "serif",
                  fontSize: "2.8rem",
                  margin: "8px 0 0",
                  fontWeight: "normal",
                }}
              >
                {/* Full Catalog */}
              </h1>
            </div>

            {/* METAL TOGGLE */}
            <div
              style={{
                display: "flex",
                gap: "10px",
                marginBottom: "20px",
              }}
            >
              {[
                { key: "gold", label: "Gold" },
                { key: "silver", label: "Silver" },
              ].map((option) => (
                <button
                  key={option.key}
                  onClick={() => setSelectedMetal(option.key)}
                  style={{
                    padding: "10px 24px",
                    borderRadius: "999px",
                    border:
                      selectedMetal === option.key
                        ? "1px solid #4b1020"
                        : "1px solid #dcd6cd",
                    background:
                      selectedMetal === option.key ? "#4b1020" : "#fff",
                    color: selectedMetal === option.key ? "#fff" : "#4b1020",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {/* LIVE MARKET RATES */}
            {selectedMetal === "silver" ? <SilverRates /> : <MarketRates />}

            {/* Existing search */}

            {/* Existing products */}

            <form
              onSubmit={handleSearchSubmit}
              style={{
                display: "flex",
                gap: "15px",
                marginBottom: "30px",
                background: "#fff",
                padding: "18px",
                borderRadius: "10px",
                border: "1px solid #e2dacd",
                flexWrap: "wrap",
              }}
            >
              <input
                type="search"
                placeholder="Search by name, e.g. 'ring'"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: "200px",
                  padding: "12px 16px",
                  borderRadius: "6px",
                  border: "1px solid #dcd6cd",
                  background: "#faf8f5",
                }}
              />

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                style={{
                  padding: "12px 16px",
                  borderRadius: "6px",
                  border: "1px solid #dcd6cd",
                  minWidth: "180px",
                }}
              >
                <option value="">All Categories</option>

                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>

              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                style={{
                  padding: "12px 16px",
                  borderRadius: "6px",
                  border: "1px solid #dcd6cd",
                  minWidth: "180px",
                }}
              >
                <option value="newest">Newest First</option>

                <option value="price_low">Price: Low to High</option>

                <option value="price_high">Price: High to Low</option>

                <option value="name">Name: A to Z</option>
              </select>

              <button
                type="submit"
                style={{
                  padding: "12px 28px",
                  background: "#4b1020",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                Filter
              </button>
            </form>

            <p
              style={{
                fontWeight: 500,
                color: "#666",
                marginBottom: "25px",
              }}
            >
              {products.length} pieces found
            </p>

            {/* PRODUCTS */}

            {loading ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "60px",
                }}
              >
                Loading collection...
              </div>
            ) : products.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "60px",
                  background: "#fff",
                  borderRadius: "10px",
                }}
              >
                No jewellery products found.
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
                  gap: "25px",
                }}
              >
                {products.map((product) => (
                  <div
                    key={product.id}
                    style={{
                      background: "#fff",
                      border: "1px solid #e2dacd",
                      borderRadius: "10px",
                      padding: "20px",
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        aspectRatio: "1 / 1",
                        borderRadius: "8px",
                        overflow: "hidden",
                        background: "#f0eae1",
                        marginBottom: "12px",
                        position: "relative",
                      }}
                    >
                      {(() => {
                        const thumbnail =
                          product.images && product.images.length > 0
                            ? product.images[0].image_url
                            : product.image_filename
                              ? `${API_URL}/uploads/${product.image_filename}`
                              : null;

                        return thumbnail ? (
                          <img
                            src={thumbnail}
                            alt={product.name}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              display: "block",
                            }}
                            onError={(e) => {
                              e.target.style.display = "none";
                            }}
                          />
                        ) : null;
                      })()}

                      {product.images && product.images.length > 1 && (
                        <span
                          style={{
                            position: "absolute",
                            bottom: "8px",
                            right: "8px",
                            background: "rgba(17,34,23,0.75)",
                            color: "#fff",
                            fontSize: "0.7rem",
                            padding: "2px 8px",
                            borderRadius: "999px",
                          }}
                        >
                          +{product.images.length - 1} more
                        </span>
                      )}
                    </div>

                    <span
                      style={{
                        fontSize: "0.65rem",
                        textTransform: "uppercase",
                        color: "#9b7445",
                        fontWeight: 700,
                      }}
                    >
                      {product.category}
                    </span>

                    <div
                      style={{
                        display: "flex",
                        gap: "6px",
                        flexWrap: "wrap",
                        marginTop: "8px",
                      }}
                    >
                      <span
                        style={{
                          background: "#f4ead8",
                          color: "#6b4b22",
                          padding: "3px 8px",
                          borderRadius: "999px",
                          fontSize: "0.68rem",
                        }}
                      >
                        {product.craftsmanship_type === "handmade"
                          ? "Handmade"
                          : "Machine-made"}
                      </span>
                      <span
                        style={{
                          background: "#f4ead8",
                          color: "#6b4b22",
                          padding: "3px 8px",
                          borderRadius: "999px",
                          fontSize: "0.68rem",
                        }}
                      >
                        {product.availability_type === "custom_order"
                          ? "Custom design"
                          : `Ready stock: ${product.stock_quantity ?? product.in_stock ?? 0}`}
                      </span>
                      {product.is_sample && (
                        <span
                          style={{
                            background: "#fce8e6",
                            color: "#9b1c1c",
                            padding: "3px 8px",
                            borderRadius: "999px",
                            fontSize: "0.68rem",
                          }}
                        >
                          Sample / reference only
                        </span>
                      )}
                    </div>

                    <h3
                      style={{
                        fontSize: "1.1rem",
                        margin: "8px 0 6px",
                      }}
                    >
                      {product.name}
                    </h3>

                    <p
                      style={{
                        fontSize: "0.8rem",
                        color: "#666",
                      }}
                    >
                      Purity: <strong>{product.purity}</strong>
                      {" • "}
                      Weight: <strong>{product.weight_grams}g</strong>
                    </p>

                    <p
                      style={{
                        color: "#666",
                        fontSize: "0.85rem",
                      }}
                    >
                      {product.description}
                    </p>

                    <div
                      style={{
                        borderTop: "1px solid #f0eae1",
                        paddingTop: "15px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "1.2rem",
                          fontWeight: 700,
                        }}
                      >
                        ₹
                        {Number(product.calculated_price || 0).toLocaleString(
                          "en-IN",
                          {
                            minimumFractionDigits: 2,
                          },
                        )}
                      </span>

                      <button
                        disabled={
                          Boolean(product.is_sample) ||
                          (product.availability_type !== "custom_order" &&
                            Number(
                              product.stock_quantity ?? product.in_stock ?? 0,
                            ) < 1)
                        }
                        onClick={() => addToCart(product)}
                        style={{
                          padding: "8px 16px",
                          background: "#4b1020",
                          border: "none",
                          color: "#fff",
                          borderRadius: "6px",
                          cursor:
                            product.is_sample ||
                            (product.availability_type !== "custom_order" &&
                              Number(
                                product.stock_quantity ?? product.in_stock ?? 0,
                              ) < 1)
                              ? "not-allowed"
                              : "pointer",
                          opacity:
                            product.is_sample ||
                            (product.availability_type !== "custom_order" &&
                              Number(
                                product.stock_quantity ?? product.in_stock ?? 0,
                              ) < 1)
                              ? 0.45
                              : 1,
                          fontWeight: 600,
                        }}
                      >
                        {product.is_sample
                          ? "Sample only"
                          : product.availability_type === "custom_order"
                            ? "Request Design"
                            : "Add to Cart"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* =====================================================
            CART
        ====================================================== */}

        {currentView === "cart" && (
          <div
            style={{
              maxWidth: "800px",
              margin: "0 auto",
              background: "#fff",
              padding: "35px",
              borderRadius: "10px",
              border: "1px solid #e2dacd",
            }}
          >
            <h2
              style={{
                fontFamily: "serif",
                fontWeight: "normal",
              }}
            >
              Your Shopping Cart
            </h2>

            {cart.length === 0 ? (
              <p style={{ color: "#666" }}>
                Your cart is empty.{" "}
                <span
                  onClick={() => setCurrentView("catalog")}
                  style={{
                    color: "#9b7445",
                    cursor: "pointer",
                    textDecoration: "underline",
                  }}
                >
                  Browse catalog
                </span>
              </p>
            ) : (
              <>
                {cart.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderBottom: "1px solid #f0eae1",
                      padding: "16px 0",
                    }}
                  >
                    <div>
                      <h4>{item.name}</h4>

                      <p
                        style={{
                          color: "#666",
                        }}
                      >
                        Qty: {item.qty}
                      </p>
                    </div>

                    <div>
                      <strong>
                        ₹
                        {(
                          Number(item.calculated_price || 0) * item.qty
                        ).toLocaleString("en-IN")}
                      </strong>

                      <button
                        onClick={() => removeFromCart(item.id)}
                        style={{
                          marginLeft: "20px",
                          background: "#fde8e8",
                          color: "#c53030",
                          border: "none",
                          padding: "6px 12px",
                          borderRadius: "4px",
                          cursor: "pointer",
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}

                <div
                  style={{
                    marginTop: "30px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <h3>
                    Total: ₹
                    {cartTotal.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                    })}
                  </h3>

                  <button
                    onClick={placeOrder}
                    style={{
                      background: "#4b1020",
                      color: "#fff",
                      border: "none",
                      padding: "14px 28px",
                      borderRadius: "6px",
                      fontWeight: 600,
                    }}
                  >
                    Pay Securely with Cashfree
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* =====================================================
            CUSTOMER ORDER HISTORY
        ====================================================== */}
        {currentView === "orders" && (
          <section
            style={{
              maxWidth: "900px",
              margin: "0 auto",
              background: "#fff",
              padding: "30px",
              borderRadius: "10px",
              border: "1px solid #e2dacd",
            }}
          >
            <h2 style={{ fontFamily: "serif", fontWeight: "normal" }}>
              My Orders
            </h2>
            {ordersLoading ? (
              <p>Loading your orders...</p>
            ) : myOrders.length === 0 ? (
              <p style={{ color: "#666" }}>
                You have not placed any order requests yet.
              </p>
            ) : (
              <div style={{ display: "grid", gap: "14px" }}>
                {myOrders.map((order) => (
                  <article
                    key={order.id}
                    style={{
                      border: "1px solid #e2dacd",
                      borderRadius: "8px",
                      padding: "16px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: "10px",
                        flexWrap: "wrap",
                      }}
                    >
                      <strong>Order #{order.id}</strong>
                      <span
                        style={{
                          color: "#7b1e32",
                          textTransform: "capitalize",
                        }}
                      >
                        {order.status}
                      </span>
                    </div>
                    <ul style={{ paddingLeft: "20px", color: "#555" }}>
                      {(order.items || []).map((item, index) => (
                        <li key={`${order.id}-${index}`}>
                          {item.name} × {item.quantity} — ₹
                          {Number(item.line_total).toLocaleString("en-IN")}
                        </li>
                      ))}
                    </ul>
                    <strong>
                      Total: ₹
                      {Number(order.total_amount).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                      })}
                    </strong>
                    <p
                      style={{
                        color: "#888",
                        fontSize: "0.8rem",
                        marginTop: "6px",
                      }}
                    >
                      {new Date(order.created_at).toLocaleString("en-IN")} ·
                      Payment: {order.payment_status}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* =====================================================
            CONTACT
        ====================================================== */}

        {currentView === "contact" && (
          <div
            style={{
              maxWidth: "600px",
              margin: "0 auto",
              background: "#fff",
              padding: "35px",
              borderRadius: "10px",
              border: "1px solid #e2dacd",
            }}
          >
            <h2
              style={{
                fontFamily: "serif",
                fontWeight: "normal",
              }}
            >
              Contact
            </h2>

            <p
              style={{
                color: "#666",
              }}
            >
              Have questions about custom bridal pieces or live bullion rates?
              Get in touch with our specialists.
            </p>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "15px",
              }}
            >
              <input
                type="text"
                placeholder="Your Name"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                style={{ padding: "12px 16px" }}
              />

              <input
                type="tel"
                placeholder="Mobile Number"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                style={{ padding: "12px 16px" }}
              />

              <textarea
                placeholder="Your Message / Custom Design Inquiry"
                rows="4"
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                style={{ padding: "12px 16px" }}
              />

              <div style={{ marginTop: "5px" }}>
                <label
                  style={{
                    display: "block",
                    marginBottom: "8px",
                    fontWeight: 600,
                    color: "#4b1020",
                  }}
                >
                  Attach Images or Documents
                </label>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx"
                  disabled={contactSending}
                  onChange={(e) => {
                    const selected = Array.from(e.target.files || []);
                    const combined = [...contactAttachments, ...selected];

                    if (combined.length > 5) {
                      alert("You can upload a maximum of 5 files.");
                      e.target.value = "";
                      return;
                    }
                    if (combined.some((file) => file.size > 10 * 1024 * 1024)) {
                      alert("Each file must be 10 MB or smaller.");
                      e.target.value = "";
                      return;
                    }
                    setContactAttachments(combined);
                    e.target.value = "";
                  }}
                />
                <p style={{ fontSize: "0.8rem", color: "#777" }}>
                  JPG, PNG, WebP, PDF, DOC, DOCX · Maximum 5 files · 10 MB each
                </p>
                {contactAttachments.map((file, index) => (
                  <div
                    key={`${file.name}-${index}`}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "8px",
                      marginTop: "6px",
                      background: "#faf6f0",
                      borderRadius: "5px",
                      gap: "10px",
                    }}
                  >
                    <span
                      style={{ fontSize: "0.85rem", overflowWrap: "anywhere" }}
                    >
                      {file.name}
                    </span>
                    <button
                      type="button"
                      disabled={contactSending}
                      onClick={() =>
                        setContactAttachments((previous) =>
                          previous.filter((_, i) => i !== index),
                        )
                      }
                      style={{
                        border: "none",
                        background: "#fce8e8",
                        color: "#a32121",
                        padding: "5px 10px",
                        cursor: "pointer",
                        borderRadius: "4px",
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              {contactSuccess && (
                <div
                  style={{
                    padding: "12px 14px",
                    background: "#eef8f0",
                    color: "#176b2c",
                    borderRadius: "6px",
                    fontSize: "0.9rem",
                  }}
                >
                  {contactSuccess}
                </div>
              )}

              <button
                onClick={submitContactEnquiry}
                disabled={contactSending}
                style={{
                  padding: "14px",
                  background: "#4b1020",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: 600,
                  cursor: contactSending ? "wait" : "pointer",
                  opacity: contactSending ? 0.7 : 1,
                }}
              >
                {contactSending ? "Sending..." : "Send Message"}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;

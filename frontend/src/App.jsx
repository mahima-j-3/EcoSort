
import { useEffect, useState } from "react";

const API = "https://ecosort-r350.onrender.com";

const categories = [
  { name: "Biodegradable", icon: "🍃", color: "green", description: "Food scraps, leaves and other organic waste." },
  { name: "Recyclable", icon: "♻️", color: "blue", description: "Paper, cardboard, glass and recyclable plastics." },
  { name: "Hazardous", icon: "⚠️", color: "orange", description: "Batteries, chemicals and electronic waste." },
  { name: "Residual", icon: "🗑️", color: "purple", description: "Waste that cannot be recycled or composted." }
];

function App() {
  const [page, setPage] = useState("home");
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ecosort_user"));
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem("ecosort_token"));
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: ""
  });

  const [scanFile, setScanFile] = useState(null);
  const [scanResult, setScanResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [guide, setGuide] = useState(null);
  const [reports, setReports] = useState([]);
  const [stats, setStats] = useState(null);

  const [reportForm, setReportForm] = useState({
    description: "",
    latitude: "",
    longitude: ""
  });
  const [reportFile, setReportFile] = useState(null);

  const [preview, setPreview] = useState("");

  const headers = () => ({
    Authorization: `Bearer ${token}`
  });

  useEffect(() => {
    if (token) {
      fetch(`${API}/auth/me`, { headers: headers() })
        .then(async (response) => {
          if (!response.ok) throw new Error("Session expired");
          return response.json();
        })
        .then((data) => {
          setUser(data);
          localStorage.setItem("ecosort_user", JSON.stringify(data));
        })
        .catch(() => logout(false));
    }
  }, []);

  useEffect(() => {
    if (page === "dashboard" && token) loadDashboard();
    if (page === "guide") loadGuide();
    if (page === "admin" && token) loadAdmin();
  }, [page]);

  async function request(url, options = {}) {
    const response = await fetch(`${API}${url}`, {
      ...options,
      headers: {
        ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...headers(),
        ...options.headers
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.detail || data.message || "Something went wrong.");
    }

    return data;
  }

  function notify(text, isError = false) {
    setMessage(isError ? "" : text);
    setError(isError ? text : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function logout(showMessage = true) {
    localStorage.removeItem("ecosort_token");
    localStorage.removeItem("ecosort_user");
    setToken(null);
    setUser(null);
    setPage("home");
    setScanResult(null);
    if (showMessage) notify("You have been logged out.");
  }

  async function handleAuth(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const endpoint = authMode === "register" ? "/auth/register" : "/auth/login";

      const payload = authMode === "register"
        ? authForm
        : { email: authForm.email, password: authForm.password };

      const data = await fetch(`${API}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || "Authentication failed.");
        return result;
      });

      if (authMode === "register") {
        notify("Account created! Please log in.");
        setAuthMode("login");
      } else {
        localStorage.setItem("ecosort_token", data.access_token);
        localStorage.setItem("ecosort_user", JSON.stringify(data.user));
        setToken(data.access_token);
        setUser(data.user);
        setPage(data.user.role === "admin" ? "admin" : "dashboard");
        notify(`Welcome back, ${data.user.name}!`);
      }
    } catch (err) {
      notify(err.message, true);
    } finally {
      setLoading(false);
    }
  }

  async function loadDashboard() {
    try {
      const [historyData, reportData] = await Promise.all([
        request("/scans/history"),
        request("/reports/my-reports")
      ]);

      setHistory(Array.isArray(historyData) ? historyData : historyData.scans || []);
      setReports(Array.isArray(reportData) ? reportData : reportData.reports || []);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function loadGuide() {
    try {
      const data = await fetch(`${API}/scans/disposal-guide`).then((r) => r.json());
      setGuide(data);
    } catch {
      setGuide(null);
    }
  }

  async function classifyWaste(event) {
    event.preventDefault();

    if (!token) {
      setPage("auth");
      setAuthMode("login");
      notify("Please log in to use the AI scanner.");
      return;
    }

    if (!scanFile) {
      notify("Please select an image first.", true);
      return;
    }

    const formData = new FormData();
    formData.append("image", scanFile);

    setLoading(true);
    setScanResult(null);

    try {
      const data = await request("/scans/classify", {
        method: "POST",
        body: formData
      });

      setScanResult(data);
      notify("Your waste image has been analysed!");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setLoading(false);
    }
  }

  async function submitReport(event) {
    event.preventDefault();

    if (!token) {
      setPage("auth");
      setAuthMode("login");
      notify("Please log in before submitting a report.");
      return;
    }

    if (!reportFile) {
      notify("Please upload a bin image.", true);
      return;
    }

    if (!reportForm.latitude || !reportForm.longitude) {
      notify("Please provide the location coordinates.", true);
      return;
    }

    const formData = new FormData();
    formData.append("image", reportFile);
    formData.append("description", reportForm.description);
    formData.append("latitude", reportForm.latitude);
    formData.append("longitude", reportForm.longitude);

    setLoading(true);

    try {
      await request("/reports/", {
        method: "POST",
        body: formData
      });

      notify("Your bin report has been submitted successfully!");
      setReportForm({ description: "", latitude: "", longitude: "" });
      setReportFile(null);
      setPage("dashboard");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setLoading(false);
    }
  }

  function getLocation() {
    if (!navigator.geolocation) {
      notify("Geolocation is not supported by this browser.", true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setReportForm((old) => ({
          ...old,
          latitude: position.coords.latitude.toString(),
          longitude: position.coords.longitude.toString()
        }));
        notify("Location captured successfully.");
      },
      () => notify("Unable to access your location. Please enter coordinates manually.", true)
    );
  }

  async function loadAdmin() {
    try {
      const [reportData, statsData] = await Promise.all([
        request("/admin/reports"),
        request("/admin/stats")
      ]);

      setReports(Array.isArray(reportData) ? reportData : reportData.reports || []);
      setStats(statsData);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function updateStatus(id, status) {
    try {
      await request(`/admin/reports/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      notify("Report status updated.");
      loadAdmin();
    } catch (err) {
      notify(err.message, true);
    }
  }

  function navigate(destination) {
    setMessage("");
    setError("");

    if (destination === "admin" && user?.role !== "admin") {
      setPage("auth");
      setAuthMode("login");
      return;
    }

    setPage(destination);
  }

  const isAdmin = user?.role === "admin";

  return (
    <div className="app">
      <header className="navbar">
        <button className="brand" onClick={() => navigate("home")}>
          <span className="brand-icon">♻</span>
          Eco<span>Sort</span>
        </button>

        <nav className="nav-links">
          <button onClick={() => navigate("home")}>Home</button>
          <button onClick={() => navigate("scanner")}>AI Scanner</button>
          <button onClick={() => navigate("guide")}>Disposal Guide</button>
          <button onClick={() => navigate("report")}>Report a Bin</button>
          {user && (
            <button onClick={() => navigate(isAdmin ? "admin" : "dashboard")}>
              {isAdmin ? "Admin Panel" : "Dashboard"}
            </button>
          )}
        </nav>

        <div className="nav-actions">
          {user ? (
            <>
              <span className="welcome-user">Hi, {user.name?.split(" ")[0]}</span>
              <button className="btn btn-outline btn-small" onClick={() => logout()}>
                Log out
              </button>
            </>
          ) : (
            <>
              <button className="login-link" onClick={() => { setAuthMode("login"); navigate("auth"); }}>
                Log in
              </button>
              <button className="btn btn-primary btn-small" onClick={() => { setAuthMode("register"); navigate("auth"); }}>
                Get Started
              </button>
            </>
          )}
        </div>
      </header>

      <main>
        {(message || error) && (
          <div className={`alert ${error ? "alert-error" : "alert-success"}`}>
            {error || message}
            <button onClick={() => { setMessage(""); setError(""); }}>×</button>
          </div>
        )}

        {page === "home" && (
          <>
            <section className="hero">
              <div className="hero-content">
                <span className="eyebrow">A SMARTER WAY TO MANAGE WASTE</span>
                <h1>Small actions.<br /><span>A greener tomorrow.</span></h1>
                <p>
                  Identify waste with AI, discover the right way to dispose of it,
                  and help keep your community clean.
                </p>
                <div className="hero-buttons">
                  <button className="btn btn-primary" onClick={() => navigate("scanner")}>
                    Try AI Scanner <span>→</span>
                  </button>
                  <button className="btn btn-light" onClick={() => navigate("guide")}>
                    Explore disposal guide
                  </button>
                </div>
                <div className="hero-note">
                  <span>🌱</span> Better waste habits begin with one scan.
                </div>
              </div>

              <div className="hero-visual">
                <div className="hero-circle">
                  <div className="plant">🌿</div>
                  <div className="floating-card floating-top">
                    <span>♻️</span>
                    <div><strong>Recycle more</strong><small>Give materials a new life</small></div>
                  </div>
                  <div className="floating-card floating-bottom">
                    <span>🌍</span>
                    <div><strong>Protect our planet</strong><small>One responsible choice at a time</small></div>
                  </div>
                </div>
              </div>
            </section>

            <section className="stats-strip">
              <div><strong>4</strong><span>Waste categories</span></div>
              <div><strong>AI</strong><span>Image classification</span></div>
              <div><strong>24/7</strong><span>Access to disposal guidance</span></div>
              <div><strong>1</strong><span>Cleaner community</span></div>
            </section>

            <section className="section">
              <div className="section-heading">
                <span className="eyebrow">WHAT ECOSORT DOES</span>
                <h2>Waste management, made smarter.</h2>
                <p>Everything you need to make responsible waste disposal easier.</p>
              </div>

              <div className="feature-grid">
                <Feature icon="📷" number="01" title="AI Waste Scanner" text="Upload a waste image and let AI identify its category and suggest the right disposal method." onClick={() => navigate("scanner")} />
                <Feature icon="📖" number="02" title="Disposal Guide" text="Understand how to handle biodegradable, recyclable, hazardous and residual waste." onClick={() => navigate("guide")} />
                <Feature icon="📍" number="03" title="Report a Bin" text="Report overflowing or damaged public bins and share their location with administrators." onClick={() => navigate("report")} />
                <Feature icon="📊" number="04" title="Your Dashboard" text="Keep track of your previous scans and submitted public-bin reports." onClick={() => user ? navigate("dashboard") : navigate("auth")} />
              </div>
            </section>

            <section className="category-section">
              <div className="section-heading">
                <span className="eyebrow">KNOW YOUR WASTE</span>
                <h2>Four categories. Better decisions.</h2>
                <p>Knowing what goes where is the first step towards proper waste segregation.</p>
              </div>
              <div className="category-grid">
                {categories.map((item) => (
                  <div className={`category-card ${item.color}`} key={item.name}>
                    <span className="category-icon">{item.icon}</span>
                    <h3>{item.name}</h3>
                    <p>{item.description}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="cta-section">
              <div>
                <span className="eyebrow">MAKE YOUR FIRST MOVE</span>
                <h2>Let's make every piece of waste count.</h2>
                <p>Start with an image. Learn the right way to dispose of it.</p>
              </div>
              <button className="btn btn-white" onClick={() => navigate("scanner")}>Scan your waste →</button>
            </section>
          </>
        )}

        {page === "auth" && (
          <section className="auth-section">
            <div className="auth-art">
              <span className="auth-art-icon">🌱</span>
              <h2>A cleaner world<br />starts with you.</h2>
              <p>Join EcoSort and make responsible waste management part of your everyday life.</p>
            </div>
            <form className="auth-card" onSubmit={handleAuth}>
              <span className="eyebrow">{authMode === "login" ? "WELCOME BACK" : "JOIN ECOSORT"}</span>
              <h2>{authMode === "login" ? "Log in to your account" : "Create your account"}</h2>
              <p className="muted">{authMode === "login" ? "Continue your sustainability journey." : "Start making a difference today."}</p>

              {authMode === "register" && (
                <label>Full name
                  <input required minLength="2" value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} placeholder="Enter your name" />
                </label>
              )}
              <label>Email address
                <input required type="email" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} placeholder="you@example.com" />
              </label>
              <label>Password
                <input required type="password" minLength={authMode === "register" ? 8 : undefined} value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} placeholder="Enter your password" />
              </label>

              <button className="btn btn-primary btn-full" disabled={loading}>
                {loading ? "Please wait..." : authMode === "login" ? "Log in →" : "Create account →"}
              </button>

              <p className="auth-switch">
                {authMode === "login" ? "Don't have an account?" : "Already have an account?"}
                <button type="button" onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}>
                  {authMode === "login" ? "Sign up" : "Log in"}
                </button>
              </p>
            </form>
          </section>
        )}

        {page === "scanner" && (
          <section className="page-section">
            <PageHeading eyebrow="AI-POWERED CLASSIFICATION" title="What goes where?" text="Upload a picture of your waste and let our AI assistant identify it." />

            <div className="scanner-layout">
              <form className="panel scanner-panel" onSubmit={classifyWaste}>
                <h3>Upload waste image</h3>
                <p className="muted">Choose a clear JPG, PNG or WEBP image (maximum 5 MB).</p>

                <label className="upload-box">
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
                    const file = e.target.files[0];
                    setScanFile(file || null);
                    setPreview(file ? URL.createObjectURL(file) : "");
                    setScanResult(null);
                  }} />
                  {preview ? <img src={preview} alt="Selected waste" className="upload-preview" /> : (
                    <>
                      <span className="upload-icon">📷</span>
                      <strong>Click to upload an image</strong>
                      <small>or drag and drop your file here</small>
                    </>
                  )}
                </label>

                {scanFile && <p className="file-name">Selected: {scanFile.name}</p>}
                <button className="btn btn-primary btn-full" disabled={loading}>
                  {loading ? "Analysing image..." : "Identify my waste →"}
                </button>
                {!user && <p className="small-note">You'll need to log in before scanning.</p>}
              </form>

              <div className="panel result-panel">
                <span className="eyebrow">SCAN RESULT</span>
                {scanResult ? (
                  <>
                    <span className="result-icon">♻️</span>
                    <h2>{scanResult.item_name || "Waste identified"}</h2>
                    <span className="result-category">{scanResult.category}</span>
                    <div className="confidence">
                      <div><span>AI confidence</span><strong>{Math.round((scanResult.confidence || 0) * 100)}%</strong></div>
                      <div className="confidence-track"><span style={{ width: `${Math.min(100, (scanResult.confidence || 0) * 100)}%` }} /></div>
                    </div>
                    <h4>Recommended disposal</h4>
                    <p>{scanResult.disposal_instructions || "Follow your local waste collection guidelines."}</p>
                  </>
                ) : (
                  <div className="empty-result">
                    <span>🌿</span>
                    <h3>Your result will appear here</h3>
                    <p>Upload a waste image to receive its category and disposal instructions.</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {page === "guide" && (
          <section className="page-section">
            <PageHeading eyebrow="LEARN BEFORE YOU DISCARD" title="The waste disposal guide" text="Different kinds of waste need different disposal methods. Here's a simple guide." />

            <div className="guide-grid">
              {categories.map((item) => (
                <div className={`guide-card ${item.color}`} key={item.name}>
                  <span className="category-icon">{item.icon}</span>
                  <h2>{item.name}</h2>
                  <p>{item.description}</p>
                  <div className="guide-detail">
                    {item.name === "Biodegradable" && "Examples: fruit peels, vegetable scraps, leftover food and dry leaves. Place these in your wet-waste or compost bin."}
                    {item.name === "Recyclable" && "Examples: clean paper, cardboard, glass bottles and accepted plastic containers. Keep them clean and dry before recycling."}
                    {item.name === "Hazardous" && "Examples: batteries, paints, chemicals, bulbs and electronic waste. Keep separate and take to an authorised collection centre."}
                    {item.name === "Residual" && "Examples: contaminated wrappers, certain multi-layer packaging and non-recyclable materials. Follow your local municipal disposal rules."}
                  </div>
                </div>
              ))}
            </div>
            {guide && <div className="api-guide"><p className="muted">Disposal guide information is also available from the EcoSort API.</p></div>}
          </section>
        )}

        {page === "report" && (
          <section className="page-section">
            <PageHeading eyebrow="HELP KEEP YOUR AREA CLEAN" title="Report a public bin" text="Found an overflowing or damaged bin? Share the details so it can be reviewed." />

            <form className="panel report-form" onSubmit={submitReport}>
              <label>Describe the issue
                <textarea required rows="4" value={reportForm.description} onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })} placeholder="Example: The public bin is overflowing near the bus stop..." />
              </label>

              <label>Upload a photo of the bin
                <input required type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setReportFile(e.target.files[0] || null)} />
              </label>

              <div className="location-heading">
                <div><h3>Location details</h3><p className="muted">Allow location access or enter coordinates manually.</p></div>
                <button type="button" className="btn btn-outline" onClick={getLocation}>📍 Get my location</button>
              </div>

              <div className="form-row">
                <label>Latitude
                  <input required type="number" step="any" value={reportForm.latitude} onChange={(e) => setReportForm({ ...reportForm, latitude: e.target.value })} placeholder="12.9141" />
                </label>
                <label>Longitude
                  <input required type="number" step="any" value={reportForm.longitude} onChange={(e) => setReportForm({ ...reportForm, longitude: e.target.value })} placeholder="74.8560" />
                </label>
              </div>

              <button className="btn btn-primary" disabled={loading}>{loading ? "Submitting..." : "Submit bin report →"}</button>
              {!user && <p className="small-note">Please log in to submit a report.</p>}
            </form>
          </section>
        )}

        {page === "dashboard" && (
          <section className="page-section">
            <PageHeading eyebrow="YOUR ECOSORT SPACE" title={`Hello, ${user?.name || "there"}!`} text="Here's an overview of your waste management activity." />

            {!user ? (
              <div className="panel empty-state"><h3>Log in to view your dashboard</h3><button className="btn btn-primary" onClick={() => navigate("auth")}>Log in</button></div>
            ) : (
              <>
                <div className="dashboard-stats">
                  <StatCard label="Total scans" value={history.length} icon="📷" />
                  <StatCard label="Bin reports" value={reports.length} icon="📍" />
                  <StatCard label="Resolved reports" value={reports.filter((r) => r.status === "Resolved").length} icon="✅" />
                </div>

                <div className="panel table-panel">
                  <div className="panel-heading"><div><h3>Your scan history</h3><p className="muted">Your recent AI waste classifications.</p></div><button className="btn btn-outline btn-small" onClick={loadDashboard}>Refresh</button></div>
                  {history.length ? (
                    <div className="table-wrap"><table><thead><tr><th>Waste category</th><th>Confidence</th><th>Date</th></tr></thead><tbody>
                      {history.map((item, index) => <tr key={item.id || index}><td>{item.waste_category || item.category || "—"}</td><td>{item.confidence != null ? `${Math.round(item.confidence * 100)}%` : "—"}</td><td>{item.scanned_at ? new Date(item.scanned_at).toLocaleDateString() : "—"}</td></tr>)}
                    </tbody></table></div>
                  ) : <p className="empty-message">No scans yet. Try the AI scanner to get started.</p>}
                </div>

                <div className="panel table-panel">
                  <div className="panel-heading"><div><h3>Your bin reports</h3><p className="muted">Updates on the issues you've submitted.</p></div><button className="btn btn-primary btn-small" onClick={() => navigate("report")}>New report</button></div>
                  {reports.length ? (
                    <div className="table-wrap"><table><thead><tr><th>Description</th><th>Status</th><th>Date</th></tr></thead><tbody>
                      {reports.map((item, index) => <tr key={item.id || index}><td>{item.description || "Bin report"}</td><td><Status value={item.status} /></td><td>{item.created_at ? new Date(item.created_at).toLocaleDateString() : "—"}</td></tr>)}
                    </tbody></table></div>
                  ) : <p className="empty-message">You haven't submitted any bin reports yet.</p>}
                </div>
              </>
            )}
          </section>
        )}

        {page === "admin" && (
          <section className="page-section">
            <PageHeading eyebrow="ECOSORT ADMINISTRATION" title="Admin dashboard" text="Review public-bin reports and manage their status." />

            {!isAdmin ? (
              <div className="panel empty-state"><h3>Administrator access required</h3><p>Please log in using an administrator account.</p><button className="btn btn-primary" onClick={() => navigate("auth")}>Log in</button></div>
            ) : (
              <>
                <div className="dashboard-stats">
                  <StatCard label="Total reports" value={stats?.total_reports ?? reports.length} icon="📋" />
                  <StatCard label="Pending" value={stats?.pending_reports ?? reports.filter((r) => r.status === "Pending").length} icon="⏳" />
                  <StatCard label="Resolved" value={stats?.resolved_reports ?? reports.filter((r) => r.status === "Resolved").length} icon="✅" />
                </div>

                <div className="panel table-panel">
                  <div className="panel-heading"><div><h3>Public-bin reports</h3><p className="muted">Review submissions and update their status.</p></div><button className="btn btn-outline btn-small" onClick={loadAdmin}>Refresh</button></div>
                  {reports.length ? (
                    <div className="table-wrap"><table><thead><tr><th>Report</th><th>Location</th><th>Status</th><th>Update status</th></tr></thead><tbody>
                      {reports.map((item) => <tr key={item.id}>
                        <td><strong>#{item.id}</strong><br /><span className="muted">{item.description || "No description"}</span></td>
                        <td>{item.latitude ?? "—"}, {item.longitude ?? "—"}</td>
                        <td><Status value={item.status} /></td>
                        <td><select value={item.status} onChange={(e) => updateStatus(item.id, e.target.value)}>
                          <option>Pending</option><option>Verified</option><option>Rejected</option><option>Resolved</option>
                        </select></td>
                      </tr>)}
                    </tbody></table></div>
                  ) : <p className="empty-message">There are no reports to display.</p>}
                </div>
              </>
            )}
          </section>
        )}
      </main>

      <footer className="footer">
        <button className="brand footer-brand" onClick={() => navigate("home")}>♻ Eco<span>Sort</span></button>
        <p>Making waste management smarter, one step at a time.</p>
        <span>© 2026 EcoSort. Built for a greener tomorrow.</span>
      </footer>
    </div>
  );
}

function Feature({ icon, number, title, text, onClick }) {
  return (
    <button className="feature-card" onClick={onClick}>
      <div className="feature-top"><span>{icon}</span><small>{number}</small></div>
      <h3>{title}</h3>
      <p>{text}</p>
      <strong className="feature-link">Explore feature →</strong>
    </button>
  );
}

function PageHeading({ eyebrow, title, text }) {
  return (
    <div className="page-heading">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{text}</p>
    </div>
  );
}

function StatCard({ label, value, icon }) {
  return (
    <div className="stat-card">
      <span>{icon}</span>
      <div><strong>{value}</strong><p>{label}</p></div>
    </div>
  );
}

function Status({ value }) {
  const status = (value || "Pending").toLowerCase();
  return <span className={`status status-${status}`}>{value || "Pending"}</span>;
}

export default App;

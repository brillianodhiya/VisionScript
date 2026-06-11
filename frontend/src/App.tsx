import { useEffect, useState } from "react";
import { TrendDashboard } from "./components/TrendDashboard";
import { StoryboardGrid } from "./components/StoryboardGrid";
import { IdeationChat } from "./components/IdeationChat";

function App() {
  const [workspaceId, setWorkspaceId] = useState<string>("");
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"dashboard" | "editor" | "settings" | "ideation">("dashboard");

  // Settings State
  const [openaiKey, setOpenaiKey] = useState("");
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState("");
  const [selectedModel, setSelectedModel] = useState<string>("gpt-4o-mini");
  const [availableModels, setAvailableModels] = useState<string[]>(["gpt-4o", "gpt-4o-mini", "gpt-3.5-turbo", "deepseek-chat"]);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testMessage, setTestMessage] = useState<string | null>(null);

  const [firecrawlKey, setFirecrawlKey] = useState("");
  const [firecrawlBaseUrl, setFirecrawlBaseUrl] = useState("");
  const [selectedScraperModel, setSelectedScraperModel] = useState<string>("tavily");
  const [firecrawlModels, setFirecrawlModels] = useState<string[]>(["tavily", "firecrawl", "exa", "brave"]);
  const [testingScraperConnection, setTestingScraperConnection] = useState(false);
  const [scraperTestMessage, setScraperTestMessage] = useState<string | null>(null);
  const [scraperMode, setScraperMode] = useState<"search" | "fetch">("search");
  const [scraperFetchUrl, setScraperFetchUrl] = useState<string>("https://github.com/trending");


  const [stabilityKey, setStabilityKey] = useState("");
  const [stabilityBaseUrl, setStabilityBaseUrl] = useState("");
  const [selectedSketcherModel, setSelectedSketcherModel] = useState<string>("nb/nanobanana-flash");
  const [sketcherModels, setSketcherModels] = useState<string[]>(["nb/nanobanana-flash", "stability-ai", "dall-e-3"]);
  const [testingSketcherConnection, setTestingSketcherConnection] = useState(false);
  const [sketcherTestMessage, setSketcherTestMessage] = useState<string | null>(null);


  const [savedKeys, setSavedKeys] = useState<{ providerName: string; baseUrl: string | null }[]>([]);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const apiHost = "http://localhost:3001";

  // Fetch or create default workspace on mount
  useEffect(() => {
    const fetchWorkspace = async () => {
      try {
        const res = await fetch(`${apiHost}/api/v1/workspaces`);
        const data = await res.json();
        if (data.success && data.data.length > 0) {
          const wsId = data.data[0].id;
          setWorkspaceId(wsId);
          fetchKeysStatus(wsId);
        }
      } catch (err) {
        console.error("Gagal memuat workspace:", err);
      }
    };
    fetchWorkspace();
  }, []);

  const fetchKeysStatus = async (wsId: string) => {
    try {
      const res = await fetch(`${apiHost}/api/v1/workspaces/${wsId}/keys`);
      const data = await res.json();
      if (data.success) {
        setSavedKeys(data.data);
        
        // Pre-populate Base URLs and selected model from database if existing
        const openaiConf = data.data.find((k: any) => k.providerName === "openai");
        if (openaiConf?.baseUrl) setOpenaiBaseUrl(openaiConf.baseUrl);
        if (openaiConf?.selectedModel) {
          setSelectedModel(openaiConf.selectedModel);
          setAvailableModels((prev) => prev.includes(openaiConf.selectedModel) ? prev : [...prev, openaiConf.selectedModel]);
        }

        const firecrawlConf = data.data.find((k: any) => k.providerName === "firecrawl");
        if (firecrawlConf?.baseUrl) setFirecrawlBaseUrl(firecrawlConf.baseUrl);
        if (firecrawlConf?.selectedModel) {
          const rawModel = firecrawlConf.selectedModel;
          if (rawModel.trim().startsWith("{")) {
            try {
              const parsed = JSON.parse(rawModel);
              setSelectedScraperModel(parsed.model || "tavily");
              setScraperMode(parsed.mode || "search");
              if (parsed.url) setScraperFetchUrl(parsed.url);
              setFirecrawlModels((prev) => prev.includes(parsed.model) ? prev : [...prev, parsed.model]);
            } catch {
              setSelectedScraperModel(rawModel);
            }
          } else {
            setSelectedScraperModel(rawModel);
            // Auto detect
            if (
              rawModel.toLowerCase().includes("firecrawl") ||
              rawModel.toLowerCase().includes("jina") ||
              rawModel.toLowerCase().includes("fetch") ||
              rawModel.toLowerCase().includes("reader")
            ) {
              setScraperMode("fetch");
            } else {
              setScraperMode("search");
            }
            setFirecrawlModels((prev) => prev.includes(rawModel) ? prev : [...prev, rawModel]);
          }
        }

        const stabilityConf = data.data.find((k: any) => k.providerName === "stability");
        if (stabilityConf?.baseUrl) setStabilityBaseUrl(stabilityConf.baseUrl);
        if (stabilityConf?.selectedModel) {
          setSelectedSketcherModel(stabilityConf.selectedModel);
          setSketcherModels((prev) => prev.includes(stabilityConf.selectedModel) ? prev : [...prev, stabilityConf.selectedModel]);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleTestConnection = async (providerName: string, apiKey: string, baseUrl: string) => {
    if (!apiKey.trim()) {
      alert("Masukkan Kunci API terlebih dahulu untuk menguji koneksi.");
      return;
    }
    setTestingConnection(true);
    setTestMessage(null);
    try {
      const res = await fetch(`${apiHost}/api/v1/workspaces/${workspaceId}/keys/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerName, apiKey, baseUrl: baseUrl || null }),
      });
      const data = await res.json();
      if (data.success && data.models) {
        setAvailableModels(data.models);
        if (data.models.length > 0 && !data.models.includes(selectedModel)) {
          setSelectedModel(data.models[0]);
        }
        setTestMessage("Koneksi sukses! Model berhasil dimuat.");
      } else {
        setTestMessage(`Koneksi Gagal: ${data.error}`);
      }
    } catch (err: any) {
      console.error(err);
      setTestMessage(`Kesalahan jaringan: ${err.message}`);
    } finally {
      setTestingConnection(false);
    }
  };

  const handleTestScraperConnection = async (providerName: string, apiKey: string, baseUrl: string) => {
    if (!apiKey.trim()) {
      alert("Masukkan Kunci API terlebih dahulu untuk menguji koneksi.");
      return;
    }
    setTestingScraperConnection(true);
    setScraperTestMessage(null);
    try {
      const res = await fetch(`${apiHost}/api/v1/workspaces/${workspaceId}/keys/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerName, apiKey, baseUrl: baseUrl || null }),
      });
      const data = await res.json();
      if (data.success && data.models) {
        setFirecrawlModels(data.models);
        if (data.models.length > 0 && !data.models.includes(selectedScraperModel)) {
          setSelectedScraperModel(data.models[0]);
        }
        setScraperTestMessage("Koneksi sukses! Model scraper berhasil dimuat.");
      } else {
        setScraperTestMessage(`Koneksi Gagal: ${data.error}`);
      }
    } catch (err: any) {
      console.error(err);
      setScraperTestMessage(`Kesalahan jaringan: ${err.message}`);
    } finally {
      setTestingScraperConnection(false);
    }
  };

  const handleTestSketcherConnection = async (providerName: string, apiKey: string, baseUrl: string) => {
    if (!apiKey.trim()) {
      alert("Masukkan Kunci API terlebih dahulu untuk menguji koneksi.");
      return;
    }
    setTestingSketcherConnection(true);
    setSketcherTestMessage(null);
    try {
      const res = await fetch(`${apiHost}/api/v1/workspaces/${workspaceId}/keys/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerName, apiKey, baseUrl: baseUrl || null }),
      });
      const data = await res.json();
      if (data.success && data.models) {
        setSketcherModels(data.models);
        if (data.models.length > 0 && !data.models.includes(selectedSketcherModel)) {
          setSelectedSketcherModel(data.models[0]);
        }
        setSketcherTestMessage("Koneksi sukses! Model sketcher berhasil dimuat.");
      } else {
        setSketcherTestMessage(`Koneksi Gagal: ${data.error}`);
      }
    } catch (err: any) {
      console.error(err);
      setSketcherTestMessage(`Kesalahan jaringan: ${err.message}`);
    } finally {
      setTestingSketcherConnection(false);
    }
  };

  const handleSelectProject = async (id: string) => {
    setActiveProjectId(id);
    try {
      const res = await fetch(`${apiHost}/api/v1/projects/${id}`);
      const data = await res.json();
      if (data.success && data.data) {
        if (data.data.status === "ideation") {
          setActiveTab("ideation");
        } else {
          setActiveTab("editor");
        }
      } else {
        setActiveTab("editor");
      }
    } catch (err) {
      console.error(err);
      setActiveTab("editor");
    }
  };

  const handleSaveKey = async (providerName: string, apiKey: string, baseUrl: string) => {
    setSaveMessage(null);
    try {
      const res = await fetch(`${apiHost}/api/v1/workspaces/${workspaceId}/keys`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerName,
          apiKey: apiKey || undefined,
          baseUrl: baseUrl || null,
          selectedModel:
            providerName === "openai"
              ? selectedModel
              : providerName === "firecrawl"
              ? JSON.stringify({ mode: scraperMode, model: selectedScraperModel, url: scraperFetchUrl })
              : providerName === "stability"
              ? selectedSketcherModel
              : null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSaveMessage(`Konfigurasi API ${providerName.toUpperCase()} berhasil disimpan!`);
        fetchKeysStatus(workspaceId);
        if (providerName === "openai") setOpenaiKey("");
        if (providerName === "firecrawl") setFirecrawlKey("");
        if (providerName === "stability") setStabilityKey("");
      } else {
        alert(data.error || "Gagal menyimpan konfigurasi API.");
      }
    } catch (err) {
      console.error(err);
      alert("Kesalahan jaringan.");
    }
  };

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="logo-container">
          <div
            style={{
              width: "16px",
              height: "16px",
              borderRadius: "50%",
              background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-pink))",
              boxShadow: "0 0 10px var(--accent-cyan)",
            }}
          />
          <h1 className="logo-text">VisionScript AI</h1>
          <span style={{ fontSize: "11px", color: "var(--text-secondary)", background: "var(--border-subtle)", padding: "2px 6px", borderRadius: "4px", marginLeft: "4px" }}>
            Local-First
          </span>
        </div>

        {/* Navigation */}
        <div style={{ display: "flex", gap: "12px" }}>
          <button
            className={`btn ${activeTab === "dashboard" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => {
              setActiveTab("dashboard");
              setActiveProjectId(null);
            }}
            style={{ padding: "8px 16px", fontSize: "13px" }}
          >
            Dashboard
          </button>
          
          {activeProjectId && (
            <button
              className={`btn ${activeTab === "editor" || activeTab === "ideation" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => handleSelectProject(activeProjectId)}
              style={{ padding: "8px 16px", fontSize: "13px" }}
            >
              {activeTab === "ideation" ? "Ideation Chat" : "Storyboard Editor"}
            </button>
          )}

          <button
            className={`btn ${activeTab === "settings" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setActiveTab("settings")}
            style={{ padding: "8px 16px", fontSize: "13px" }}
          >
            API Settings (BYOK)
          </button>
        </div>
      </header>

      {/* Main Panel */}
      <main className="content-area">
        {activeTab === "dashboard" && workspaceId && (
          <TrendDashboard
            workspaceId={workspaceId}
            onSelectProject={(id) => handleSelectProject(id)}
          />
        )}

        {activeTab === "editor" && activeProjectId && (
          <StoryboardGrid
            projectId={activeProjectId}
            onBack={() => {
              setActiveTab("dashboard");
              setActiveProjectId(null);
            }}
            onReset={() => {
              setActiveTab("ideation");
            }}
          />
        )}

        {activeTab === "ideation" && activeProjectId && (
          <IdeationChat
            projectId={activeProjectId}
            onBack={() => {
              setActiveTab("dashboard");
              setActiveProjectId(null);
            }}
            onStoryboardCompiled={() => {
              setActiveTab("editor");
            }}
          />
        )}

        {activeTab === "settings" && (
          <div style={{ maxWidth: "600px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "24px" }}>
            <div>
              <h2 style={{ fontFamily: "var(--font-outfit)", fontSize: "28px", fontWeight: 700 }}>
                Pengaturan Kunci API (BYOK)
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "14px" }}>
                Gunakan API key Anda sendiri untuk menggunakan model premium secara mandiri.
              </p>
            </div>

            {saveMessage && (
              <div style={{ padding: "12px", background: "rgba(0,240,255,0.1)", border: "1px solid rgba(0,240,255,0.3)", borderRadius: "8px", color: "var(--accent-cyan)", fontSize: "14px" }}>
                {saveMessage}
              </div>
            )}

            <div className="glass-panel" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
               {/* OpenAI Key */}
              <div style={{ borderBottom: "1px solid var(--border-subtle)", paddingBottom: "16px" }}>
                <div style={{ display: "flex", justifySelf: "stretch", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", width: "100%" }}>
                  <label style={{ fontSize: "14px", fontWeight: 600 }}>P2: LLM Orchestrator (OpenAI / DeepSeek / 9Router)</label>
                  <span style={{ fontSize: "11px", color: savedKeys.some((k) => k.providerName === "openai") ? "var(--accent-cyan)" : "var(--accent-pink)", fontWeight: 600 }}>
                    {savedKeys.some((k) => k.providerName === "openai") ? "● Tersimpan" : "○ Kosong (Menggunakan Mock)"}
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <div style={{ display: "flex", gap: "12px" }}>
                    <div style={{ flex: 1 }}>
                      <input
                        type="password"
                        placeholder="Kunci API (sk-...)"
                        value={openaiKey}
                        onChange={(e) => setOpenaiKey(e.target.value)}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <input
                        type="text"
                        placeholder="Base URL (e.g. http://localhost:8080/v1)"
                        value={openaiBaseUrl}
                        onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "12px", alignItems: "center", marginTop: "4px" }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: "11px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>Pilih Model LLM:</label>
                      <select
                        value={selectedModel}
                        onChange={(e) => setSelectedModel(e.target.value)}
                        style={{ width: "100%" }}
                      >
                        {availableModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={{ alignSelf: "flex-end" }}>
                      <button
                        className="btn btn-secondary"
                        disabled={testingConnection}
                        onClick={() => handleTestConnection("openai", openaiKey, openaiBaseUrl)}
                        style={{ padding: "12px 16px" }}
                      >
                        {testingConnection ? "Menguji..." : "Test & Muat Model"}
                      </button>
                    </div>
                  </div>

                  {testMessage && (
                    <div
                      style={{
                        fontSize: "12px",
                        color: testMessage.toLowerCase().includes("sukses") ? "var(--accent-cyan)" : "var(--accent-pink)",
                        marginTop: "4px",
                        fontWeight: 500,
                      }}
                    >
                      {testMessage}
                    </div>
                  )}

                  <button
                    className="btn btn-secondary"
                    onClick={() => handleSaveKey("openai", openaiKey, openaiBaseUrl)}
                    style={{ alignSelf: "flex-end", marginTop: "4px" }}
                  >
                    Simpan Konfigurasi OpenAI
                  </button>
                </div>
              </div>

              {/* Firecrawl Key */}
              <div style={{ borderBottom: "1px solid var(--border-subtle)", paddingBottom: "16px" }}>
                <div style={{ display: "flex", justifySelf: "stretch", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", width: "100%" }}>
                  <label style={{ fontSize: "14px", fontWeight: 600 }}>P1: Trend Scraper (Firecrawl / Exa / 9Router Search)</label>
                  <span style={{ fontSize: "11px", color: savedKeys.some((k) => k.providerName === "firecrawl") || savedKeys.some((k) => k.providerName === "openai" && k.baseUrl?.includes("localhost")) ? "var(--accent-cyan)" : "var(--accent-pink)", fontWeight: 600 }}>
                    {savedKeys.some((k) => k.providerName === "firecrawl") ? "● Tersimpan" : savedKeys.some((k) => k.providerName === "openai" && k.baseUrl?.includes("localhost")) ? "● Menggunakan 9Router P2" : "○ Kosong (Menggunakan Mock)"}
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <div style={{ display: "flex", gap: "12px" }}>
                    <div style={{ flex: 1 }}>
                      <input
                        type="password"
                        placeholder="Kunci API (fc-...)"
                        value={firecrawlKey}
                        onChange={(e) => setFirecrawlKey(e.target.value)}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <input
                        type="text"
                        placeholder="Base URL (e.g. http://localhost:20128/v1)"
                        value={firecrawlBaseUrl}
                        onChange={(e) => setFirecrawlBaseUrl(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "12px", marginTop: "4px" }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: "11px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>Tipe Scraper:</label>
                      <select
                        value={scraperMode}
                        onChange={(e) => setScraperMode(e.target.value as "search" | "fetch")}
                        style={{ width: "100%" }}
                      >
                        <option value="search">Web Search (Query-based / search)</option>
                        <option value="fetch">Web Fetch (URL Scraper / fetch)</option>
                      </select>
                    </div>
                    {scraperMode === "fetch" && (
                      <div style={{ flex: 1 }}>
                        <label style={{ fontSize: "11px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>URL untuk di-Scrape:</label>
                        <input
                          type="text"
                          placeholder="e.g. https://github.com/trending"
                          value={scraperFetchUrl}
                          onChange={(e) => setScraperFetchUrl(e.target.value)}
                          style={{ width: "100%", padding: "10px", borderRadius: "8px" }}
                        />
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: "12px", alignItems: "center", marginTop: "4px" }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: "11px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>Pilih Provider/Model Scraper:</label>
                      <select
                        value={selectedScraperModel}
                        onChange={(e) => setSelectedScraperModel(e.target.value)}
                        style={{ width: "100%" }}
                      >
                        {firecrawlModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={{ alignSelf: "flex-end" }}>
                      <button
                        className="btn btn-secondary"
                        disabled={testingScraperConnection}
                        onClick={() => handleTestScraperConnection("firecrawl", firecrawlKey, firecrawlBaseUrl)}
                        style={{ padding: "12px 16px" }}
                      >
                        {testingScraperConnection ? "Menguji..." : "Test & Muat Model"}
                      </button>
                    </div>
                  </div>

                  {scraperTestMessage && (
                    <div
                      style={{
                        fontSize: "12px",
                        color: scraperTestMessage.toLowerCase().includes("sukses") ? "var(--accent-cyan)" : "var(--accent-pink)",
                        marginTop: "4px",
                        fontWeight: 500,
                      }}
                    >
                      {scraperTestMessage}
                    </div>
                  )}

                  <button
                    className="btn btn-secondary"
                    onClick={() => handleSaveKey("firecrawl", firecrawlKey, firecrawlBaseUrl)}
                    style={{ alignSelf: "flex-end", marginTop: "4px" }}
                  >
                    Simpan Konfigurasi Firecrawl
                  </button>
                </div>
              </div>

              {/* Stability Key */}
              <div>
                <div style={{ display: "flex", justifySelf: "stretch", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", width: "100%" }}>
                  <label style={{ fontSize: "14px", fontWeight: 600 }}>P3: Sketcher (Stability AI / Dall-E / 9Router Image)</label>
                  <span style={{ fontSize: "11px", color: savedKeys.some((k) => k.providerName === "stability") ? "var(--accent-cyan)" : "var(--accent-pink)", fontWeight: 600 }}>
                    {savedKeys.some((k) => k.providerName === "stability") ? "● Tersimpan" : "○ Kosong (Menggunakan Mock)"}
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <div style={{ display: "flex", gap: "12px" }}>
                    <div style={{ flex: 1 }}>
                      <input
                        type="password"
                        placeholder="Kunci API (sk-...)"
                        value={stabilityKey}
                        onChange={(e) => setStabilityKey(e.target.value)}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <input
                        type="text"
                        placeholder="Base URL (e.g. http://localhost:20128/v1)"
                        value={stabilityBaseUrl}
                        onChange={(e) => setStabilityBaseUrl(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "12px", alignItems: "center", marginTop: "4px" }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: "11px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>Pilih Model Gambar/Sketcher:</label>
                      <select
                        value={selectedSketcherModel}
                        onChange={(e) => setSelectedSketcherModel(e.target.value)}
                        style={{ width: "100%" }}
                      >
                        {sketcherModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={{ alignSelf: "flex-end" }}>
                      <button
                        className="btn btn-secondary"
                        disabled={testingSketcherConnection}
                        onClick={() => handleTestSketcherConnection("stability", stabilityKey, stabilityBaseUrl)}
                        style={{ padding: "12px 16px" }}
                      >
                        {testingSketcherConnection ? "Menguji..." : "Test & Muat Model"}
                      </button>
                    </div>
                  </div>

                  {sketcherTestMessage && (
                    <div
                      style={{
                        fontSize: "12px",
                        color: sketcherTestMessage.toLowerCase().includes("sukses") ? "var(--accent-cyan)" : "var(--accent-pink)",
                        marginTop: "4px",
                        fontWeight: 500,
                      }}
                    >
                      {sketcherTestMessage}
                    </div>
                  )}

                  <button
                    className="btn btn-secondary"
                    onClick={() => handleSaveKey("stability", stabilityKey, stabilityBaseUrl)}
                    style={{ alignSelf: "flex-end", marginTop: "4px" }}
                  >
                    Simpan Konfigurasi Stability
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;

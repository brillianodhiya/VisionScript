import React, { useEffect, useState } from "react";

interface TrendTopic {
  id: string;
  title: string;
  source: string;
  description: string;
  score: number;
}

interface Project {
  id: string;
  title: string;
  description: string | null;
  visualStyle: string;
  targetDuration: number;
  status: string;
  aspectRatio?: string;
}

interface TrendDashboardProps {
  workspaceId: string;
  onSelectProject: (projectId: string) => void;
}

const formatDuration = (totalSeconds: number) => {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  if (m > 0) {
    return `${m}m ${s}s`;
  }
  return `${s}s`;
};

export const TrendDashboard: React.FC<TrendDashboardProps> = ({
  workspaceId,
  onSelectProject,
}) => {
  const [trends, setTrends] = useState<TrendTopic[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [customPrompt, setCustomPrompt] = useState("");
  const [durationMin, setDurationMin] = useState(1); // default 1 min
  const [durationSec, setDurationSec] = useState(0); // default 0 sec
  const [visualStyle, setVisualStyle] = useState("minimalist");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [language, setLanguage] = useState("id"); // default Indonesia
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apiHost = "http://localhost:3001";

  // Fetch trends and projects on mount
  useEffect(() => {
    if (!workspaceId) return;

    const fetchData = async () => {
      try {
        const trendRes = await fetch(`${apiHost}/api/v1/trends?workspaceId=${workspaceId}`);
        const trendData = await trendRes.json();
        if (trendData.success) {
          setTrends(trendData.data);
        }

        const projectRes = await fetch(`${apiHost}/api/v1/projects?workspaceId=${workspaceId}`);
        const projectData = await projectRes.json();
        if (projectData.success) {
          setProjects(projectData.data);
        }
      } catch (err) {
        console.error("Error fetching dashboard data:", err);
        setError("Gagal terhubung dengan server backend API.");
      }
    };

    fetchData();
  }, [workspaceId]);

  const handleCreateProject = async (title: string, promptText: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiHost}/api/v1/projects/ideation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          title,
          prompt: promptText,
          durationSeconds: durationMin * 60 + durationSec,
          visualStyle,
          aspectRatio,
          language,
        }),
      });

      const data = await res.json();
      if (data.success) {
        onSelectProject(data.data.id);
      } else {
        setError(data.error || "Gagal memulai ideasi proyek.");
      }
    } catch (err) {
      console.error(err);
      setError("Kesalahan jaringan saat menghubungi backend.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="trend-dashboard-layout" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Title */}
      <div>
        <h2 style={{ fontFamily: "var(--font-outfit)", fontSize: "28px", fontWeight: 700 }}>
          Riset & Ideasi Konten
        </h2>
        <p style={{ color: "var(--text-secondary)", fontSize: "14px" }}>
          Pilih tren terhangat hari ini atau buat storyboard video kustom Anda sendiri.
        </p>
      </div>

      {error && (
        <div style={{ padding: "12px", background: "rgba(255,0,0,0.1)", border: "1px solid rgba(255,0,0,0.3)", borderRadius: "8px", color: "var(--accent-pink)", fontSize: "14px" }}>
          {error}
        </div>
      )}

      {/* Main Grid: Create vs Existing */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 350px", gap: "24px" }}>
        
        {/* Left Side: Create */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Custom Storyboard Card */}
          <div className="glass-panel" style={{ padding: "20px" }}>
            <h3 style={{ fontSize: "16px", marginBottom: "12px", fontFamily: "var(--font-outfit)" }}>
              Buat Storyboard Kustom
            </h3>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Tulis ide/eksperimen koding Anda:
                </label>
                <textarea
                  placeholder="Misalnya: Buat asisten AI lokal dengan Ollama dan Python..."
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  style={{ minHeight: "80px", resize: "vertical" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                    Durasi Video:
                  </label>
                  <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                    <input
                      type="number"
                      min="0"
                      value={durationMin}
                      onChange={(e) => setDurationMin(Math.max(0, Number(e.target.value)))}
                      style={{ padding: "10px 8px", textAlign: "center" }}
                      placeholder="Min"
                    />
                    <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>m</span>
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={durationSec}
                      onChange={(e) => setDurationSec(Math.max(0, Math.min(59, Number(e.target.value))))}
                      style={{ padding: "10px 8px", textAlign: "center" }}
                      placeholder="Sec"
                    />
                    <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>s</span>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                    Format Video:
                  </label>
                  <select
                    value={aspectRatio}
                    onChange={(e) => {
                      const newRatio = e.target.value;
                      setAspectRatio(newRatio);
                      // Auto-adjust default duration for shorts/tiktok if selected
                      if (newRatio === "9:16") {
                        setDurationMin(0);
                        setDurationSec(30);
                      } else {
                        setDurationMin(1);
                        setDurationSec(0);
                      }
                    }}
                  >
                    <option value="16:9">YouTube / Desktop (16:9)</option>
                    <option value="9:16">Shorts / TikTok / Reels (9:16)</option>
                  </select>
                </div>
                
                <div>
                  <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                    Tema Visual:
                  </label>
                  <select value={visualStyle} onChange={(e) => setVisualStyle(e.target.value)}>
                    <option value="minimalist">Minimalist Dark</option>
                    <option value="cyberpunk">Cyberpunk Neon</option>
                    <option value="retro-pixel">Retro Pixel Art</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                    Bahasa Konten:
                  </label>
                  <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                    <option value="id">Indonesia</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              <button
                className="btn btn-primary"
                disabled={loading || !customPrompt.trim()}
                onClick={() => handleCreateProject(`Proyek: ${customPrompt.slice(0, 20)}...`, customPrompt)}
                style={{ width: "100%", justifyContent: "center" }}
              >
                {loading ? "Memulai Diskusi..." : "Mulai Diskusi Ide (Riset AI)"}
              </button>
            </div>
          </div>

          {/* Top Trends */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <h3 style={{ fontSize: "16px", fontFamily: "var(--font-outfit)", margin: 0 }}>
                Tren Teknologi Terhangat (P1 Scraper)
              </h3>
              <button
                className="btn btn-secondary"
                onClick={async () => {
                  setTrends([]);
                  setError(null);
                  try {
                    const trendRes = await fetch(`${apiHost}/api/v1/trends?workspaceId=${workspaceId}&refresh=true`);
                    const trendData = await trendRes.json();
                    if (trendData.success) {
                      setTrends(trendData.data);
                    } else {
                      setError(trendData.error || "Gagal memuat tren.");
                    }
                  } catch (err) {
                    console.error(err);
                    setError("Gagal menghubungi server untuk memuat ulang tren.");
                  }
                }}
                style={{ padding: "6px 12px", fontSize: "12px" }}
              >
                Refresh Tren
              </button>
            </div>
            
            <div className="trend-list">
              {trends.map((trend) => (
                <div
                  key={trend.id}
                  className="trend-item"
                  onClick={() => {
                    setCustomPrompt(`Eksperimen koding mengenai ${trend.title}`);
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className="trend-source">{trend.source}</span>
                    <span style={{ fontSize: "11px", color: "var(--accent-pink)", fontWeight: "bold" }}>
                      ★ {trend.score}% Score
                    </span>
                  </div>
                  <div className="trend-title">{trend.title}</div>
                  <div className="trend-desc">{trend.description}</div>
                </div>
              ))}
              {trends.length === 0 && (
                <p style={{ color: "var(--text-secondary)", fontSize: "13px" }}>Memuat tren...</p>
              )}
            </div>
          </div>
        </div>

        {/* Right Side: Existing Projects */}
        <div className="glass-panel" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
          <h3 style={{ fontSize: "16px", fontFamily: "var(--font-outfit)", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "8px" }}>
            Proyek Aktif
          </h3>
          
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", overflowY: "auto", maxHeight: "450px" }}>
            {projects.map((proj) => (
              <div
                key={proj.id}
                onClick={() => onSelectProject(proj.id)}
                style={{
                  padding: "12px",
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "8px",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "var(--accent-cyan)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "var(--border-subtle)";
                }}
              >
                <div style={{ fontSize: "14px", fontWeight: "600", color: "var(--text-primary)" }}>
                  {proj.title}
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "4px", display: "flex", justifyContent: "space-between" }}>
                  <span>{formatDuration(proj.targetDuration)} • {proj.aspectRatio || "16:9"} • {proj.visualStyle}</span>
                  <span style={{ color: "var(--accent-cyan)", textTransform: "capitalize" }}>{proj.status}</span>
                </div>
              </div>
            ))}

            {projects.length === 0 && (
              <p style={{ color: "var(--text-secondary)", fontSize: "13px", textAlign: "center", padding: "20px 0" }}>
                Belum ada proyek aktif.
              </p>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

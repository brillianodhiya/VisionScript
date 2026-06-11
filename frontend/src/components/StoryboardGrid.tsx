import React, { useEffect, useState } from "react";

interface StoryboardPanel {
  id: string;
  sequenceNumber: number;
  estimatedStartTime: number;
  estimatedEndTime: number;
  actualStartTime: number | null;
  actualEndTime: number | null;
  promptInstruction: string;
  narrationScript: string | null;
  codeSnippet: string | null;
  codeLanguage: string | null;
  sketchPlaceholderUrl: string | null;
  userUploadedVideoUrl: string | null;
  aiGeneratedVideoUrl: string | null;
  activeAssetType: "sketch" | "user_video" | "ai_video" | "code_preview";
  status: string;
}

interface Project {
  id: string;
  title: string;
  description: string | null;
  targetDuration: number;
  visualStyle: string;
  status: string;
  panels: StoryboardPanel[];
}

interface StoryboardGridProps {
  projectId: string;
  onBack: () => void;
  onReset: () => void;
}

export const StoryboardGrid: React.FC<StoryboardGridProps> = ({ projectId, onBack, onReset }) => {
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploadingPanelId, setUploadingPanelId] = useState<string | null>(null);
  const [codePanelId, setCodePanelId] = useState<string | null>(null);
  const [codeText, setCodeText] = useState("");
  const [codeLang, setCodeLang] = useState("javascript");
  const [dragOverPanelId, setDragOverPanelId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const apiHost = "http://localhost:3001";

  const fetchProject = async () => {
    try {
      const res = await fetch(`${apiHost}/api/v1/projects/${projectId}`);
      const data = await res.json();
      if (data.success) {
        setProject(data.data);
      } else {
        setError(data.error || "Gagal memuat detail proyek.");
      }
    } catch (err) {
      console.error(err);
      setError("Kesalahan koneksi saat memuat data proyek.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProject();
  }, [projectId]);

  // Drag and Drop handlers
  const handleDragOver = (e: React.DragEvent, panelId: string) => {
    e.preventDefault();
    setDragOverPanelId(panelId);
  };

  const handleDragLeave = () => {
    setDragOverPanelId(null);
  };

  const handleDrop = async (e: React.DragEvent, panelId: string) => {
    e.preventDefault();
    setDragOverPanelId(null);

    const files = e.dataTransfer.files;
    if (files.length === 0) return;

    const file = files[0];
    if (!file.type.startsWith("video/")) {
      alert("Hanya berkas video yang diperbolehkan!");
      return;
    }

    // Prepare upload
    setUploadingPanelId(panelId);
    setError(null);
    const formData = new FormData();
    formData.append("file", file);

    try {
      // Prompt/estimate the duration of the dropped video (e.g. 12 seconds)
      // For testing, we can let user mock it or let it fall back in backend.
      const durationQueryParam = 12; // simulated actual duration
      const uploadRes = await fetch(
        `${apiHost}/api/v1/panels/${panelId}/upload?duration=${durationQueryParam}`,
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await uploadRes.json();
      if (data.success) {
        // Refresh project data to sync the shifted timeline!
        await fetchProject();
      } else {
        setError(data.error || "Gagal mengunggah video.");
      }
    } catch (err) {
      console.error(err);
      setError("Terjadi kesalahan jaringan saat mengunggah video.");
    } finally {
      setUploadingPanelId(null);
    }
  };

  const handleSaveCode = async (panelId: string) => {
    setError(null);
    try {
      const res = await fetch(`${apiHost}/api/v1/panels/${panelId}/code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codeSnippet: codeText,
          codeLanguage: codeLang,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setCodePanelId(null);
        setCodeText("");
        await fetchProject();
      } else {
        setError(data.error || "Gagal menyimpan kode.");
      }
    } catch (err) {
      console.error(err);
      setError("Kesalahan koneksi saat menyimpan kode.");
    }
  };

  const handleResetProject = () => {
    setShowResetConfirm(true);
  };

  const handleResetProjectExecution = async () => {
    setError(null);
    try {
      const res = await fetch(`${apiHost}/api/v1/projects/${projectId}/reset`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        onReset();
      } else {
        setError(data.error || "Gagal me-reset proyek.");
      }
    } catch (err) {
      console.error(err);
      setError("Kesalahan koneksi saat menghubungi backend.");
    }
  };

  if (loading) {
    return <div style={{ color: "var(--accent-cyan)", fontSize: "16px" }}>Memuat detail storyboard...</div>;
  }

  if (!project) {
    return <div style={{ color: "var(--accent-pink)", fontSize: "16px" }}>Proyek tidak ditemukan.</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ display: "flex", gap: "12px", marginBottom: "12px" }}>
            <button className="btn btn-secondary" onClick={onBack}>
              ← Kembali ke Dashboard
            </button>
            <button className="btn btn-primary" onClick={handleResetProject}>
              🔄 Mulai Ulang Diskusi AI (Regenerasi)
            </button>
          </div>
          <h2 style={{ fontFamily: "var(--font-outfit)", fontSize: "28px", fontWeight: 700 }}>
            {project.title}
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "14px", marginTop: "4px" }}>
            {project.description || "Tidak ada deskripsi."}
          </p>
        </div>

        <div className="glass-panel" style={{ padding: "12px 20px", textAlign: "right" }}>
          <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Gaya Visual: </span>
          <span style={{ fontWeight: 600, color: "var(--accent-cyan)", textTransform: "capitalize" }}>
            {project.visualStyle}
          </span>
          <br />
          <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Total Durasi: </span>
          <span style={{ fontWeight: 600, color: "var(--accent-pink)" }}>
            {(() => {
              const totalSec = project.panels[project.panels.length - 1]?.actualEndTime ?? project.targetDuration;
              const m = Math.floor(totalSec / 60);
              const s = totalSec % 60;
              return m > 0 ? `${m}m ${s}s` : `${s}s`;
            })()}
          </span>
        </div>
      </div>

      {error && (
        <div style={{ padding: "12px", background: "rgba(255,0,0,0.1)", border: "1px solid rgba(255,0,0,0.3)", borderRadius: "8px", color: "var(--accent-pink)", fontSize: "14px" }}>
          {error}
        </div>
      )}

      {/* Grid panels */}
      <div className="storyboard-grid">
        {project.panels.map((panel) => {
          const isUploading = uploadingPanelId === panel.id;
          const isDragOver = dragOverPanelId === panel.id;

          const estStart = panel.estimatedStartTime;
          const estEnd = panel.estimatedEndTime;
          const actStart = panel.actualStartTime ?? estStart;
          const actEnd = panel.actualEndTime ?? estEnd;

          // Render active visual state
          let visualComponent = null;
          if (isUploading) {
            visualComponent = <div style={{ color: "var(--accent-cyan)", fontSize: "13px" }}>Mengunggah Video A-Roll...</div>;
          } else if (panel.activeAssetType === "user_video" && panel.userUploadedVideoUrl) {
            visualComponent = (
              <video
                src={`${apiHost}${panel.userUploadedVideoUrl}`}
                className="visual-video"
                controls
              />
            );
          } else if (panel.activeAssetType === "code_preview" && panel.codeSnippet) {
            visualComponent = (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  background: "#080c10",
                  padding: "12px",
                  display: "flex",
                  flexDirection: "column",
                  fontSize: "10px",
                  fontFamily: "var(--font-mono)",
                  color: "#00f0ff",
                  overflow: "hidden",
                  textAlign: "left",
                }}
              >
                {/* Terminal Header */}
                <div style={{ display: "flex", gap: "6px", marginBottom: "8px", borderBottom: "1px solid #21262d", paddingBottom: "4px" }}>
                  <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#ff5f56" }} />
                  <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#ffbd2e" }} />
                  <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#27c93f" }} />
                  <span style={{ color: "var(--text-secondary)", fontSize: "8px", marginLeft: "auto" }}>
                    {panel.codeLanguage}
                  </span>
                </div>
                <pre style={{ whiteSpace: "pre-wrap" }}>{panel.codeSnippet}</pre>
              </div>
            );
          } else {
            // Default sketch image
            visualComponent = (
              <img
                src={panel.sketchPlaceholderUrl || ""}
                alt="Sketch placeholder"
                className="visual-image"
              />
            );
          }

          return (
            <div
              key={panel.id}
              className={`scene-card ${panel.activeAssetType !== "sketch" ? "ready" : ""}`}
            >
              {/* Header */}
              <div className="card-header">
                <span className="scene-number">SCENE #{panel.sequenceNumber}</span>
                <span className="scene-duration">
                  {actStart}s - {actEnd}s ({actEnd - actStart}s)
                </span>
              </div>

              {/* Visual Frame */}
              <div
                className={`card-visual ${isDragOver ? "dragover" : ""}`}
                onDragOver={(e) => handleDragOver(e, panel.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, panel.id)}
              >
                {visualComponent}
                <div className="drag-overlay">Lepaskan Video A-Roll</div>
              </div>

              {/* Body */}
              <div className="card-body">
                <div className="instruction-text" style={{ fontWeight: 600 }}>{panel.promptInstruction}</div>

                {/* Narration Script */}
                <div style={{ display: "flex", flexDirection: "column", gap: "4px", margin: "10px 0" }}>
                  <label style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600 }}>
                    Skrip Narasi / Suara:
                  </label>
                  <textarea
                    value={panel.narrationScript || ""}
                    placeholder="Tulis skrip suara pengisi di sini..."
                    onChange={async (e) => {
                      const newText = e.target.value;
                      if (!project) return;
                      
                      // Update state locally immediately
                      const updatedPanels = project.panels.map(p => 
                        p.id === panel.id ? { ...p, narrationScript: newText } : p
                      );
                      setProject({ ...project, panels: updatedPanels });
                      
                      // Save to DB in the background
                      try {
                        await fetch(`${apiHost}/api/v1/panels/${panel.id}`, {
                          method: "PUT",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ narrationScript: newText }),
                        });
                      } catch (err) {
                        console.error("Gagal menyimpan skrip secara otomatis:", err);
                      }
                    }}
                    style={{
                      minHeight: "75px",
                      fontSize: "12px",
                      background: "rgba(0,0,0,0.2)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: "4px",
                      padding: "8px",
                      color: "var(--text-primary)",
                      fontFamily: "inherit",
                      resize: "vertical"
                    }}
                  />
                </div>

                {/* File Drop Info */}
                <div style={{ fontSize: "11px", color: "var(--text-secondary)", background: "rgba(255,255,255,0.02)", padding: "6px 10px", borderRadius: "4px", textAlign: "center", border: "1px dashed var(--border-subtle)", marginBottom: "10px" }}>
                  {panel.activeAssetType === "user_video"
                    ? "✓ Video A-Roll Aktif"
                    : panel.activeAssetType === "code_preview"
                    ? "✓ Visualizer Kode Aktif"
                    : "Drag & drop video A-Roll di sini"}
                </div>

                {/* Actions */}
                <div className="card-actions">
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      setCodePanelId(panel.id);
                      setCodeText(panel.codeSnippet || "");
                      setCodeLang(panel.codeLanguage || "javascript");
                    }}
                    style={{ flex: 1, padding: "8px 12px", fontSize: "12px" }}
                  >
                    Insert Code
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Code Editor Modal (Conditional) */}
      {codePanelId && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
          }}
        >
          <div className="glass-panel" style={{ padding: "24px", width: "500px", maxWidth: "90%", display: "flex", flexDirection: "column", gap: "16px" }}>
            <h3 style={{ fontFamily: "var(--font-outfit)", fontSize: "18px" }}>
              Insert Code Snippet (Code Visualizer)
            </h3>
            
            <div>
              <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Bahasa Pemrograman:
              </label>
              <select value={codeLang} onChange={(e) => setCodeLang(e.target.value)}>
                <option value="javascript">JavaScript</option>
                <option value="typescript">TypeScript</option>
                <option value="rust">Rust</option>
                <option value="python">Python</option>
                <option value="html">HTML / CSS</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Tempel Kode:
              </label>
              <textarea
                placeholder="// Tulis kode di sini..."
                value={codeText}
                onChange={(e) => setCodeText(e.target.value)}
                style={{ minHeight: "150px", fontFamily: "var(--font-mono)", fontSize: "12px" }}
              />
            </div>

            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
              <button className="btn btn-secondary" onClick={() => setCodePanelId(null)}>
                Batal
              </button>
              <button className="btn btn-primary" onClick={() => handleSaveCode(codePanelId)}>
                Simpan & Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Cyberpunk Reset Confirmation Modal */}
      {showResetConfirm && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(10, 10, 12, 0.9)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            backdropFilter: "blur(4px)"
          }}
        >
          <div
            className="glass-panel"
            style={{
              padding: "24px",
              width: "420px",
              maxWidth: "90%",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              border: "1px solid var(--accent-pink)",
              boxShadow: "0 0 20px rgba(255, 0, 127, 0.2)",
              textAlign: "left"
            }}
          >
            <h3
              style={{
                fontFamily: "var(--font-outfit)",
                fontSize: "18px",
                color: "var(--accent-pink)",
                margin: 0,
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontWeight: "bold"
              }}
            >
              ⚠️ Mulai Ulang Diskusi AI
            </h3>
            <p style={{ fontSize: "14px", color: "var(--text-secondary)", margin: 0, lineHeight: "1.5" }}>
              Apakah Anda yakin ingin mengulang diskusi AI dan me-regenerasi storyboard ini? Semua panel, skrip, dan sketsa saat ini akan diganti setelah diskusi baru selesai.
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end", marginTop: "8px" }}>
              <button className="btn btn-secondary" onClick={() => setShowResetConfirm(false)}>
                Batal
              </button>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  setShowResetConfirm(false);
                  await handleResetProjectExecution();
                }}
                style={{
                  background: "linear-gradient(135deg, var(--accent-pink), #ff007f)",
                  border: "none",
                  color: "#fff",
                  fontWeight: 700
                }}
              >
                Ya, Mulai Ulang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState, useRef } from "react";

interface ChatMessage {
  id: string;
  sender: string;
  message: string;
  createdAt: string;
}

interface ProjectDetails {
  id: string;
  title: string;
  description: string | null;
  targetDuration: number;
  aspectRatio: string;
  visualStyle: string;
}

interface IdeationChatProps {
  projectId: string;
  onBack: () => void;
  onStoryboardCompiled: () => void;
}

const replaceLatexSymbols = (text: string) => {
  return text
    .replace(/\$\\rightarrow\$/g, "→")
    .replace(/\\rightarrow/g, "→")
    .replace(/\$\\Rightarrow\$/g, "⇒")
    .replace(/\\Rightarrow/g, "⇒")
    .replace(/\$\\to\$/g, "→")
    .replace(/\\to/g, "→")
    .replace(/\$\\leftarrow\$/g, "←")
    .replace(/\\leftarrow/g, "←")
    .replace(/\$\\leftrightarrow\$/g, "↔")
    .replace(/\\leftrightarrow/g, "↔");
};

const renderMarkdown = (rawText: string) => {
  const text = replaceLatexSymbols(rawText);
  const parts = text.split(/(```[\s\S]*?```)/g);
  
  return parts.map((part, partIdx) => {
    if (part.startsWith("```") && part.endsWith("```")) {
      const match = part.match(/```(\w*)\n([\s\S]*?)```/);
      const lang = match ? match[1] : "";
      const code = match ? match[2] : part.slice(3, -3);
      return (
        <pre
          key={partIdx}
          style={{
            background: "#080c10",
            border: "1px solid var(--border-subtle)",
            borderRadius: "6px",
            padding: "12px",
            fontFamily: "var(--font-mono)",
            fontSize: "13px",
            color: "var(--accent-cyan)",
            overflowX: "auto",
            margin: "12px 0",
            textAlign: "left"
          }}
        >
          {lang && (
            <div style={{ color: "var(--text-secondary)", fontSize: "10px", marginBottom: "6px", textTransform: "uppercase" }}>
              {lang}
            </div>
          )}
          <code>{code}</code>
        </pre>
      );
    }
    
    const lines = part.split("\n");
    return lines.map((line, lineIdx) => {
      const trimmed = line.trim();
      const isBullet = trimmed.startsWith("- ") || trimmed.startsWith("* ") || trimmed.startsWith("• ") || trimmed.startsWith("+ ");
      const isNumbered = /^\s*\d+\.\s+/.test(line);

      let content = line;
      let leadingSpaces = line.length - line.trimStart().length;

      if (isBullet) {
        const bulletMatch = line.match(/^(\s*)([-*•+])(\s+)/);
        if (bulletMatch) {
          content = line.substring(bulletMatch[0].length);
        }
      } else if (isNumbered) {
        const numberMatch = line.match(/^(\s*)(\d+\.)(\s+)/);
        if (numberMatch) {
          content = line.substring(numberMatch[0].length);
        }
      }

      const regex = /(\*\*\*.*?\*\*\*|\*\*.*?\*\*|\*.*?\*|`.*?`)/g;
      const tokens = content.split(regex);

      const parsedLine = tokens.map((token, tokenIdx) => {
        if (token.startsWith("***") && token.endsWith("***")) {
          return (
            <strong key={tokenIdx} style={{ fontWeight: 700, color: "var(--text-primary)" }}>
              <em style={{ fontStyle: "italic" }}>{token.slice(3, -3)}</em>
            </strong>
          );
        }
        if (token.startsWith("**") && token.endsWith("**")) {
          return <strong key={tokenIdx} style={{ fontWeight: 700, color: "var(--text-primary)" }}>{token.slice(2, -2)}</strong>;
        }
        if (token.startsWith("*") && token.endsWith("*")) {
          return <em key={tokenIdx} style={{ fontStyle: "italic" }}>{token.slice(1, -1)}</em>;
        }
        if (token.startsWith("`") && token.endsWith("`")) {
          return (
            <code
              key={tokenIdx}
              style={{
                background: "rgba(255,255,255,0.08)",
                padding: "2px 6px",
                borderRadius: "4px",
                fontFamily: "var(--font-mono)",
                fontSize: "12px",
                color: "var(--accent-pink)",
              }}
            >
              {token.slice(1, -1)}
            </code>
          );
        }
        return token;
      });

      const indentLevel = Math.floor(leadingSpaces / 4);

      if (isBullet) {
        return (
          <li 
            key={`${partIdx}-${lineIdx}`} 
            style={{ 
              marginLeft: `${20 + indentLevel * 20}px`, 
              marginBottom: "6px", 
              lineHeight: "1.5",
              listStyleType: indentLevel > 0 ? "circle" : "disc"
            }}
          >
            {parsedLine}
          </li>
        );
      }

      if (isNumbered) {
        const numberLabel = line.match(/^\s*(\d+\.)/)?.[1] || "";
        return (
          <div 
            key={`${partIdx}-${lineIdx}`} 
            style={{ 
              marginLeft: `${20 + indentLevel * 20}px`, 
              marginBottom: "6px", 
              lineHeight: "1.5",
              display: "flex",
              gap: "6px"
            }}
          >
            <span style={{ color: "var(--accent-cyan)", fontWeight: "bold" }}>{numberLabel}</span>
            <span>{parsedLine}</span>
          </div>
        );
      }

      if (trimmed === "") {
        return <div key={`${partIdx}-${lineIdx}`} style={{ height: "8px" }} />;
      }

      return (
        <p key={`${partIdx}-${lineIdx}`} style={{ margin: "0 0 8px 0", lineHeight: "1.5" }}>
          {parsedLine}
        </p>
      );
    });
  });
};

export const IdeationChat: React.FC<IdeationChatProps> = ({
  projectId,
  onBack,
  onStoryboardCompiled,
}) => {
  const [project, setProject] = useState<ProjectDetails | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [loadingMsg, setLoadingMsg] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [compileStep, setCompileStep] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const apiHost = "http://localhost:3001";

  const compileMessages = [
    "Mengekstrak inti diskusi...",
    "Merangkum timeline adegan video...",
    "Menyusun naskah outline panel (P2 LLM)...",
    "Melukis visual sketsa adegan (P3 Sketcher)...",
    "Menyimpan storyboard ke database...",
  ];

  // Fetch project details and chat history
  const fetchProjectData = async () => {
    try {
      const res = await fetch(`${apiHost}/api/v1/projects/${projectId}`);
      const data = await res.json();
      if (data.success) {
        setProject(data.data);
        if (data.data.chats) {
          setMessages(data.data.chats);
        }
      } else {
        setError(data.error || "Gagal memuat detail ideasi proyek.");
      }
    } catch (err) {
      console.error(err);
      setError("Kesalahan koneksi saat menghubungi server.");
    }
  };

  useEffect(() => {
    fetchProjectData();
  }, [projectId]);

  // Scroll to bottom on new message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loadingMsg]);

  // Send message
  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || loadingMsg || compiling) return;

    // Append user message immediately
    const tempUserMsg: ChatMessage = {
      id: `temp-${Date.now()}`,
      sender: "user",
      message: textToSend,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setInputText("");
    setLoadingMsg(true);
    setError(null);

    try {
      const res = await fetch(`${apiHost}/api/v1/projects/${projectId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: textToSend }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setMessages((prev) => [...prev, data.data]);
      } else {
        setError(data.error || "Gagal mengirim pesan ke AI.");
      }
    } catch (err) {
      console.error(err);
      setError("Kesalahan jaringan saat bertukar pesan.");
    } finally {
      setLoadingMsg(false);
    }
  };

  // Compile storyboard
  const handleCompileStoryboard = async () => {
    if (compiling) return;
    setCompiling(true);
    setCompileStep(0);
    setError(null);

    // Simulate progress steps visually
    const interval = setInterval(() => {
      setCompileStep((prev) => {
        if (prev < compileMessages.length - 1) {
          return prev + 1;
        }
        return prev;
      });
    }, 2500);

    try {
      const res = await fetch(`${apiHost}/api/v1/projects/${projectId}/build-storyboard`, {
        method: "POST",
      });
      const data = await res.json();
      clearInterval(interval);
      if (data.success) {
        onStoryboardCompiled();
      } else {
        setError(data.error || "Gagal menyusun storyboard dari obrolan.");
        setCompiling(false);
      }
    } catch (err) {
      clearInterval(interval);
      console.error(err);
      setError("Kesalahan koneksi saat menyusun storyboard.");
      setCompiling(false);
    }
  };

  // Suggestion chips handler
  const handleSuggestionClick = (suggestion: string) => {
    setInputText(suggestion);
  };

  if (error && !project) {
    return (
      <div style={{ padding: "20px", color: "var(--accent-pink)" }}>
        <h4>Error: {error}</h4>
        <button className="btn btn-secondary" onClick={onBack} style={{ marginTop: "12px" }}>
          Kembali ke Dashboard
        </button>
      </div>
    );
  }

  const suggestions = [
    "Minta rekomendasi struktur adegan koding yang menarik",
    "Mari bahas detail potongan source-code yang cocok ditampilkan",
    "Tanyakan rekomendasi visual style & warna untuk adegan ini",
    "Bagaimana kita menutup video dengan Call-to-Action?",
  ];

  return (
    <div className="ideation-chat-layout" style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 120px)", gap: "16px" }}>
      
      {/* Header Info */}
      <div className="glass-panel" style={{ padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <span style={{ fontSize: "11px", color: "var(--accent-cyan)", textTransform: "uppercase", fontWeight: "bold", letterSpacing: "1px" }}>
            Tahap Ideasi AI & Perencanaan Konten
          </span>
          <h2 style={{ fontFamily: "var(--font-outfit)", fontSize: "20px", fontWeight: 700, margin: "4px 0 0 0" }}>
            {project?.title || "Memuat Proyek..."}
          </h2>
          {project && (
            <div style={{ display: "flex", gap: "12px", marginTop: "6px", fontSize: "12px", color: "var(--text-secondary)" }}>
              <span>Durasi: <strong>{project.targetDuration >= 60 ? `${Math.floor(project.targetDuration / 60)}m ${project.targetDuration % 60}s` : `${project.targetDuration}s`}</strong></span>
              <span>•</span>
              <span>Format: <strong>{project.aspectRatio}</strong></span>
              <span>•</span>
              <span>Tema: <strong>{project.visualStyle}</strong></span>
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: "12px" }}>
          <button className="btn btn-secondary" onClick={onBack} disabled={compiling}>
            Kembali
          </button>
          <button 
            className="btn btn-primary" 
            onClick={handleCompileStoryboard} 
            disabled={compiling || messages.length < 2}
            style={{
              background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-pink))",
              border: "none",
              color: "#000",
              fontWeight: 700
            }}
          >
            {compiling ? "Menyusun Storyboard..." : "Selesai & Buat Storyboard"}
          </button>
        </div>
      </div>

      {/* Main Chat Interface */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: "16px", flex: 1, minHeight: 0 }}>
        
        {/* Left Side: Chat Messages Area */}
        <div className="glass-panel" style={{ display: "flex", flexDirection: "column", height: "100%", padding: "16px", minHeight: 0 }}>
          
          {/* Messages Container */}
          <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "12px", paddingRight: "8px", marginBottom: "16px" }}>
            {messages.map((msg) => (
              <div 
                key={msg.id} 
                style={{ 
                  display: "flex", 
                  justifyContent: msg.sender === "user" ? "flex-end" : "flex-start",
                  width: "100%"
                }}
              >
                <div 
                  style={{ 
                    maxWidth: "75%", 
                    padding: "12px 16px", 
                    borderRadius: "12px",
                    background: msg.sender === "user" ? "rgba(0, 240, 255, 0.08)" : "var(--bg-card)",
                    border: msg.sender === "user" ? "1px solid rgba(0, 240, 255, 0.3)" : "1px solid var(--border-subtle)",
                    boxShadow: msg.sender === "user" ? "0 0 10px rgba(0, 240, 255, 0.05)" : "none"
                  }}
                >
                  <div style={{ fontSize: "11px", color: msg.sender === "user" ? "var(--accent-cyan)" : "var(--accent-pink)", fontWeight: "bold", marginBottom: "4px", textTransform: "uppercase" }}>
                    {msg.sender === "user" ? "Anda (Ide)" : "Asisten AI"}
                  </div>
                  <div style={{ fontSize: "14px", lineHeight: "1.5", color: "var(--text-primary)" }}>
                    {renderMarkdown(msg.message)}
                  </div>
                </div>
              </div>
            ))}
            
            {loadingMsg && (
              <div style={{ display: "flex", justifyContent: "flex-start", width: "100%" }}>
                <div style={{ maxWidth: "70%", padding: "12px 16px", borderRadius: "12px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", color: "var(--accent-pink)", fontWeight: "bold", marginBottom: "6px", textTransform: "uppercase" }}>
                    Asisten AI
                  </div>
                  <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                    <div className="pulse-dot" style={{ width: "8px", height: "8px", borderRadius: "50%", background: "var(--accent-pink)", animation: "pulse 1.2s infinite ease-in-out" }} />
                    <div className="pulse-dot" style={{ width: "8px", height: "8px", borderRadius: "50%", background: "var(--accent-pink)", animation: "pulse 1.2s infinite ease-in-out", animationDelay: "0.2s" }} />
                    <div className="pulse-dot" style={{ width: "8px", height: "8px", borderRadius: "50%", background: "var(--accent-pink)", animation: "pulse 1.2s infinite ease-in-out", animationDelay: "0.4s" }} />
                  </div>
                </div>
              </div>
            )}
            
            <div ref={chatEndRef} />
          </div>

          {error && (
            <div style={{ padding: "8px 12px", background: "rgba(255,0,127,0.1)", border: "1px solid rgba(255,0,127,0.3)", borderRadius: "6px", color: "var(--accent-pink)", fontSize: "13px", marginBottom: "12px" }}>
              {error}
            </div>
          )}

          <div style={{ display: "flex", gap: "10px", alignItems: "flex-end" }}>
            <textarea
              placeholder="Ketik ide atau tanggapan Anda di sini... (Shift+Enter untuk baris baru)"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(inputText);
                }
              }}
              disabled={loadingMsg || compiling}
              rows={2}
              style={{
                flex: 1,
                padding: "12px",
                resize: "vertical",
                minHeight: "50px",
                maxHeight: "180px",
                lineHeight: "1.4",
              }}
            />
            <button 
              className="btn btn-primary" 
              onClick={() => handleSendMessage(inputText)}
              disabled={loadingMsg || compiling || !inputText.trim()}
              style={{ padding: "12px 24px", height: "50px" }}
            >
              Kirim
            </button>
          </div>

        </div>

        {/* Right Side: Quick Prompts & Guidance */}
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          
          <div className="glass-panel" style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
            <h4 style={{ fontSize: "13px", color: "var(--accent-cyan)", textTransform: "uppercase", margin: 0, fontWeight: "bold" }}>
              Saran Topik Diskusi
            </h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {suggestions.map((s, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSuggestionClick(s)}
                  disabled={loadingMsg || compiling}
                  style={{
                    fontSize: "11px",
                    textAlign: "left",
                    padding: "8px 10px",
                    background: "rgba(255,255,255,0.02)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "6px",
                    color: "var(--text-secondary)",
                    cursor: "pointer",
                    transition: "all 0.2s ease"
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "var(--accent-cyan)";
                    e.currentTarget.style.color = "var(--text-primary)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "var(--border-subtle)";
                    e.currentTarget.style.color = "var(--text-secondary)";
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "16px", fontSize: "12px", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "8px" }}>
            <h4 style={{ fontSize: "13px", color: "var(--text-primary)", margin: 0, fontWeight: "bold" }}>
              Petunjuk Ideasi
            </h4>
            <p style={{ margin: 0, lineHeight: "1.4" }}>
              1. Diskusikan <strong>struktur narasi</strong> agar adegan koding mengalir lancar.
            </p>
            <p style={{ margin: 0, lineHeight: "1.4" }}>
              2. Bahas <strong>potongan kode</strong> (misal setup ekspresi Fastify atau route Prisma) agar skrip visualizer siap.
            </p>
            <p style={{ margin: 0, lineHeight: "1.4" }}>
              3. Klik <strong>Selesai & Buat Storyboard</strong> setelah Anda selesai merumuskan konsep keseluruhan.
            </p>
          </div>

        </div>

      </div>

      {/* Compiling Overlay Screen */}
      {compiling && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          background: "rgba(10, 10, 12, 0.95)",
          zIndex: 9999,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          gap: "24px"
        }}>
          <div style={{
            width: "60px",
            height: "60px",
            border: "4px solid rgba(0, 240, 255, 0.1)",
            borderTop: "4px solid var(--accent-cyan)",
            borderRadius: "50%",
            animation: "spin 1s linear infinite"
          }} />
          
          <div style={{ textAlign: "center" }}>
            <h3 style={{ fontFamily: "var(--font-outfit)", color: "#fff", fontSize: "20px", fontWeight: "bold", margin: "0 0 8px 0" }}>
              Menyusun Naskah & Sketsa Adegan...
            </h3>
            <p style={{ color: "var(--accent-cyan)", fontSize: "14px", margin: 0, textTransform: "uppercase", letterSpacing: "1px" }}>
              {compileMessages[compileStep]}
            </p>
          </div>

          <div style={{ width: "300px", height: "4px", background: "rgba(255,255,255,0.05)", borderRadius: "2px", overflow: "hidden", position: "relative" }}>
            <div style={{
              width: `${((compileStep + 1) / compileMessages.length) * 100}%`,
              height: "100%",
              background: "linear-gradient(90deg, var(--accent-cyan), var(--accent-pink))",
              boxShadow: "0 0 10px var(--accent-cyan)",
              transition: "width 0.8s ease-in-out"
            }} />
          </div>
        </div>
      )}

      {/* CSS injection for keyframes animation */}
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes pulse {
          0%, 100% { transform: scale(0.6); opacity: 0.4; }
          50% { transform: scale(1.2); opacity: 1; }
        }
      `}</style>

    </div>
  );
};

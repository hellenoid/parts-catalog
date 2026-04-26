"use client";
import React from "react";
import { useEffect, useState } from "react";
import { CircularProgress } from '@mui/material';

export default function ParseCasesAdminPage() {
  const [cases, setCases] = useState<any[]>([]);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth <= 600);
    }
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    setLoading(true);
    fetch("/api/parse-cases")
      .then(async (res) => {
        if (!res.ok) throw new Error("Доступ заборонено або помилка API");
        return res.json();
      })
      .then((data) => {
        setCases(data.cases || []);
        setError("");
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  function handleExport() {
    const blob = new Blob([JSON.stringify(cases, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `parse-cases-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleBack() {
    window.location.href = "/admin";
  }

  return (
    <div style={{ maxWidth: 1200, margin: "40px auto", padding: 24 }}>
      <style jsx>{`
        @media (max-width: 600px) {
          .responsive-table-wrapper {
            padding: 0;
          }
          .responsive-table {
            font-size: 12px;
          }
          .responsive-btn {
            padding: 6px 10px !important;
            font-size: 13px;
          }
          h1 {
            font-size: 20px;
          }
          .case-card {
            background: #fafbfc;
            border: 1px solid #ccc;
            border-radius: 8px;
            margin-bottom: 16px;
            padding: 12px 10px;
            font-size: 13px;
            box-shadow: 0 1px 2px rgba(0,0,0,0.03);
          }
          .case-card-label {
            font-weight: bold;
            margin-bottom: 2px;
            display: block;
          }
          .case-card-pre {
            background: #f5f5f5;
            border-radius: 4px;
            padding: 4px 6px;
            margin: 0 0 8px 0;
            font-size: 12px;
            overflow-x: auto;
          }
        }
      `}</style>
      <button 
        onClick={handleBack}
        className="responsive-btn"
        style={{ 
          marginBottom: 16, 
          padding: "8px 16px", 
          background: "#f0f0f0", 
          border: "1px solid #ccc", 
          borderRadius: 4,
          cursor: "pointer"
        }}
      >
        ← Назад до адмін-панелі
      </button>
      <h1>Кейси парсингу (адмін)</h1>
      <button onClick={handleExport} className="responsive-btn" style={{ marginBottom: 16 }}>Експортувати у JSON</button>
      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '20px' }}>
          <CircularProgress size={24} />
        </div>
      )}
      {error && <div style={{ color: "red" }}>{error}</div>}
      {isMobile ? (
        <div>
          {cases.map((c, i) => (
            <div className="case-card" key={c._id || i}>
              <span className="case-card-label">Дата:</span>
              <div style={{ marginBottom: 6 }}>{c.timestamp ? new Date(c.timestamp).toLocaleString() : "-"}</div>
              <span className="case-card-label">Вхідний текст:</span>
              <pre className="case-card-pre">{c.input}</pre>
              <span className="case-card-label">Parsed (авто):</span>
              <pre className="case-card-pre">{JSON.stringify(c.parsed, null, 2)}</pre>
              <span className="case-card-label">Final (ручне):</span>
              <pre className="case-card-pre">{JSON.stringify(c.final, null, 2)}</pre>
            </div>
          ))}
        </div>
      ) : (
        <div className="responsive-table-wrapper" style={{ overflowX: "auto" }}>
          <table className="responsive-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, minWidth: 600 }}>
            <thead>
              <tr>
                <th style={{ border: "1px solid #ccc", padding: 4 }}>Дата</th>
                <th style={{ border: "1px solid #ccc", padding: 4 }}>Вхідний текст</th>
                <th style={{ border: "1px solid #ccc", padding: 4 }}>Parsed (авто)</th>
                <th style={{ border: "1px solid #ccc", padding: 4 }}>Final (ручне)</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c, i) => (
                <tr key={c._id || i}>
                  <td style={{ border: "1px solid #ccc", padding: 4, whiteSpace: "nowrap" }}>{c.timestamp ? new Date(c.timestamp).toLocaleString() : "-"}</td>
                  <td style={{ border: "1px solid #ccc", padding: 4, maxWidth: 300, wordBreak: "break-all" }}><pre style={{ margin: 0 }}>{c.input}</pre></td>
                  <td style={{ border: "1px solid #ccc", padding: 4, maxWidth: 300, wordBreak: "break-all" }}><pre style={{ margin: 0 }}>{JSON.stringify(c.parsed, null, 2)}</pre></td>
                  <td style={{ border: "1px solid #ccc", padding: 4, maxWidth: 300, wordBreak: "break-all" }}><pre style={{ margin: 0 }}>{JSON.stringify(c.final, null, 2)}</pre></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cases.length === 0 && !loading && <div>Немає кейсів для відображення.</div>}
    </div>
  );
} 

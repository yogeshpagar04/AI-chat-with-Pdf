import { useEffect, useRef, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const suggestions = [
  "Give me a quick summary",
  "What are the key takeaways?",
  "Find important dates",
];

function readChats() {
  try {
    const saved = JSON.parse(localStorage.getItem("papertrail-chats") || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function App() {
  const [chats, setChats] = useState(readChats);
  const [activeId, setActiveId] = useState(() => readChats()[0]?.id || null);
  const [documents, setDocuments] = useState([]);
  const [question, setQuestion] = useState("");
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef(null);
  const bottomRef = useRef(null);

  const activeChat = chats.find((chat) => chat.id === activeId);
  const messages = activeChat?.messages || [];

  useEffect(() => {
    localStorage.setItem("papertrail-chats", JSON.stringify(chats));
  }, [chats]);

  useEffect(() => {
    fetch(`${API_URL}/api/documents`)
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => setDocuments(data.documents || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  function createChat() {
    const chat = { id: crypto.randomUUID(), title: "New conversation", messages: [] };
    setChats((previous) => [chat, ...previous]);
    setActiveId(chat.id);
    setError("");
  }

  function selectChat(id) {
    setActiveId(id);
    setError("");
  }

  async function uploadFiles(files) {
    const pdfs = Array.from(files).filter((file) => file.name.toLowerCase().endsWith(".pdf"));
    if (!pdfs.length) {
      setError("Choose PDF files to add them to your workspace.");
      return;
    }
    setUploading(true);
    setError("");
    const body = new FormData();
    pdfs.forEach((file) => body.append("files", file));
    try {
      const response = await fetch(`${API_URL}/api/documents`, { method: "POST", body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Upload failed. Please try again.");
      const latest = await fetch(`${API_URL}/api/documents`);
      const result = await latest.json();
      setDocuments(result.documents || data.documents || []);
      if (!activeId) createChat();
    } catch (reason) {
      setError(reason.message || "Could not reach the PDF service. Is the API running?");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function sendMessage(text = question) {
    const prompt = text.trim();
    if (!prompt || sending) return;
    if (!documents.length) {
      setError("Add a PDF first so Papertrail can ground its answer in your documents.");
      return;
    }
    const chatId = activeId || crypto.randomUUID();
    const userMessage = { role: "user", content: prompt };
    setChats((previous) => {
      const found = previous.some((chat) => chat.id === chatId);
      const next = found ? previous.map((chat) => chat.id === chatId
        ? { ...chat, title: chat.messages.length ? chat.title : prompt.slice(0, 34), messages: [...chat.messages, userMessage] }
        : chat) : [{ id: chatId, title: prompt.slice(0, 34), messages: [userMessage] }, ...previous];
      return next;
    });
    setActiveId(chatId);
    setQuestion("");
    setSending(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: prompt,
          history: messages.slice(-8).map(({ role, content }) => ({ role, content })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Your answer could not be generated.");
      setChats((previous) => previous.map((chat) => chat.id === chatId
        ? { ...chat, messages: [...chat.messages, { role: "assistant", content: data.answer, sources: data.sources || [] }] }
        : chat));
    } catch (reason) {
      setError(reason.message || "Could not reach the PDF service. Is the API running?");
    } finally {
      setSending(false);
    }
  }

  function onDrop(event) {
    event.preventDefault();
    setDragging(false);
    uploadFiles(event.dataTransfer.files);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="Papertrail home">
          <span className="brand-mark">P</span><span>papertrail</span>
        </a>
        <button className="new-chat" onClick={createChat}><span>＋</span> New chat</button>
        <div className="side-label">YOUR SPACE</div>
        <button className="nav-item active"><span className="nav-icon">▤</span> All documents <span className="nav-count">{documents.length}</span></button>
        <div className="side-label recent-label">RECENT CHATS</div>
        <div className="chat-list">
          {chats.map((chat) => (
            <button key={chat.id} className={`chat-link ${chat.id === activeId ? "selected" : ""}`} onClick={() => selectChat(chat.id)}>
              <span className="chat-bubble">◌</span><span className="chat-title">{chat.title}</span>
            </button>
          ))}
          {!chats.length && <div className="empty-sidebar">Your conversations will show up here.</div>}
        </div>
        <div className="sidebar-bottom">
          <div className="plan-card"><span className="sparkle">✳</span><div><strong>Your private workspace</strong><small>Answers grounded in your files</small></div></div>
          <div className="profile"><div className="avatar">Y</div><div><strong>My workspace</strong><small>Personal plan</small></div><span className="more">•••</span></div>
        </div>
      </aside>

      <main className="main-panel" onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> <strong>AI PDF Assistant</strong></div>
          <div className="top-actions"><span className="secure"><i /> Your files stay private</span><button className="help-button" aria-label="Help">?</button></div>
        </header>

        <div className="content">
          <section className="conversation">
            {!messages.length ? (
              <div className="welcome">
                <div className="welcome-icon"><span>✦</span></div>
                <div className="eyebrow">YOUR DOCUMENTS, IN CONVERSATION</div>
                <h1>Good morning.<br /><span>What would you like to know?</span></h1>
                <p>Drop in a PDF and ask anything. Get clear, thoughtful answers<br className="desktop-break" /> with citations you can trace back to the source.</p>
                <div className={`upload-card ${dragging ? "drag-active" : ""}`} onClick={() => fileInput.current?.click()} role="button" tabIndex={0} onKeyDown={(event) => event.key === "Enter" && fileInput.current?.click()}>
                  <div className="upload-icon">{uploading ? <span className="spinner" /> : "↑"}</div>
                  <div className="upload-copy"><strong>{uploading ? "Adding your documents…" : "Drop your PDFs here, or browse"}</strong><span>PDF files up to 20 MB each · Add multiple documents</span></div>
                  <button className="browse-button" onClick={(event) => { event.stopPropagation(); fileInput.current?.click(); }}>Browse files</button>
                </div>
                <div className="suggestion-label">A FEW IDEAS TO GET STARTED</div>
                <div className="suggestions">
                  {suggestions.map((item, index) => <button key={item} onClick={() => documents.length ? sendMessage(item) : setError("Add a PDF to get started with a question.")}><span>{["✧", "⌁", "◷"][index]}</span>{item}<b>↗</b></button>)}
                </div>
              </div>
            ) : (
              <div className="message-list">
                <div className="conversation-heading"><div><div className="eyebrow">DOCUMENT CONVERSATION</div><h2>{activeChat?.title || "New conversation"}</h2></div><span className="message-count">{messages.length} messages</span></div>
                {messages.map((message, index) => (
                  <article className={`message ${message.role}`} key={`${activeId}-${index}`}>
                    {message.role === "assistant" ? <div className="assistant-avatar">✦</div> : <div className="user-avatar">Y</div>}
                    <div className="message-body"><div className="message-meta">{message.role === "assistant" ? "Papertrail" : "You"} <span>{message.role === "assistant" ? "AI ASSISTANT" : "JUST NOW"}</span></div><p>{message.content}</p>
                      {message.sources?.length > 0 && <div className="citations"><div className="citation-label">SOURCES</div>{message.sources.map((source) => <span className="citation" key={`${source.filename}-${source.page}`}>▤ {source.filename} <b>p. {source.page}</b></span>)}</div>}
                    </div>
                  </article>
                ))}
                {sending && <div className="thinking"><div className="assistant-avatar">✦</div><div><span className="typing-dots"><i /><i /><i /></span><small>Reading your documents…</small></div></div>}
                <div ref={bottomRef} />
              </div>
            )}
            {error && <div className="error-banner" role="alert"><span>!</span>{error}<button onClick={() => setError("")}>×</button></div>}
          </section>

          <div className="composer-wrap">
            <form className="composer" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}>
              <textarea value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} placeholder="Ask anything about your documents…" rows={1} aria-label="Ask about your documents" />
              <div className="composer-footer"><span><kbd>↵</kbd> to send <span className="shortcut-divider">·</span> <kbd>⇧ ↵</kbd> new line</span><div><button type="button" className="attach-button" onClick={() => fileInput.current?.click()} title="Add PDF">＋</button><button type="submit" className="send-button" disabled={!question.trim() || sending} aria-label="Send message">↑</button></div></div>
            </form>
            <div className="disclaimer"><span>✦</span> Papertrail can make mistakes. Check important details against the source.</div>
          </div>
        </div>
      </main>

      <aside className="right-panel">
        <div className="right-header"><div><h3>Sources</h3><span>Your document library</span></div><button className="add-document" onClick={() => fileInput.current?.click()} aria-label="Add document">＋</button></div>
        <div className="document-total"><span className="doc-stack">▤</span><strong>{documents.length} {documents.length === 1 ? "document" : "documents"}</strong><span>in this workspace</span></div>
        <div className="document-list">
          {!documents.length ? <div className="no-documents"><div>▤</div><strong>No documents yet</strong><span>Upload a PDF to begin asking questions about your files.</span><button onClick={() => fileInput.current?.click()}>Upload a PDF <b>↗</b></button></div> : documents.map((document) => (
            <div className="document-card" key={document.id}><div className="pdf-icon">PDF</div><div className="document-info"><strong title={document.name}>{document.name}</strong><span>{document.pages} {document.pages === 1 ? "page" : "pages"} <i>·</i> Ready to chat</span></div><button className="document-menu" aria-label={`Options for ${document.name}`}>•••</button></div>
          ))}
        </div>
        <div className="source-tip"><div className="tip-icon">✧</div><strong>Answers with receipts</strong><p>Every answer links back to a page in your source documents, so you can verify the details.</p></div>
      </aside>
      <input ref={fileInput} className="global-file-input" type="file" accept=".pdf,application/pdf" multiple onChange={(event) => uploadFiles(event.target.files)} />
    </div>
  );
}

export default App;

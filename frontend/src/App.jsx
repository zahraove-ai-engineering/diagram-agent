import {useEffect, useRef, useState} from "react";
import {Excalidraw} from "@excalidraw/excalidraw";
import {useChat} from "@ai-sdk/react";
import {makeDiagramContext, applyAgentActions} from "./canvas";

const examples = [
  "Draw a rectangle and a circle",
  "Connect the two shapes",
  "What is on the canvas?",
  "Make the selected shape red"
];

export default function App() {
  const [api,setApi] = useState(null);
  const [mode,setMode] = useState("Connecting...");
  const log = useRef(null);

  useEffect(()=>{
    fetch("/api/health").then(r=>r.json()).then(data=>setMode(
      data.mode==="live" ? "Live Mode" : "Demo Mode"
    )).catch(()=>setMode("Connection Error"));
  },[]);

  const {messages,input,setInput,append,isLoading:loading,error} = useChat({
    api:"/api/chat",
    streamProtocol:"text",
    initialMessages: [
      {
        id: "hello",
        role: "assistant",
        content: "Hi! I'm your Diagram Assistant. Describe what you'd like to draw or select an existing shape to modify it."
      }
    ],

    // Adapt FastAPI JSON to the text stream used by useChat.
    fetch: async (url,options)=>{
      const {messages:chat} = JSON.parse(options.body);
      const elements = makeDiagramContext(api);

      const response = await fetch(url,{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        signal:options.signal,
        body: JSON.stringify({
          message:chat.at(-1).content,
          elements,
          history:chat.slice(0,-1).slice(-6).map(
            ({role,content})=>({role,content})
          )
        })
      });

      const data = await response.json();

      if (!response.ok)
        throw Error(
          typeof data.detail==="string"
            ? data.detail
            : "Invalid request."
        );

      if (data.actions.length &&
          JSON.stringify(elements)!==JSON.stringify(makeDiagramContext(api)))
        throw Error("The canvas or selection has changed. Please send your message again.");

      if (data.actions.some(a=>a.type==="delete") &&
          !window.confirm("Are you sure you want to delete elements from the canvas?"))
        return new Response("No changes were made.");

      applyAgentActions(api,data.actions);

      return new Response(data.reply);
    }
  });

  useEffect(()=>{
    log.current.scrollTop=log.current.scrollHeight;
  },[messages,loading]);

  function sendMessage(text) {
    if (!api || loading || !text.trim()) return;

    setInput("");

    append({
      role:"user",
      content:text.trim()
    });
  }

  function handleSubmit(event) {
    event.preventDefault();
    sendMessage(input);
  }

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <div className="brand">Diagram Agent</div>
          <div className="subtitle">
            Create and edit diagrams using natural language
          </div>
        </div>

        <div className="status">
          <span className="status-dot" />
          {mode}
        </div>
      </header>

      <section className="workspace">
        <aside className="chat-panel">
          <div className="chat-heading">
            <div className="chat-icon">✦</div>

            <div>
              <strong>Diagram Assistant</strong>
              <small>Describe your request in natural language</small>
            </div>
          </div>

          <div className="messages" ref={log}>
            {messages.map((message, index) => (
              <div
                className={`message ${message.role}`}
                key={index}
              >
                <div className="message-role">
                  {message.role === "user" ? "You" : "Agent"}
                </div>

                <div>{message.content}</div>
              </div>
            ))}

            {loading && (
              <div className="message assistant">
                <div className="message-role">Agent</div>

                <div className="typing">
                  Thinking and generating your diagram...
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="error">{error.message}</div>
          )}

          <div className="examples">
            <span>Examples:</span>

            {examples.map((example) => (
              <button
                type="button"
                key={example}
                onClick={() => sendMessage(example)}
                disabled={loading || !api}
              >
                {example}
              </button>
            ))}
          </div>

          <form className="composer" onSubmit={handleSubmit}>
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Example: Draw a rectangle and place a circle next to it..."
              rows={3}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  handleSubmit(event);
                }
              }}
            />

            <button
              type="submit"
              disabled={loading || !api || !input.trim()}
            >
              {loading ? "..." : "Send"}
            </button>
          </form>

          <div className="hint">
            Enter to send · Shift + Enter for a new line
          </div>
        </aside>

        <section className="canvas-panel">
          <div className="canvas-heading">
            <strong>Drawing Canvas</strong>
            <span>You can also move and edit shapes manually.</span>
          </div>

          <div className="canvas">
            <Excalidraw
              excalidrawAPI={setApi}
              initialData={{
                appState: {
                  viewBackgroundColor: "#ffffff",
                },
              }}
            />
          </div>
        </section>
      </section>
    </main>
  );
}
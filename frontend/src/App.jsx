import {useEffect, useRef, useState} from "react";
import {Excalidraw} from "@excalidraw/excalidraw";
import {useChat} from "@ai-sdk/react";
import {makeDiagramContext, applyAgentActions} from "./canvas";

const examples = ["یک مستطیل و یک دایره بکش", "دو شکل را وصل کن", "روی بوم چی هست؟", "شکل انتخابی را قرمز کن"];

export default function App() {
  const [api,setApi] = useState(null);
  const [mode,setMode] = useState("اتصال…");
  const log = useRef(null);
  useEffect(()=>{
    fetch("/api/health").then(r=>r.json()).then(data=>setMode(
      data.mode==="live" ? "مدل آنلاین" : "تمرینی · بدون مدل"
    )).catch(()=>setMode("خطای اتصال"));
  },[]);

  const {messages,input,setInput,append,isLoading:loading,error} = useChat({
    api:"/api/chat",
    streamProtocol:"text",
    initialMessages:[{id:"hello",role:"assistant",content:"از دکمه‌های پایین شروع کن یا روی بوم شکل بکش. برای تغییر رنگ، اول شکل رو انتخاب کن."}],
    // Adapt FastAPI JSON to the text stream used by useChat.
    fetch: async (url,options)=>{
      const {messages:chat} = JSON.parse(options.body);
      const elements = makeDiagramContext(api);
      const response = await fetch(url,{
        method:"POST", headers:{"Content-Type":"application/json"}, signal:options.signal,
        body: JSON.stringify({message:chat.at(-1).content, elements,
          history:chat.slice(0,-1).slice(-6).map(({role,content})=>({role,content}))})
      });
      const data = await response.json();
      if (!response.ok) throw Error(typeof data.detail==="string"?data.detail:"درخواست نامعتبر است.");
      if (data.actions.length && JSON.stringify(elements)!==JSON.stringify(makeDiagramContext(api)))
        throw Error("بوم یا انتخاب تغییر کرده. پیام رو دوباره بفرست.");
      if (data.actions.some(a=>a.type==="delete") && !window.confirm("حذف از بوم را تأیید می‌کنی؟"))
        return new Response("تغییری انجام نشد.");
      applyAgentActions(api,data.actions);
      return new Response(data.reply);
    }
  });
  useEffect(()=>{ log.current.scrollTop=log.current.scrollHeight; },[messages,loading]);

  function sendMessage(text) {
    if (!api || loading || !text.trim()) return;
    setInput("");
    append({role:"user",content:text.trim()});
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
          <div className="subtitle">با چت کردن، دیاگرام بساز و ویرایش کن</div>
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
              <strong>دستیار دیاگرام</strong>
              <small>درخواستت رو به زبان طبیعی بنویس</small>
            </div>
          </div>

          <div className="messages" ref={log}>
            {messages.map((message, index) => (
              <div className={`message ${message.role}`} key={index}>
                <div className="message-role">
                  {message.role === "user" ? "شما" : "Agent"}
                </div>
                <div>{message.content}</div>
              </div>
            ))}
            {loading && (
              <div className="message assistant">
                <div className="message-role">Agent</div>
                <div className="typing">در حال فکر کردن و ساخت دیاگرام...</div>
              </div>
            )}
          </div>

          {error && <div className="error">{error.message}</div>}

          <div className="examples">
            <span>مثال:</span>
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
              placeholder="مثلاً: یک مستطیل بکش و یک دایره کنارش قرار بده..."
              rows={3}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  handleSubmit(event);
                }
              }}
            />
            <button type="submit" disabled={loading || !api || !input.trim()}>
              {loading ? "..." : "ارسال"}
            </button>
          </form>
          <div className="hint">Enter برای ارسال · Shift + Enter برای خط جدید</div>
        </aside>

        <section className="canvas-panel">
          <div className="canvas-heading">
            <strong>بوم طراحی</strong>
            <span>می‌تونی با ماوس هم شکل‌ها رو جابه‌جا و ویرایش کنی.</span>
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

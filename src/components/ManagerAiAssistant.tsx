import React, { useState, useRef, useEffect } from "react";
import {
  Sparkles,
  Send,
  Square,
  Bot,
  User,
  Copy,
  Check,
  ShieldCheck,
  Sliders,
  Cpu,
  FileText,
  Calendar,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { ChatMessage, ModelId, ResponseTone } from "../types";
import { useAuth } from "../context/AuthContext";

export const ManagerAiAssistant: React.FC = () => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem("manager_ai_chat_history");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState<ModelId>("gemini-3.8-flash");
  const [tone, setTone] = useState<ResponseTone>("balanced");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    localStorage.setItem("manager_ai_chat_history", JSON.stringify(messages));
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleClearHistory = () => {
    if (confirm("هل ترغب في مسح سجل محادثة المساعد الذكي؟")) {
      setMessages([]);
      localStorage.removeItem("manager_ai_chat_history");
    }
  };

  const handleSend = async (customPrompt?: string) => {
    const promptToSend = (customPrompt !== undefined ? customPrompt : input).trim();
    if (!promptToSend || isLoading) return;

    setErrorMsg(null);
    setInput("");

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: promptToSend,
      timestamp: Date.now(),
    };

    const assistantMsgId = `bot-${Date.now() + 1}`;
    const botMsg: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      text: "",
      timestamp: Date.now() + 1,
      isStreaming: true,
    };

    const updated = [...messages, userMsg];
    setMessages([...updated, botMsg]);
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const systemInstruction = `أنت المساعد الذكي الخاص والمباشر للمدير العام: ${user?.name || "المدير العام"} في "منظومة الأمن والسلامة".
صلاحياتك ومجالات مساعدتك للمدير:
1. صياغة تقارير الحوادث والتفتيش الأمني والتحقيقات الداخلية بأسلوب رسمي واحترافي.
2. جدولة الورديات والمناوبات وتوزيع ضباط الأمن والسلامة على البوابات والمحطات.
3. مراجعة وتقييم نسب الحضور والانصراف واستلام المواقع بالكاميرا المباشرة وتقديم توصيات بالانضباط.
4. إعداد تعاميم وتوجيهات أمنية وإرشادات خطط الإخلاء والدفاع المدني.
5. الإجابة الدقيقة والسريعة وتقديم حلول إدارية وتنظيمية فورية للمدير.`;

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updated.map((m) => ({ role: m.role, text: m.text })),
          systemInstruction,
          model: selectedModel,
          temperaturePreference: tone,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `خطأ ${res.status}`);
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder("utf-8");
      let accumulated = "";

      if (reader) {
        let done = false;
        let buffer = "";

        while (!done) {
          const { value, done: rDone } = await reader.read();
          done = rDone;

          if (value) {
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              if (line.startsWith("data: ")) {
                try {
                  const data = JSON.parse(line.slice(6));
                  if (data.error) throw new Error(data.error);
                  if (data.text) {
                    accumulated += data.text;
                    setMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === assistantMsgId ? { ...msg, text: accumulated } : msg
                      )
                    );
                  }
                  if (data.done) done = true;
                } catch (e) {
                  // Skip
                }
              }
            }
          }
        }
      }

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMsgId
            ? { ...msg, text: accumulated || "تمت المعالجة.", isStreaming: false }
            : msg
        )
      );
    } catch (err: any) {
      if (err.name !== "AbortError") {
        setErrorMsg(err?.message || "حدث خطأ أثناء معالجة الطلب.");
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? { ...msg, text: `تنبيه: ${err?.message || "فشل الاتصال"}`, error: true, isStreaming: false }
              : msg
          )
        );
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsLoading(false);
    }
  };

  const quickPrompts = [
    {
      title: "صياغة تقرير حادثة أمنية",
      prompt: "أريد صياغة تقرير رسمي عن واقعة اشتباه وتفتيش أمني عند البوابة الجنوبية للمنشأة، مع توثيق الإجراءات الاحترازية المتخذة.",
      icon: FileText,
    },
    {
      title: "اقتراح توزيع ورديات متوازن",
      prompt: "لدي 10 ضباط أمن و3 ورديات عمل (صباحية، مسائية، ليلية). اقترح لي جدول مناوبات أسبوعي عادل مع راحة أسبوعية لكل فرد.",
      icon: Calendar,
    },
    {
      title: "خطة إخلاء طوارئ ودفاع مدني",
      prompt: "ما هي أهم 5 إجراءات فورية يجب أن يتخذها مشرف الوردية عند إطلاق إنذار الحريق في المبنى الإداري؟",
      icon: AlertTriangle,
    },
    {
      title: "صياغة تعميم انضباط للموظفين",
      prompt: "صغ لي تعميماً إدارياً حازماً ومحفزاً من إدارة الأمن والسلامة للموظفين بخصوص الالتزام بمواعيد تسجيل الحضور واستلام المواقع بالكاميرا المباشرة.",
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-8 flex flex-col h-[calc(100vh-65px)] bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Banner */}
      <div className="shrink-0 mb-4 p-4 rounded-2xl bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300 mb-1">
            <Sparkles className="w-4 h-4" />
            <span>خانة المساعد الذكي الخاصة بالمدير العام</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            مساعد منظومة الأمن والسلامة (Gemini AI)
          </h1>
          <p className="text-xs text-cyan-200/90 mt-0.5">
            مساعدك الشخصي لإدارة المنظومة، صياغة التقارير، تخطيط الورديات، وبروتوكولات الطوارئ.
          </p>
        </div>

        {/* Model & Controls */}
        <div className="flex items-center gap-2">
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value as ModelId)}
            className="text-xs bg-white/10 border border-white/20 rounded-xl px-2.5 py-1.5 font-medium text-white focus:outline-none focus:border-cyan-400 [&>option]:text-slate-900"
          >
            <option value="gemini-3.8-flash">Gemini 3.8 Flash (متوازن عام)</option>
            <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (فائق السرعة)</option>
            <option value="gemini-4-argon">Gemini 4 Argon (استدلال عميق)</option>
          </select>

          {messages.length > 0 && (
            <button
              onClick={handleClearHistory}
              title="مسح سجل المحادثة"
              className="p-2 text-white/85 hover:text-white rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Thread */}
      <div className="flex-1 overflow-y-auto space-y-4 px-1 pb-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto py-8">
            <div className="w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center mb-3 border border-cyan-200 dark:border-cyan-500/30">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              أهلاً بك يا أستاذ {user?.name}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
              أنا مساعدك الذكي الخاص في منظومة الأمن والسلامة. كيف يمكنني دعمك اليوم في مهام الإدارة والميدان؟
            </p>

            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2 text-right">
              {quickPrompts.map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSend(item.prompt)}
                  className="p-3 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 hover:border-[#0891b2] dark:hover:border-cyan-400 rounded-xl text-xs text-slate-800 dark:text-slate-200 transition-all flex items-start gap-2.5 shadow-xs cursor-pointer"
                >
                  <item.icon className="w-4 h-4 text-[#0891b2] dark:text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold mb-0.5 text-slate-900 dark:text-white">{item.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{item.prompt}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.role === "user";
            return (
              <div
                key={m.id}
                className={`flex gap-3 max-w-3xl ${isUser ? "ms-auto flex-row-reverse" : "me-auto"}`}
              >
                <div
                  className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-xs font-semibold ${
                    isUser
                      ? "bg-[#0891b2] text-white"
                      : "bg-[#0a2540] dark:bg-[#0b2540] border border-cyan-400/30 text-cyan-300"
                  }`}
                >
                  {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>

                <div className={`flex flex-col group ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      isUser
                        ? "bg-gradient-to-l from-[#0a2540] to-[#08223d] border border-cyan-400/30 text-white rounded-br-xs"
                        : m.error
                        ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 rounded-bl-xs"
                        : "bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 text-slate-800 dark:text-slate-200 rounded-bl-xs shadow-xs"
                    }`}
                  >
                    {m.text || (
                      <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0891b2] dark:bg-cyan-400 animate-pulse" />
                        <span>جارِ التفكير والتحليل...</span>
                      </span>
                    )}
                  </div>

                  {!isUser && m.text && !m.error && (
                    <button
                      onClick={() => handleCopy(m.id, m.text)}
                      className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-emerald-600 dark:text-emerald-400">تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>نسخ النص</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Error alert */}
      {errorMsg && (
        <div className="mb-2 p-2.5 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      {/* Input box */}
      <div className="shrink-0 pt-2 border-t border-[#cadce9] dark:border-[#163d61]">
        <div className="flex items-center gap-2 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-1.5 focus-within:border-[#0891b2] dark:focus-within:border-cyan-400 shadow-xs">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="اطلب صياغة تقرير، جدولة ورديات، أو استفساراً أمنياً من المساعد الذكي..."
            className="flex-1 bg-transparent px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />

          {isLoading ? (
            <button
              onClick={handleStop}
              className="p-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs cursor-pointer transition-colors"
            >
              <Square className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={() => handleSend()}
              disabled={!input.trim()}
              className="p-2 bg-[#0891b2] hover:bg-[#0284c7] disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-xs transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

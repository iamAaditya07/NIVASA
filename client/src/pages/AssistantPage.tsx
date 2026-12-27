import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bot,
  Check,
  ClipboardList,
  Copy,
  CreditCard,
  FileText,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Utensils,
  Wrench,
} from 'lucide-react';
import { Badge, Button, Card, PageHeader } from '../components/ui';
import { TiltCard } from '../components/ui/motion';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

interface AssistantAction {
  label: string;
  to: string;
}

interface ChatMessage {
  id: number;
  role: 'assistant' | 'user';
  text: string;
  source?: string;
  model?: string;
  actions?: AssistantAction[];
  followUps?: string[];
  timestamp: string;
}

const STARTER_CARDS = [
  {
    icon: Utensils,
    category: 'Dining',
    prompt: 'What is on today’s mess menu and what about tomorrow?',
  },
  {
    icon: CreditCard,
    category: 'Fees',
    prompt: 'Summarize my pending hostel fees and due dates',
  },
  {
    icon: ClipboardList,
    category: 'Outpass & Gate',
    prompt: 'What is my outpass status, Face ID status, and curfew?',
  },
  {
    icon: Wrench,
    category: 'Maintenance',
    prompt: 'Show my active complaints and their latest updates',
  },
  {
    icon: FileText,
    category: 'Notices & Items',
    prompt: 'Any important hostel notices or open lost & found items?',
  },
];

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** Lightweight safe Markdown formatter (bold + bullets + inline code) */
function renderFormatted(text: string): ReactNode {
  const renderInline = (line: string, keyPrefix: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={`${keyPrefix}-${i}`} className="font-semibold text-[#1f1b16]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={`${keyPrefix}-${i}`}
            className="rounded bg-[#ebe1d2] px-1.5 py-0.5 font-mono text-[12px] text-[#234b5a]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <span key={`${keyPrefix}-${i}`}>{part}</span>;
    });
  };

  const lines = text.split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="h-2" />;
    if (/^([•*-])\s+/.test(trimmed)) {
      const content = trimmed.replace(/^([•*-])\s+/, '');
      return (
        <div key={idx} className="flex items-start gap-2 pl-0.5">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#e7a855]" />
          <span className="flex-1">{renderInline(content, `b-${idx}`)}</span>
        </div>
      );
    }
    return <p key={idx}>{renderInline(line, `p-${idx}`)}</p>;
  });
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export default function AssistantPage() {
  const { user } = useAuth();
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const welcomeMessage = (): ChatMessage => ({
    id: Date.now(),
    role: 'assistant',
    text: `Hi ${user?.fullName.split(' ')[0] ?? 'there'}! I’m your **NIVASA AI Assistant**, connected to live hostel records. Ask me anything about menus, dues, outpasses, Face ID, maintenance, or notices — I’ll remember the conversation for follow-ups.`,
    source: 'SYSTEM',
    followUps: ['What is for dinner tonight?', 'Do I have pending fees?', 'Check my Face ID & curfew'],
    actions: [],
    timestamp: nowTime(),
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => [welcomeMessage()]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [aiStatus, setAiStatus] = useState<{ aiEnabled: boolean; model: string; mode: string } | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  useEffect(() => {
    apiRequest<{ aiEnabled: boolean; model: string; mode: string }>('/api/assistant/status')
      .then(setAiStatus)
      .catch(() => setAiStatus(null));
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const history = messages
      .filter((m) => m.source !== 'SYSTEM')
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg: ChatMessage = {
      id: Date.now(),
      role: 'user',
      text: trimmed,
      timestamp: nowTime(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await apiRequest<{
        reply: string;
        followUps?: string[];
        actions?: AssistantAction[];
        source: string;
        model?: string;
      }>('/api/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed, history }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          text: res.reply,
          followUps: res.followUps ?? [],
          actions: res.actions ?? [],
          source: res.source,
          model: res.model,
          timestamp: nowTime(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          text: 'Sorry, I ran into a temporary issue reaching the server. Please try again.',
          timestamp: nowTime(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const copyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text.replace(/\*\*/g, ''));
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const toggleVoice = () => {
    if (!speechSupported) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as Record<string, new () => SpeechRecognitionLike>;
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) return;
    const rec = new SpeechCtor();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript ?? '';
      if (spoken.trim()) {
        setInput(spoken);
        void sendMessage(spoken);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const resetChat = () => {
    setMessages([welcomeMessage()]);
    setInput('');
  };

  const showStarterGrid = messages.length <= 1;
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

  return (
    <div className="space-y-5">
      <PageHeader
        title="NIVASA AI Assistant"
        description="Conversational hostel concierge grounded in real-time mess, fee, outpass, maintenance, and notice records."
        actions={
          <Button variant="outline" size="sm" onClick={resetChat}>
            <RotateCcw className="h-3.5 w-3.5" /> New Chat
          </Button>
        }
      />

      <Card className="flex h-[70vh] min-h-[500px] flex-col overflow-hidden border-[#ded0bb] shadow-lg shadow-[#1f1b16]/6">
        {/* Top Assistant Status Bar */}
        <div className="flex items-center justify-between border-b border-[#efe9df] bg-[#fcfaf6] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#234b5a] to-[#152f39] text-[#e7a855] shadow-sm">
              <Bot className="h-4.5 w-4.5" />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#fcfaf6] bg-emerald-500" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#1f1b16]">NIVASA Concierge</p>
              <p className="text-[11px] text-emerald-700">
                {aiStatus?.aiEnabled ? `Live · ${aiStatus.model} + Hostel Context` : 'Connected to live hostel records'}
              </p>
            </div>
          </div>
          <Badge tone={aiStatus?.aiEnabled ? 'amber' : 'indigo'}>
            <Sparkles className="h-3 w-3" />
            {aiStatus?.aiEnabled ? 'Gemini AI Active' : 'Smart Engine'}
          </Badge>
        </div>

        {/* Message Stream */}
        <div className="flex-1 space-y-5 overflow-y-auto bg-[#f5efe6]/35 px-4 py-5 sm:px-6">
          {messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <div
                key={m.id}
                className={`animate-depth-up flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div className={`group flex max-w-[88%] items-end gap-2 sm:max-w-[78%] ${isUser ? 'flex-row-reverse' : ''}`}>
                  {!isUser && (
                    <div className="mb-1 hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#234b5a] text-[#e7a855] sm:flex">
                      <Bot className="h-3.5 w-3.5" />
                    </div>
                  )}

                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-1.5 shadow-xs ${
                      isUser
                        ? 'rounded-br-sm bg-[#234b5a] text-[#fcfaf6]'
                        : 'rounded-bl-sm border border-[#e1d7c8] bg-[#fffdf9] text-[#2e2720]'
                    }`}
                  >
                    {isUser ? m.text : renderFormatted(m.text)}

                    {/* Quick navigation action chips inside assistant messages */}
                    {!isUser && m.actions && m.actions.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2.5">
                        {m.actions.map((act) => (
                          <Link
                            key={`${m.id}-${act.to}-${act.label}`}
                            to={act.to}
                            className="inline-flex items-center gap-1 rounded-full border border-[#234b5a]/25 bg-[#ebe1d2]/60 px-3 py-1 text-[11px] font-semibold text-[#234b5a] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#234b5a] hover:text-[#fcfaf6]"
                          >
                            {act.label}
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  {!isUser && (
                    <button
                      type="button"
                      onClick={() => void copyMessage(m)}
                      title="Copy reply"
                      className="mb-1 rounded-lg p-1.5 text-[#938574] opacity-0 transition hover:bg-[#ebe1d2] hover:text-[#234b5a] group-hover:opacity-100 cursor-pointer"
                    >
                      {copiedId === m.id ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>

                <div className={`mt-1 flex items-center gap-2 px-1 text-[10px] text-[#938574] ${!isUser ? 'sm:ml-9' : ''}`}>
                  <span>{m.timestamp}</span>
                  {!isUser && m.source === 'GEMINI_AI' && (
                    <span className="font-medium text-[#8f6b43]">· Gemini AI</span>
                  )}
                </div>
              </div>
            );
          })}

          {/* Starter 3D Prompt Cards on fresh conversation */}
          {showStarterGrid && !sending && (
            <div className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3">
              {STARTER_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <TiltCard
                    key={card.category}
                    maxRx={4}
                    maxRy={5}
                    className="rounded-xl border border-[#ded0bb] bg-[#fffdf9] shadow-xs transition-[border-color,box-shadow] hover:border-[#234b5a]/40 hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => void sendMessage(card.prompt)}
                      className="group flex h-full w-full flex-col items-start p-3.5 text-left cursor-pointer"
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#234b5a]">
                          <Icon className="h-3.5 w-3.5 text-[#c98a35]" />
                          {card.category}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#938574] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#234b5a]" />
                      </div>
                      <p className="mt-1.5 text-xs leading-snug text-[#564a3e]">{card.prompt}</p>
                    </button>
                  </TiltCard>
                );
              })}
            </div>
          )}

          {/* Animated Typing Indicator */}
          {sending && (
            <div className="animate-depth-up flex items-end gap-2">
              <div className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#234b5a] text-[#e7a855] sm:flex">
                <Bot className="h-3.5 w-3.5" />
              </div>
              <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#e1d7c8] bg-[#fffdf9] px-4 py-3 text-xs text-[#706253]">
                <span className="flex gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#234b5a] animate-bounce [animation-delay:-0.25s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#c98a35] animate-bounce [animation-delay:-0.12s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#234b5a] animate-bounce" />
                </span>
                <span>Thinking with live hostel context…</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Dynamic Follow-Up Chips + Input Bar */}
        <div className="border-t border-[#efe9df] bg-[#fffdf9] px-4 py-3 sm:px-5">
          {!sending && lastAssistant?.followUps && lastAssistant.followUps.length > 0 && (
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-[#938574]">
                Follow up:
              </span>
              {lastAssistant.followUps.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => void sendMessage(f)}
                  className="rounded-full border border-[#ded0bb] bg-[#f5efe6] px-3 py-1 text-[11px] font-medium text-[#42382f] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#234b5a]/45 hover:bg-[#ebe1d2] hover:text-[#234b5a] cursor-pointer"
                >
                  {f}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={onSubmit} className="flex items-center gap-2">
            <input
              type="text"
              placeholder={listening ? 'Listening… speak your question' : 'Ask anything about your hostel…'}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 rounded-xl border border-[#ded0bb] bg-[#fcfaf6] px-4 py-2.5 text-sm text-[#1f1b16] placeholder:text-[#938574] transition-all focus:border-[#234b5a] focus:outline-none focus:ring-3 focus:ring-[#234b5a]/14"
            />
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoice}
                title={listening ? 'Stop voice input' : 'Ask with voice'}
                aria-label={listening ? 'Stop voice input' : 'Ask with voice'}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                  listening
                    ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700'
                    : 'border-[#ded0bb] bg-[#fcfaf6] text-[#564a3e] hover:border-[#234b5a]/45 hover:text-[#234b5a]'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <Button type="submit" loading={sending} className="h-10 px-4">
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}

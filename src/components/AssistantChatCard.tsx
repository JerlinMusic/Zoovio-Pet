import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  RotateCcw,
  Send,
  Stethoscope,
  User,
} from 'lucide-react';

export type ChatbotRole = 'orientacion_clinica' | 'vacunas_nutricion' | 'consulta_rapida';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'model';
  text: string;
  timeLabel: string;
}

export interface PetChatContext {
  name: string;
  species: string;
  age: string;
  weight: string;
  vaccineAlerts: string[];
  recentEntries: string[];
}

interface AssistantChatCardProps {
  petContext: PetChatContext;
  getAuthToken?: () => Promise<string | null | undefined>;
}

const ROLE_OPTIONS: Array<{ value: ChatbotRole; label: string; helper: string }> = [
  {
    value: 'orientacion_clinica',
    label: 'Orientación veterinaria',
    helper: 'Analiza historial, síntomas y preguntas para tu próxima consulta.',
  },
  {
    value: 'vacunas_nutricion',
    label: 'Vacunas y nutrición',
    helper: 'Revisa refuerzos de vacunas, control de peso y alimentación.',
  },
  {
    value: 'consulta_rapida',
    label: 'Respuesta rápida',
    helper: 'Indicaciones breves y directas para dudas cotidianas.',
  },
];

function formatNowTimeLabel(): string {
  try {
    return new Date().toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return new Date().toISOString().slice(11, 16);
  }
}

function renderFormattedChatLines(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const cleanLine = line.replace(/^#{1,3}\s+/, '');
    const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);
    const renderedParts = parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return <strong key={idx}>{part.slice(2, -2)}</strong>;
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });

    if (!cleanLine.trim()) {
      return <div key={lineIdx} className="chat-msg-spacer" aria-hidden="true" />;
    }

    return (
      <p key={lineIdx} className="chat-msg-para">
        {renderedParts}
      </p>
    );
  });
}

export const AssistantChatCard: React.FC<AssistantChatCardProps> = ({
  petContext,
  getAuthToken,
}) => {
  const [selectedRole, setSelectedRole] = useState<ChatbotRole>('orientacion_clinica');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedPrompt, setLastFailedPrompt] = useState('');
  const threadRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const sendMessageText = async (rawText: string, appendUserBubble = true) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessageItem = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timeLabel: formatNowTimeLabel(),
    };

    const nextMessages = appendUserBubble ? [...messages, userMsg] : [...messages];
    if (appendUserBubble) {
      setMessages(nextMessages);
      setInput('');
    }
    setError('');
    setLastFailedPrompt('');
    setSending(true);

    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          role: selectedRole,
          petContext,
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (!response.ok || !data.reply) {
        throw new Error(data.error || 'No se pudo obtener respuesta del asistente.');
      }

      const modelMsg: ChatMessageItem = {
        id: `m_${Date.now()}`,
        role: 'model',
        text: data.reply,
        timeLabel: formatNowTimeLabel(),
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      setLastFailedPrompt(trimmed);
      setError(err instanceof Error ? err.message : 'No se pudo conectar con el asistente.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessageText(input, true);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessageText(input, true);
    }
  };

  const activeRoleMeta =
    ROLE_OPTIONS.find((opt) => opt.value === selectedRole) ?? ROLE_OPTIONS[0];

  const starterPrompts = [
    `¿Qué vacunas o controles debo priorizar para ${petContext.name}?`,
    `Analiza el peso y crecimiento actual de ${petContext.name}`,
    `¿Qué preguntas me recomiendas llevar a la próxima cita veterinaria?`,
  ];

  return (
    <section className="card chat-card" id="assistantChat" aria-labelledby="assistantTitle">
      {/* Chat Header */}
      <div className="chat-header-bar">
        <div className="chat-header-identity">
          <div className="chat-bot-avatar" aria-hidden="true">
            <Stethoscope size={20} />
          </div>
          <div className="chat-header-text">
            <h2 id="assistantTitle">Asistente veterinario</h2>
            <p className="muted chat-subtitle">
              Chat de orientación · {petContext.name} ({petContext.species})
              {petContext.weight && petContext.weight !== 'Sin peso'
                ? ` · ${petContext.weight}`
                : ''}
            </p>
          </div>
        </div>

        <div className="chat-header-actions">
          {messages.length > 0 ? (
            <button
              type="button"
              className="pp-btn alt chat-reset-btn"
              disabled={sending}
              onClick={() => {
                setMessages([]);
                setError('');
                setLastFailedPrompt('');
                inputRef.current?.focus();
              }}
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>Nueva charla</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Role Mode Switcher */}
      <div className="chat-mode-strip" role="group" aria-label="Enfoque del asistente veterinario">
        <div className="chat-mode-tabs">
          {ROLE_OPTIONS.map((opt) => {
            const active = selectedRole === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`chat-mode-tab ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => setSelectedRole(opt.value)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="muted chat-mode-helper">{activeRoleMeta.helper}</p>
      </div>

      {/* Chat Conversation Viewport */}
      <div ref={threadRef} className="chat-thread" aria-live="polite" aria-busy={sending}>
        <div className="chat-session-divider">
          <span>Conversación activa sobre {petContext.name}</span>
        </div>

        {/* Initial Assistant Greeting Bubble */}
        <article className="chat-bubble-row is-model">
          <div className="chat-msg-avatar is-model" aria-hidden="true">
            <Bot size={16} />
          </div>
          <div className="chat-msg chat-msg-model">
            <div className="chat-msg-head">
              <span className="chat-msg-author">{activeRoleMeta.label}</span>
              <span className="chat-msg-time tabular-nums">Ahora</span>
            </div>
            <div className="chat-msg-body">
              <p className="chat-msg-para">
                Hola, estoy revisando el expediente activo de <strong>{petContext.name}</strong>.
                Cuéntame qué síntomas, dudas sobre vacunas, alimentación o cuidados quieres
                consultar.
              </p>
            </div>
          </div>
        </article>

        {/* Quick Starter Replies when idle */}
        {messages.length === 0 ? (
          <div className="chat-quick-replies" aria-label="Preguntas sugeridas">
            {starterPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="chat-suggestion-chip"
                disabled={sending}
                onClick={() => void sendMessageText(prompt, true)}
              >
                <span>{prompt}</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <article
                key={msg.id}
                className={`chat-bubble-row ${isUser ? 'is-user' : 'is-model'}`}
              >
                {!isUser ? (
                  <div className="chat-msg-avatar is-model" aria-hidden="true">
                    <Bot size={16} />
                  </div>
                ) : null}
                <div className={`chat-msg ${isUser ? 'chat-msg-user' : 'chat-msg-model'}`}>
                  <div className="chat-msg-head">
                    <span className="chat-msg-author">
                      {isUser ? 'Tú' : activeRoleMeta.label}
                    </span>
                    <span className="chat-msg-time tabular-nums">{msg.timeLabel}</span>
                  </div>
                  <div className="chat-msg-body">{renderFormattedChatLines(msg.text)}</div>
                </div>
                {isUser ? (
                  <div className="chat-msg-avatar is-user" aria-hidden="true">
                    <User size={15} />
                  </div>
                ) : null}
              </article>
            );
          })
        )}

        {sending ? (
          <article className="chat-bubble-row is-model">
            <div className="chat-msg-avatar is-model" aria-hidden="true">
              <Bot size={16} />
            </div>
            <div className="chat-msg chat-msg-model chat-msg-typing">
              <div className="chat-typing-row">
                <span className="chat-typing-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span className="muted">Analizando consulta…</span>
              </div>
            </div>
          </article>
        ) : null}
      </div>

      {error ? (
        <div role="alert" className="chat-error-bar">
          <span>{error}</span>
          {lastFailedPrompt ? (
            <button
              type="button"
              className="pp-btn alt chat-retry-btn"
              disabled={sending}
              onClick={() => void sendMessageText(lastFailedPrompt, false)}
            >
              Reintentar
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Chat Composer */}
      <form className="chat-form" onSubmit={handleSubmit}>
        <textarea
          ref={inputRef}
          className="pp-textarea chat-composer-input"
          rows={1}
          maxLength={2500}
          aria-label="Escribe tu pregunta para el asistente veterinario"
          placeholder={`Escribe un mensaje sobre ${petContext.name}…`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleComposerKeyDown}
          disabled={sending}
        />
        <button
          type="submit"
          className="pp-btn chat-send-btn"
          disabled={sending || !input.trim()}
          aria-label={sending ? 'Enviando mensaje' : 'Enviar mensaje'}
        >
          <Send size={16} aria-hidden="true" />
          <span>{sending ? 'Enviando…' : 'Enviar'}</span>
        </button>
      </form>
      <p className="muted chat-disclaimer-line">
        Orientación informativa basada en el expediente activo. No reemplaza valoración presencial.
      </p>
    </section>
  );
};

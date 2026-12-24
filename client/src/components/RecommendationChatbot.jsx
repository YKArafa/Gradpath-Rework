import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import api from '../services/api';

function renderInlineSegments(text) {
  if (!text) return null;
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} style={{ fontWeight: 700, color: '#111827' }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          style={{
            background: '#edf4ef',
            color: '#1a4731',
            padding: '1px 5px',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 600,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedMessage(text) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let currentBullets = [];

  const flushBullets = (keyPrefix) => {
    if (currentBullets.length === 0) return;
    blocks.push(
      <ul
        key={`${keyPrefix}-ul`}
        style={{
          margin: '4px 0 8px 0',
          paddingLeft: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}
      >
        {currentBullets.map((item, bIdx) => (
          <li key={bIdx} style={{ lineHeight: 1.45 }}>
            {renderInlineSegments(item)}
          </li>
        ))}
      </ul>
    );
    currentBullets = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushBullets(`line-${idx}`);
      return;
    }
    if (/^[-*•]\s+/.test(trimmed)) {
      currentBullets.push(trimmed.replace(/^[-*•]\s+/, ''));
    } else {
      flushBullets(`line-${idx}`);
      blocks.push(
        <p key={`p-${idx}`} style={{ margin: '0 0 6px 0', lineHeight: 1.5 }}>
          {renderInlineSegments(trimmed)}
        </p>
      );
    }
  });
  flushBullets('end');

  return blocks.length > 0 ? blocks : text;
}

export default function RecommendationChatbot({
  studentId,
  recommendations,
  recommendationMode,
  includeSummer,
  isOpen,
  onToggle,
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    setMessages([]);
    setInput('');
    setChatError('');
  }, [studentId, recommendationMode, includeSummer, recommendations]);

  useEffect(() => {
    if (isOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, isOpen]);

  const starterPrompts = useMemo(() => {
    const prompts = ['Why are my courses recommended in this order?'];
    if (recommendationMode === 'general') {
      prompts.push('Which courses are most important to take early?');
    } else {
      prompts.push("Why were my next semester's courses chosen for me?");
    }
    if (recommendations?.selected_electives?.length > 0) {
      prompts.push('Why were these specific electives chosen for me?');
    }
    prompts.push("Why isn't a later course scheduled earlier?");
    return prompts;
  }, [recommendationMode, recommendations]);

  if (!recommendations || !studentId) {
    return null;
  }

  const semesterCount = recommendations.semesters?.length || 0;
  const modeLabel = recommendationMode === 'general' ? 'General' : 'Personalized';

  const sendMessage = async (textToSend) => {
    const trimmed = String(textToSend || '').trim();
    if (!trimmed || isSending) return;

    const nextMessages = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setChatError('');
    setIsSending(true);

    try {
      const { ai_context: aiCtx, ...recWithoutAiCtx } = recommendations;
      const response = await api.students.chatAboutRecommendations(studentId, {
        messages: nextMessages,
        ai_context: aiCtx || null,
        recommendation: recWithoutAiCtx,
      });

      setMessages((prev) => [
        ...prev,
        { role: 'model', content: response?.reply || 'No explanation was returned.' },
      ]);
    } catch (err) {
      setChatError(err.message || 'Failed to get an explanation from the AI advisor.');
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={onToggle}
        style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          zIndex: 1000,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '9px',
          padding: '12px 20px',
          borderRadius: '999px',
          border: '1px solid #163d2a',
          background: '#1a4731',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 700,
          cursor: 'pointer',
          boxShadow: '0 10px 25px rgba(26, 71, 49, 0.28)',
        }}
      >
        <MessageSquare size={18} />
        <span>Ask AI Advisor</span>
      </button>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 1000,
        width: 'min(440px, calc(100vw - 32px))',
        height: 'min(580px, calc(100vh - 96px))',
        background: '#ffffff',
        borderRadius: '16px',
        border: '1px solid #cce3d6',
        boxShadow: '0 18px 40px rgba(17, 24, 39, 0.18)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          background: '#1a4731',
          color: '#ffffff',
          padding: '14px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexShrink: 0,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={17} color="#bbf7d0" />
            <span style={{ fontSize: '15px', fontWeight: 800 }}>AI Recommendation Advisor</span>
          </div>
          <div
            style={{
              fontSize: '11.5px',
              color: '#d1fae5',
              marginTop: '3px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {recommendations.student_name} &bull; {modeLabel} &bull; {semesterCount} semester{semesterCount === 1 ? '' : 's'}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setChatError('');
              }}
              title="Clear conversation"
              style={{
                background: 'rgba(255, 255, 255, 0.14)',
                border: 'none',
                color: '#ffffff',
                borderRadius: '8px',
                padding: '6px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <RotateCcw size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={onToggle}
            title="Close AI Advisor"
            style={{
              background: 'rgba(255, 255, 255, 0.14)',
              border: 'none',
              color: '#ffffff',
              borderRadius: '8px',
              padding: '6px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Messages Body */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '14px',
          background: '#f5f9f6',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        {messages.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #d3dfd8',
                borderRadius: '12px',
                padding: '12px 14px',
                fontSize: '13px',
                color: '#374151',
                lineHeight: 1.5,
              }}
            >
              Ask me anything about <strong>{recommendations.student_name}</strong>&rsquo;s recommended courses, prerequisites, electives, or semester order. I&rsquo;m here to help you understand your graduation plan.
            </div>

            <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#556960', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Suggested Questions
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {starterPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  disabled={isSending}
                  style={{
                    textAlign: 'left',
                    background: '#eaf4ee',
                    color: '#1a4731',
                    border: '1px solid #cce3d6',
                    borderRadius: '10px',
                    padding: '8px 11px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: isSending ? 'not-allowed' : 'pointer',
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  justifyContent: isUser ? 'flex-end' : 'flex-start',
                }}
              >
                <div
                  style={{
                    maxWidth: '88%',
                    padding: '10px 13px',
                    borderRadius: isUser ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                    background: isUser ? '#1a4731' : '#ffffff',
                    color: isUser ? '#ffffff' : '#1f2937',
                    border: isUser ? 'none' : '1px solid #dce7e0',
                    fontSize: '13px',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
                    wordBreak: 'break-word',
                  }}
                >
                  {isUser ? msg.content : renderFormattedMessage(msg.content)}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div
              style={{
                padding: '10px 13px',
                borderRadius: '14px 14px 14px 4px',
                background: '#ffffff',
                border: '1px solid #dce7e0',
                fontSize: '12.5px',
                color: '#556960',
                fontStyle: 'italic',
              }}
            >
              Reviewing your academic plan...
            </div>
          </div>
        )}

        {chatError && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              borderRadius: '10px',
              padding: '9px 12px',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{chatError}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div
        style={{
          padding: '10px 12px',
          background: '#ffffff',
          borderTop: '1px solid #e1ebe4',
          display: 'flex',
          alignItems: 'flex-end',
          gap: '8px',
          flexShrink: 0,
        }}
      >
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask why a course was recommended or placed in a semester..."
          disabled={isSending}
          style={{
            flex: 1,
            resize: 'none',
            padding: '8px 10px',
            borderRadius: '10px',
            border: '1px solid #d3dfd8',
            fontSize: '13px',
            fontFamily: 'inherit',
            outline: 'none',
            lineHeight: 1.4,
          }}
        />
        <button
          type="button"
          onClick={() => sendMessage(input)}
          disabled={isSending || !input.trim()}
          style={{
            padding: '10px 12px',
            borderRadius: '10px',
            border: 'none',
            background: isSending || !input.trim() ? '#a7bfb1' : '#1a4731',
            color: '#ffffff',
            cursor: isSending || !input.trim() ? 'not-allowed' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
          title="Send message"
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
}

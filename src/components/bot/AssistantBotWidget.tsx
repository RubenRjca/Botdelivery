'use client';

import { useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import type { UserRole } from '@/lib/types';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
}

export function AssistantBotWidget({
  userName,
  role,
}: {
  userName?: string | null;
  role: UserRole;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const widgetRef = useRef<HTMLDivElement>(null);

  const displayName =
    userName?.trim() ||
    (role === 'comercio'
      ? 'Comercio'
      : role === 'motorizado'
        ? 'Motorizado'
        : 'Cliente');

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: `¡Hola ${displayName}! Soy el Asistente de Bot Domicilio. ¿En qué te puedo ayudar hoy?`,
    },
  ]);

  useEffect(() => {
    if (!isExpanded || isOpen) return;
    const handleOutsidePointer = (e: PointerEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
        setIsOpen(true);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [isExpanded, isOpen]);

  const handleBotButtonClick = () => {
    if (isOpen) {
      setIsOpen(false);
      setIsExpanded(false);
      return;
    }
    setIsExpanded((prev) => !prev);
  };

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    const botReply: ChatMessage = {
      id: `b-${Date.now() + 1}`,
      sender: 'bot',
      text:
        role === 'comercio'
          ? 'Recibido. Puedes gestionar tus despachos desde el panel o escribirnos cualquier duda operativa.'
          : role === 'motorizado'
            ? 'Recibido. Mantén tu disponibilidad activa para recibir ofertas cercanas en tiempo real.'
            : 'Recibido. Estamos listos para ayudarte con tu envío o pedido en tiempo real.',
    };
    setMessages((prev) => [...prev, userMsg, botReply]);
    setInput('');
  };

  return (
    <>
      <div
        ref={widgetRef}
        className="fixed bottom-20 right-4 z-50 flex items-center gap-2 md:bottom-6 md:right-6"
      >
        {isExpanded && !isOpen && (
          <button
            type="button"
            onClick={() => {
              setIsExpanded(false);
              setIsOpen(true);
            }}
            className="touch-manipulation rounded-2xl border border-[#0056A4]/30 bg-[#030303] px-4 py-2.5 text-left text-xs font-bold text-white shadow-2xl transition-all duration-200 hover:bg-[#0056A4]"
          >
            Hola {displayName} ¿Comenzamos un Chat?
          </button>
        )}

        <button
          type="button"
          onClick={handleBotButtonClick}
          aria-label="Asistente Bot Domicilio"
          className="touch-manipulation select-none flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#0056A4] bg-[#030303] text-white shadow-2xl transition-all duration-200 hover:bg-[#0056A4] animate-bot-float"
        >
          <img
            src="/brand/isotipo.png"
            alt="Bot Domicilio"
            draggable={false}
            className="pointer-events-none h-10 w-10 rounded-full bg-white p-1 object-contain select-none"
          />
        </button>
      </div>

      {isOpen && (
        <div className="bd-modal items-end sm:items-center sm:p-4 backdrop-blur-sm z-50">
          <div className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[#0056A4]/30 bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between bg-[#030303] px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <img
                  src="/brand/isotipo.png"
                  alt="Bot"
                  draggable={false}
                  className="h-10 w-10 rounded-2xl bg-white p-1 object-contain select-none"
                />
                <div>
                  <h3 className="text-sm font-bold">Asistente Bot Domicilio</h3>
                  <p className="text-[11px] text-blue-300 capitalize">{role}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsExpanded(false);
                }}
                aria-label="Cerrar chat"
                className="rounded-lg p-1.5 text-neutral-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F7FA]">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      m.sender === 'user'
                        ? 'bg-[#0056A4] text-white'
                        : 'bg-white text-[#262626] border border-neutral-200 shadow-sm'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={sendMessage}
              className="flex items-center gap-2 border-t bg-white p-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Escribe tu mensaje..."
                className="bd-inp flex-1"
              />
              <button
                type="submit"
                aria-label="Enviar"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0056A4] text-white hover:bg-[#0A6FD1] transition"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

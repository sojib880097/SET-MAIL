import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Copy, Sparkles, X } from 'lucide-react';
import type { EmailMessage } from '../types';

interface FloatingSetBubbleProps {
  visible: boolean;
  currentEmail: string;
  messages: EmailMessage[];
  latestOtp: string;
  hasUnreadOtp: boolean;
  pulseKey: number;
  onTapSet: () => void;
  onCopyText: (value: string, label: string) => void;
}

export const FloatingSetBubble: React.FC<FloatingSetBubbleProps> = ({
  visible,
  currentEmail,
  messages,
  latestOtp,
  hasUnreadOtp,
  pulseKey,
  onTapSet,
  onCopyText,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    longPressed: false,
    startX: 0,
    startY: 0,
    initialLeft: 0,
    initialTop: 0,
  });
  const [pos, setPos] = useState<{ left: number | null; top: number }>({
    left: null,
    top: 200,
  });
  const [pulsing, setPulsing] = useState(false);
  const [miniInboxOpen, setMiniInboxOpen] = useState(false);
  const [otpToastVisible, setOtpToastVisible] = useState(false);
  const prevOtpRef = useRef('');

  useEffect(() => {
    if (pulseKey === 0) return;
    setPulsing(true);
    const timer = window.setTimeout(() => setPulsing(false), 400);
    return () => window.clearTimeout(timer);
  }, [pulseKey]);

  useEffect(() => {
    if (!latestOtp) {
      prevOtpRef.current = '';
      setOtpToastVisible(false);
      return;
    }
    if (latestOtp !== prevOtpRef.current) {
      prevOtpRef.current = latestOtp;
      setOtpToastVisible(true);
      const timer = window.setTimeout(() => setOtpToastVisible(false), 8000);
      return () => window.clearTimeout(timer);
    }
  }, [latestOtp]);

  useEffect(() => {
    const clearLongPress = () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };

    const handleMove = (clientX: number, clientY: number) => {
      if (!dragRef.current.active || !wrapperRef.current) return;
      const dx = clientX - dragRef.current.startX;
      const dy = clientY - dragRef.current.startY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        dragRef.current.moved = true;
        clearLongPress();
      }
      const w = wrapperRef.current.offsetWidth || 56;
      const h = wrapperRef.current.offsetHeight || 56;
      const maxX = window.innerWidth - w - 8;
      const maxY = window.innerHeight - h - 8;
      setPos({
        left: Math.max(8, Math.min(maxX, dragRef.current.initialLeft + dx)),
        top: Math.max(8, Math.min(maxY, dragRef.current.initialTop + dy)),
      });
    };

    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (!dragRef.current.active || e.touches.length === 0) return;
      handleMove(e.touches[0].clientX, e.touches[0].clientY);
    };

    const onEnd = () => {
      clearLongPress();
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      if (!dragRef.current.moved && !dragRef.current.longPressed) {
        onTapSet();
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      clearLongPress();
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [onTapSet]);

  if (!visible) return null;

  const beginDrag = (clientX: number, clientY: number) => {
    if (!wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    dragRef.current = {
      active: true,
      moved: false,
      longPressed: false,
      startX: clientX,
      startY: clientY,
      initialLeft: rect.left,
      initialTop: rect.top,
    };
    setPos({ left: rect.left, top: rect.top });

    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      if (dragRef.current.active && !dragRef.current.moved) {
        dragRef.current.longPressed = true;
        setMiniInboxOpen((prev) => !prev);
      }
    }, 450);
  };

  return (
    <>
      {otpToastVisible && latestOtp && (
        <button
          type="button"
          onClick={() => {
            onCopyText(latestOtp, 'OTP Copied');
            setOtpToastVisible(false);
          }}
          className="fixed bottom-20 left-1/2 z-[9998] flex min-h-[44px] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl border border-emerald-500/60 bg-[#0B0B0D]/95 px-4 py-2 font-mono text-xs font-extrabold text-emerald-400 shadow-2xl backdrop-blur-md transition active:scale-95"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>OTP {latestOtp} · Auto-Copied (Tap to copy)</span>
        </button>
      )}

      {miniInboxOpen && (
        <div className="fixed bottom-20 right-4 z-[9998] w-[calc(100vw-2rem)] max-w-xs rounded-2xl border border-[#F5B041]/50 bg-[#121216]/98 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <span className="text-xs font-extrabold text-[#F5B041]">
              SET MAIL · Floating Inbox
            </span>
            <button
              type="button"
              aria-label="Minimize floating inbox"
              onClick={() => setMiniInboxOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            onClick={() => onCopyText(currentEmail, 'Copied')}
            className="mt-2.5 cursor-pointer truncate rounded-xl border border-zinc-700 bg-[#0B0B0D] px-2.5 py-2 font-mono text-[11px] font-bold text-white"
          >
            {currentEmail}
          </div>

          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={onTapSet}
              className="flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#F5B041] px-2.5 py-1.5 text-[11px] font-extrabold text-[#0B0B0D]"
            >
              <Sparkles className="h-3 w-3" />
              <span>New SET</span>
            </button>
            <button
              type="button"
              onClick={() => onCopyText(currentEmail, 'Copied')}
              className="flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-[11px] font-bold text-[#F8C471]"
            >
              <Copy className="h-3 w-3" />
              <span>Copy Mail</span>
            </button>
          </div>

          {latestOtp && (
            <button
              type="button"
              onClick={() => onCopyText(latestOtp, 'OTP Copied')}
              className="mt-2 flex w-full items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-left"
            >
              <span className="font-mono text-xs font-extrabold text-emerald-400">
                OTP: {latestOtp}
              </span>
              <span className="text-[10px] font-bold text-white">Tap Copy</span>
            </button>
          )}

          <div className="mt-2.5 max-h-36 space-y-1.5 overflow-y-auto border-t border-zinc-800/80 pt-2">
            {messages.length === 0 ? (
              <p className="text-[11px] text-zinc-500">
                Waiting for emails &amp; OTP codes...
              </p>
            ) : (
              messages.slice(0, 4).map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() =>
                    onCopyText(msg.otp || msg.text || msg.intro, msg.otp ? 'OTP Copied' : 'Mail Copied')
                  }
                  className="w-full rounded-lg bg-[#0B0B0D] px-2.5 py-1.5 text-left transition hover:bg-zinc-900"
                >
                  <div className="truncate text-[11px] font-semibold text-white">
                    {msg.subject}
                  </div>
                  <div className="truncate text-[10px] text-zinc-400">
                    {msg.otp ? `Code: ${msg.otp} · Tap to copy` : msg.intro}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      <div
        ref={wrapperRef}
        className="fixed z-[9999] touch-none select-none"
        style={
          pos.left === null
            ? { top: `${pos.top}px`, right: '20px' }
            : { top: `${pos.top}px`, left: `${pos.left}px` }
        }
      >
        <button
          type="button"
          title="Tap for fresh SET mail · Long-press for Floating Inbox"
          aria-label="Floating SET button: tap to generate and copy fresh email, long-press to open floating inbox"
          onMouseDown={(e) => beginDrag(e.clientX, e.clientY)}
          onTouchStart={(e) => {
            if (e.touches.length > 0) {
              beginDrag(e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          className={`relative flex h-14 w-14 cursor-grab items-center justify-center rounded-full bg-gradient-to-br from-[#FAD7A0] via-[#F5B041] to-[#B7791F] p-[2.5px] shadow-[0_8px_28px_rgba(245,176,65,0.5)] transition-transform duration-150 active:scale-90 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FAD7A0] ${
            pulsing ? 'scale-110 ring-4 ring-[#FAD7A0]/80' : ''
          }`}
        >
          <span className="relative flex h-full w-full items-center justify-center rounded-full bg-[#0B0B0D]">
            <span className="text-[14px] font-extrabold tracking-wider text-[#F5B041]">
              SET
            </span>
            {hasUnreadOtp && (
              <span
                aria-label="New OTP copied"
                className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#0B0B0D] bg-emerald-400"
              />
            )}
          </span>
        </button>
      </div>
    </>
  );
};

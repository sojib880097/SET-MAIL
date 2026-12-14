import React from 'react';
import { Layers, X } from 'lucide-react';
import type { EmailMessage } from '../types';

interface EmailModalProps {
  message: EmailMessage | null;
  onClose: () => void;
  onCopyOtp: (otp: string) => void;
}

export const EmailDetailModal: React.FC<EmailModalProps> = ({
  message,
  onClose,
  onCopyOtp,
}) => {
  if (!message) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-700 bg-[#16161A] shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 bg-[#0B0B0D] px-4 py-3">
          <div className="min-w-0 pr-3">
            <h3 className="truncate text-sm font-bold text-white">
              {message.subject}
            </h3>
            <p className="truncate text-xs text-zinc-400">
              {message.from} · {message.time}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close email details"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] space-y-3 overflow-y-auto p-4">
          {message.otp && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3">
              <div>
                <span className="block text-[11px] font-bold text-emerald-400">
                  Extracted Verification Code
                </span>
                <span className="font-mono text-lg font-extrabold tracking-widest text-white">
                  {message.otp}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onCopyOtp(message.otp)}
                className="min-h-[40px] rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-[#0B0B0D] hover:bg-emerald-400"
              >
                Copy Code
              </button>
            </div>
          )}

          <div className="whitespace-pre-wrap rounded-xl border border-zinc-800 bg-[#0B0B0D] p-3.5 text-xs leading-relaxed text-zinc-300">
            {message.text || message.intro}
          </div>
        </div>
      </div>
    </div>
  );
};

interface PermissionModalProps {
  open: boolean;
  granted: boolean;
  onClose: () => void;
  onToggle: (allowed: boolean) => void;
  onAllowAndLaunch: () => void;
}

export const OverlayPermissionModal: React.FC<PermissionModalProps> = ({
  open,
  granted,
  onClose,
  onToggle,
  onAllowAndLaunch,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-zinc-700 bg-[#16161A] shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 pb-3 pt-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F5B041]/40 bg-[#F5B041]/15 text-[#F5B041]">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">
                Display over other apps
              </h3>
              <p className="text-xs text-zinc-400">
                Android System Permission · SET MAIL
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close permission dialog"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-[#0B0B0D] p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#F5B041] bg-[#0B0B0D] text-xs font-black text-[#F5B041]">
                SET
              </div>
              <div>
                <p className="text-xs font-bold text-white">
                  Allow display over other apps
                </p>
                <p className="text-[11px] text-zinc-400">
                  সব অ্যাপের ওপর গোল SET বাটন দেখাবে
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="Toggle display over other apps permission"
              checked={granted}
              onChange={(e) => onToggle(e.target.checked)}
              className="h-5 w-5 cursor-pointer accent-[#F5B041]"
            />
          </div>

          <p className="text-xs leading-relaxed text-zinc-400">
            এই পারমিশনটি অন করলে আপনার ফোনের স্ক্রিনে (Facebook, Chrome, TikTok সহ সব অ্যাপের ওপর) ছোট গোল{' '}
            <strong className="text-[#F5B041]">SET</strong> বাটনটি ভাসতে থাকবে, যেখান থেকে ১ ট্যাপে নতুন মেইল ও অটো OTP কোড নিতে পারবেন।
          </p>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl bg-zinc-800 py-2.5 text-xs font-bold text-zinc-300 transition hover:bg-zinc-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onAllowAndLaunch}
              className="min-h-[44px] flex-1 rounded-xl bg-[#F5B041] py-2.5 text-xs font-extrabold text-[#0B0B0D] transition hover:bg-[#F8C471]"
            >
              Allow &amp; Launch SET
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

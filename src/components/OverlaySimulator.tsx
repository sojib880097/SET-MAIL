import React, { useState } from 'react';
import { Info, Lock, Layers } from 'lucide-react';
import type { MockAppId } from '../types';

interface OverlaySimulatorProps {
  currentEmail: string;
  latestOtp: string;
  onActivateOverlay: () => void;
  onTriggerSimulatedOtp: () => void;
  onNotify: (msg: string, variant?: 'success' | 'info' | 'error') => void;
}

const APP_META: Record<
  Exclude<MockAppId, 'verify'>,
  { title: string; icon: string; bgClass: string }
> = {
  facebook: { title: 'Facebook Sign-Up', icon: 'f', bgClass: 'bg-blue-600' },
  tiktok: { title: 'TikTok Sign-Up', icon: '♪', bgClass: 'bg-pink-600' },
  instagram: { title: 'Instagram Sign-Up', icon: 'IG', bgClass: 'bg-amber-600' },
};

export const OverlaySimulator: React.FC<OverlaySimulatorProps> = ({
  currentEmail,
  latestOtp,
  onActivateOverlay,
  onTriggerSimulatedOtp,
  onNotify,
}) => {
  const [activeApp, setActiveApp] = useState<MockAppId>('facebook');
  const [simEmail, setSimEmail] = useState('');
  const [simOtp, setSimOtp] = useState('');

  const handlePasteEmail = () => {
    setSimEmail(currentEmail);
    onNotify('Pasted SET MAIL address', 'success');
  };

  const handleSendCode = () => {
    if (!simEmail.trim()) {
      setSimEmail(currentEmail);
    }
    setActiveApp('verify');
    onNotify('Sending verification OTP to SET MAIL...', 'info');
    window.setTimeout(() => {
      onTriggerSimulatedOtp();
    }, 900);
  };

  const handlePasteOtp = () => {
    if (latestOtp) {
      setSimOtp(latestOtp);
      onNotify('Pasted auto-copied OTP code', 'success');
    } else {
      onNotify('Waiting for OTP code...', 'info');
    }
  };

  const handleVerifyAccount = () => {
    const code = simOtp.trim();
    if (code) {
      onNotify(`Account verified with OTP ${code}`, 'success');
    } else {
      handlePasteOtp();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-zinc-800 bg-[#121216] p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-white">
                Multi-App Overlay Simulator
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                অন্য অ্যাপের ওপর গোল SET বাটন কীভাবে কাজ করে তা এখানে সরাসরি টেস্ট করুন। ভাসমান গোল বাটনে ট্যাপ করলেই সাথে সাথে নতুন মেইল কপি হবে।
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onActivateOverlay}
            className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B041] px-4 py-2.5 text-sm font-bold text-[#0B0B0D] transition hover:bg-[#F8C471] active:scale-[0.98]"
          >
            <Layers className="h-4 w-4" />
            <span>Show Floating SET Bubble</span>
          </button>

          <div className="mt-4 border-t border-zinc-800/80 pt-4 text-xs leading-relaxed text-zinc-400">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F5B041]" />
              <span>
                ডানপাশের অথবা স্ক্রিনের ভাসমান <strong className="text-[#F5B041]">SET</strong> বাটনটিতে ট্যাপ করে উপরের বক্সে Paste বাটনে ক্লিক করে যাচাই করুন।
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7">
        <div className="rounded-2xl border border-zinc-800 bg-[#0D0E12] p-5">
          <div className="mb-4 flex items-center justify-between text-xs text-zinc-400">
            <span>Simulated External App Screen</span>
            <span className="font-mono">Android Preview</span>
          </div>

          <div className="grid grid-cols-4 gap-2 mb-5">
            {(['facebook', 'tiktok', 'instagram', 'verify'] as MockAppId[]).map((id) => {
              const label =
                id === 'facebook'
                  ? 'Facebook'
                  : id === 'tiktok'
                  ? 'TikTok'
                  : id === 'instagram'
                  ? 'Instagram'
                  : 'OTP Box';
              const isSelected = activeApp === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveApp(id)}
                  className={`min-h-[44px] whitespace-nowrap rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                    isSelected
                      ? 'border-[#F5B041]/60 bg-[#F5B041]/15 text-[#F8C471]'
                      : 'border-zinc-800 bg-[#16161B] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {activeApp !== 'verify' ? (
            <div className="space-y-4 border-t border-zinc-800/80 pt-4">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl text-base font-extrabold text-white ${APP_META[activeApp].bgClass}`}
                >
                  {APP_META[activeApp].icon}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {APP_META[activeApp].title}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    External App · Paste Test Field
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="sim-email-input"
                  className="mb-1.5 block text-xs text-zinc-400"
                >
                  Enter Email Address
                </label>
                <div className="flex gap-2">
                  <input
                    id="sim-email-input"
                    type="text"
                    value={simEmail}
                    onChange={(e) => setSimEmail(e.target.value)}
                    placeholder="Tap gold SET circle -> Paste..."
                    className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-[#08080A] px-3 py-2 font-mono text-xs text-white focus:border-[#F5B041] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handlePasteEmail}
                    className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl bg-zinc-800 px-4 py-2 text-xs font-bold text-[#F8C471] transition hover:bg-zinc-700"
                  >
                    Paste
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSendCode}
                className="min-h-[44px] w-full rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-500 active:scale-[0.98]"
              >
                Send Verification Code to Email
              </button>
            </div>
          ) : (
            <div className="space-y-4 border-t border-zinc-800/80 pt-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Enter 6-Digit Code
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Auto-copies when verification mail arrives
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="sim-otp-input"
                  className="mb-1.5 block text-xs text-zinc-400"
                >
                  Verification OTP
                </label>
                <div className="flex gap-2">
                  <input
                    id="sim-otp-input"
                    type="text"
                    value={simOtp}
                    onChange={(e) => setSimOtp(e.target.value)}
                    placeholder="e.g. 849201"
                    className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-[#08080A] px-3 py-2 font-mono text-sm font-bold tracking-widest text-emerald-400 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handlePasteOtp}
                    className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-400 transition hover:bg-emerald-500/25"
                  >
                    Paste OTP
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleVerifyAccount}
                className="min-h-[44px] w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-500 active:scale-[0.98]"
              >
                Verify Account
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

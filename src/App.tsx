import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  Inbox,
  KeyRound,
  Layers,
  RotateCw,
  Shield,
  Sparkles,
} from 'lucide-react';
import { ApkBuilderStudio } from './components/ApkBuilderStudio';
import { FloatingSetBubble } from './components/FloatingSetBubble';
import { EmailDetailModal, OverlayPermissionModal } from './components/Modals';
import { OverlaySimulator } from './components/OverlaySimulator';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  buildSimulatedOtpEmail,
  createInstantFallbackAccount,
  createLiveMailTmAccount,
  fetchNewInboxMessages,
} from './services/mailService';
import type { EmailMessage, MainTab, TempAccount, ToastItem } from './types';
import { copyToClipboardSync } from './utils/clipboard';

const OVERLAY_PREF_KEY = 'setmail_overlay_active';

declare global {
  interface Window {
    AndroidOverlayBridge?: {
      requestOverlayPermission?: () => void;
      hasOverlayPermission?: () => boolean;
      copyText?: (label: string, value: string) => void;
    };
    onNativeOverlayPermission?: (granted: boolean) => void;
  }
}

function loadOverlayPref(): boolean {
  try {
    const saved = localStorage.getItem(OVERLAY_PREF_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
}

function saveOverlayPref(active: boolean): void {
  try {
    localStorage.setItem(OVERLAY_PREF_KEY, String(active));
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<MainTab>('inbox');
  const [account, setAccount] = useState<TempAccount>(() =>
    createInstantFallbackAccount(),
  );
  const [messages, setMessages] = useState<EmailMessage[]>([]);
  const [latestOtp, setLatestOtp] = useState('');
  const [autoCopyMail, setAutoCopyMail] = useState(true);
  const [autoCopyOtp, setAutoCopyOtp] = useState(true);
  const [clipboardCopiedLabel, setClipboardCopiedLabel] = useState(false);
  const [inlineCopied, setInlineCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [overlayVisible, setOverlayVisible] = useState<boolean>(() =>
    loadOverlayPref(),
  );
  const [overlayPermissionGranted, setOverlayPermissionGranted] = useState(true);
  const [permissionModalOpen, setPermissionModalOpen] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<EmailMessage | null>(null);
  const [hasUnreadOtp, setHasUnreadOtp] = useState(false);
  const [bubblePulseKey, setBubblePulseKey] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const standbyRef = useRef<TempAccount | null>(null);
  const preparingStandbyRef = useRef(false);
  const accountRef = useRef<TempAccount>(account);
  const messagesCountRef = useRef(0);
  const autoCopyOtpRef = useRef(autoCopyOtp);

  accountRef.current = account;
  messagesCountRef.current = messages.length;
  autoCopyOtpRef.current = autoCopyOtp;

  const pushToast = useCallback(
    (message: string, variant: 'success' | 'info' | 'error' = 'success') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 2600);
    },
    [],
  );

  const performCopy = useCallback(
    (text: string, label = 'Copied') => {
      if (!text) return;
      copyToClipboardSync(text);
      if (window.AndroidOverlayBridge?.copyText) {
        window.AndroidOverlayBridge.copyText(label, text);
      }
      setClipboardCopiedLabel(true);
      window.setTimeout(() => setClipboardCopiedLabel(false), 2000);
      pushToast(`${label}: ${text}`, 'success');
    },
    [pushToast],
  );

  const prepareStandby = useCallback(async () => {
    if (preparingStandbyRef.current || standbyRef.current) return;
    preparingStandbyRef.current = true;
    try {
      standbyRef.current = await createLiveMailTmAccount();
    } catch {
      standbyRef.current = null;
    } finally {
      preparingStandbyRef.current = false;
    }
  }, []);

  const applyNewAccount = useCallback(
    (nextAcc: TempAccount, shouldCopy: boolean) => {
      seenIdsRef.current.clear();
      setAccount(nextAcc);
      accountRef.current = nextAcc;
      setMessages([]);
      setLatestOtp('');
      setHasUnreadOtp(false);

      if (shouldCopy) {
        performCopy(nextAcc.email, 'Copied');
      }
    },
    [performCopy],
  );

  useEffect(() => {
    window.onNativeOverlayPermission = (granted: boolean) => {
      setOverlayPermissionGranted(granted);
    };

    let cancelled = false;
    (async () => {
      try {
        const liveAcc = await createLiveMailTmAccount();
        if (
          !cancelled &&
          messagesCountRef.current === 0 &&
          !accountRef.current.token
        ) {
          applyNewAccount(liveAcc, false);
        }
      } catch {
        // Keep instant fallback active
      }
      if (!cancelled) {
        prepareStandby();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyNewAccount, prepareStandby]);

  const handleIncomingMessages = useCallback(
    (newItems: EmailMessage[]) => {
      if (newItems.length === 0) return;
      setMessages((prev) => [...newItems, ...prev]);
      setHasUnreadOtp(true);

      const newestWithOtp = newItems.find((m) => m.otp);
      if (newestWithOtp) {
        setLatestOtp(newestWithOtp.otp);
        if (autoCopyOtpRef.current) {
          performCopy(newestWithOtp.otp, 'OTP Auto-Copied');
        } else {
          pushToast(`New OTP Code Received: ${newestWithOtp.otp}`, 'info');
        }
      } else {
        pushToast(`New Email from ${newItems[0].from}`, 'info');
      }
    },
    [performCopy, pushToast],
  );

  const pollInbox = useCallback(
    async (manual = false) => {
      if (manual) {
        setRefreshing(true);
        window.setTimeout(() => setRefreshing(false), 600);
      }

      const token = accountRef.current.token;
      if (!token) return;

      try {
        const fresh = await fetchNewInboxMessages(token, seenIdsRef.current);
        handleIncomingMessages(fresh);
      } catch {
        // Silent retry on next poll
      }
    },
    [handleIncomingMessages],
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      pollInbox(false);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [pollInbox]);

  const handleSetAction = useCallback(() => {
    let nextAcc: TempAccount;
    if (standbyRef.current) {
      nextAcc = standbyRef.current;
      standbyRef.current = null;
    } else {
      nextAcc = createInstantFallbackAccount();
    }

    applyNewAccount(nextAcc, autoCopyMail);
    setBubblePulseKey((k) => k + 1);
    prepareStandby();
  }, [applyNewAccount, autoCopyMail, prepareStandby]);

  const handleBubbleTap = useCallback(() => {
    saveOverlayPref(true);
    setOverlayVisible(true);
    handleSetAction();
  }, [handleSetAction]);

  const handleCopyCurrentEmail = () => {
    performCopy(account.email, 'Copied');
    setInlineCopied(true);
    window.setTimeout(() => setInlineCopied(false), 1400);
  };

  const handleSimulateOtp = useCallback(() => {
    const simMsg = buildSimulatedOtpEmail();
    handleIncomingMessages([simMsg]);
  }, [handleIncomingMessages]);

  const activateOverlayMode = () => {
    saveOverlayPref(true);
    if (window.AndroidOverlayBridge?.requestOverlayPermission) {
      window.AndroidOverlayBridge.requestOverlayPermission();
      return;
    }
    if (!overlayPermissionGranted) {
      setPermissionModalOpen(true);
      return;
    }
    setOverlayVisible(true);
    pushToast('Floating SET circle active across screen', 'success');
  };

  const handlePermissionToggle = (allowed: boolean) => {
    setOverlayPermissionGranted(allowed);
    if (allowed) {
      setPermissionModalOpen(false);
      setOverlayVisible(true);
      saveOverlayPref(true);
      pushToast('Overlay permission granted · SET circle active', 'success');
    } else {
      setOverlayVisible(false);
      saveOverlayPref(false);
      pushToast('Overlay permission disabled', 'info');
    }
  };

  const handleAllowAndLaunch = () => {
    if (window.AndroidOverlayBridge?.requestOverlayPermission) {
      window.AndroidOverlayBridge.requestOverlayPermission();
    }
    setOverlayPermissionGranted(true);
    setPermissionModalOpen(false);
    setOverlayVisible(true);
    saveOverlayPref(true);
    pushToast('Permission granted · Tap floating SET circle anytime', 'success');
  };

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 pb-20 lg:pb-10">
      {/* Persistent offscreen textarea for synchronous mobile clipboard copy */}
      <textarea
        id="sync-clipboard-helper"
        aria-hidden="true"
        tabIndex={-1}
        readOnly
        className="pointer-events-none fixed -left-[9999px] -top-[9999px] opacity-0"
      />

      {/* Top Toast Feed */}
      <div className="pointer-events-none fixed left-1/2 top-4 z-[120] flex w-[92%] max-w-sm -translate-x-1/2 flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-center gap-2.5 rounded-xl border bg-[#121216]/95 px-3.5 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-md ${
              toast.variant === 'error'
                ? 'border-red-500/70 text-red-300'
                : toast.variant === 'info'
                  ? 'border-zinc-700 text-emerald-400'
                  : 'border-[#F5B041]/70 text-[#FAD7A0]'
            }`}
          >
            <span className="truncate">{toast.message}</span>
          </div>
        ))}
      </div>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="bg-amber-500 px-4 py-1.5 text-center text-xs font-bold text-[#0B0B0D]">
          Offline Mode — Instant local addresses &amp; cached data active
        </div>
      )}

      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#0B0B0D]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('inbox');
            }}
            className="shrink-0 whitespace-nowrap text-lg font-extrabold tracking-tight text-white"
          >
            SET <span className="text-[#F5B041]">MAIL</span>
          </a>

          {/* Zone 2: Desktop Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-sm font-semibold md:flex"
          >
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              className={`shrink-0 whitespace-nowrap border-b-2 py-1 transition-colors ${
                activeTab === 'inbox'
                  ? 'border-[#F5B041] text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Inbox
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('overlay')}
              className={`shrink-0 whitespace-nowrap border-b-2 py-1 transition-colors ${
                activeTab === 'overlay'
                  ? 'border-[#F5B041] text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Overlay Demo
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('apk')}
              className={`shrink-0 whitespace-nowrap border-b-2 py-1 transition-colors ${
                activeTab === 'apk'
                  ? 'border-[#F5B041] text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Android APK
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={activateOverlayMode}
              className="min-h-[40px] shrink-0 whitespace-nowrap rounded-xl border border-[#F5B041]/50 bg-[#F5B041]/15 px-3.5 py-2 text-xs font-bold text-[#F8C471] transition hover:bg-[#F5B041]/25 active:scale-95"
            >
              Create Overlay
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Container */}
      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
        {activeTab === 'inbox' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column: Active Address, SET Button & Auto-Copy Controls */}
            <div className="space-y-5 lg:col-span-5">
              <section className="rounded-2xl border border-[#F5B041]/35 bg-[#121216] p-5">
                <div className="mb-3 flex items-center justify-between text-xs text-zinc-400">
                  <span>Temporary Address · Tap to copy</span>
                  <span className="font-mono text-emerald-400">
                    {account.isLiveApi ? 'Live API' : 'Instant'} ·{' '}
                    {clipboardCopiedLabel ? 'Copied' : 'Ready'}
                  </span>
                </div>

                {/* Email Display Box */}
                <div
                  onClick={handleCopyCurrentEmail}
                  className="flex min-h-[48px] cursor-pointer items-center justify-between gap-2 rounded-xl border border-zinc-700/80 bg-[#0B0B0D] px-3 py-2 transition hover:border-[#F5B041]/60"
                >
                  <input
                    id="current-email-display"
                    type="text"
                    readOnly
                    value={account.email}
                    aria-label="Current temporary email address"
                    className="w-full cursor-pointer select-all bg-transparent font-mono text-sm font-bold text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCopyCurrentEmail();
                    }}
                    className="flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-bold text-[#F8C471] transition hover:bg-[#F5B041] hover:text-[#0B0B0D]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{inlineCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {/* Primary SET + Create Overlay Actions */}
                <div className="mt-3.5 grid grid-cols-5 gap-2.5">
                  <button
                    type="button"
                    onClick={handleSetAction}
                    className="col-span-3 flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#F8C471] via-[#F5B041] to-[#D4AF37] px-4 py-3 text-base font-extrabold tracking-widest text-[#0B0B0D] shadow-[0_6px_20px_rgba(245,176,65,0.3)] transition hover:brightness-105 active:scale-95"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>SET</span>
                  </button>

                  <button
                    type="button"
                    onClick={activateOverlayMode}
                    className="col-span-2 flex min-h-[48px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#F5B041]/40 bg-[#1B1B22] px-3 py-3 text-xs font-bold text-[#F8C471] transition hover:bg-zinc-800 active:scale-95"
                  >
                    <Layers className="h-4 w-4 shrink-0" />
                    <span>Overlay</span>
                  </button>
                </div>

                {/* Permission Row (Separated by hairline divider, no nested bordered card) */}
                <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3.5">
                  <button
                    type="button"
                    onClick={() => setPermissionModalOpen(true)}
                    className="flex min-h-[40px] w-full items-center justify-between text-left text-xs transition hover:text-white"
                  >
                    <span className="flex items-center gap-2 text-zinc-300">
                      <Shield className="h-3.5 w-3.5 text-[#F5B041]" />
                      <span>Phone Overlay Permission</span>
                    </span>
                    <span
                      className={`font-semibold ${
                        overlayPermissionGranted
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {overlayPermissionGranted
                        ? 'Granted · Active'
                        : 'Tap to Allow'}
                    </span>
                  </button>
                </div>
              </section>

              {/* Auto-Copy Settings Card */}
              <section className="rounded-2xl border border-zinc-800 bg-[#121216] p-5">
                <div className="flex min-h-[44px] items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ClipboardCheck className="h-4 w-4 shrink-0 text-[#F5B041]" />
                    <div>
                      <p className="text-xs font-bold text-white">
                        Auto-Copy New Email
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        SET বাটনে ট্যাপ করলেই মেইল কপি হবে
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Auto-copy new email on SET"
                    checked={autoCopyMail}
                    onChange={(e) => setAutoCopyMail(e.target.checked)}
                    className="h-5 w-5 cursor-pointer accent-[#F5B041]"
                  />
                </div>

                <div className="my-3.5 h-px bg-zinc-800/80" />

                <div className="flex min-h-[44px] items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <KeyRound className="h-4 w-4 shrink-0 text-emerald-400" />
                    <div>
                      <p className="text-xs font-bold text-white">
                        Auto-Copy OTP / Code
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        মেইলে কোড আসলেই অটো কপি হবে
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Auto-copy incoming OTP code"
                    checked={autoCopyOtp}
                    onChange={(e) => setAutoCopyOtp(e.target.checked)}
                    className="h-5 w-5 cursor-pointer accent-[#F5B041]"
                  />
                </div>

                {latestOtp && (
                  <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3.5">
                    <div>
                      <span className="block text-[11px] font-semibold text-emerald-400">
                        Latest Auto-Copied Code
                      </span>
                      <span className="font-mono text-base font-extrabold tracking-widest text-white">
                        {latestOtp}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => performCopy(latestOtp, 'OTP Copied')}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-[#F8C471] hover:bg-zinc-700"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </button>
                  </div>
                )}
              </section>

              {/* Quick APK Callout */}
              <section className="rounded-2xl border border-zinc-800 bg-[#121216] p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Ready to export as Android APK
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Download the full SET MAIL Gradle project ZIP or install directly on Android.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('apk')}
                    className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl bg-zinc-800 px-4 py-2 text-xs font-bold text-[#F5B041] transition hover:bg-zinc-700"
                  >
                    Open APK Studio
                  </button>
                </div>
              </section>
            </div>

            {/* Right Column: Live Inbox Feed */}
            <div className="lg:col-span-7">
              <section className="rounded-2xl border border-zinc-800 bg-[#121216] p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3.5">
                  <div>
                    <h2 className="text-base font-bold text-white">Inbox</h2>
                    <p className="text-xs text-zinc-400">
                      <span className="font-mono tabular-nums text-[#F8C471]">
                        {messages.length}
                      </span>{' '}
                      messages · Auto-refreshing every 5s
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSimulateOtp}
                      className="min-h-[40px] whitespace-nowrap rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-semibold text-[#F8C471] transition hover:bg-zinc-700"
                    >
                      + Test OTP
                    </button>
                    <button
                      type="button"
                      aria-label="Refresh inbox"
                      onClick={() => pollInbox(true)}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-zinc-800 bg-[#0B0B0D] text-zinc-300 transition hover:bg-zinc-800"
                    >
                      <RotateCw
                        className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                {messages.length === 0 ? (
                  <div className="py-12 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-zinc-800 bg-[#0B0B0D] text-zinc-500">
                      <Inbox className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-zinc-200">
                      Waiting for incoming emails
                    </p>
                    <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-zinc-500">
                      Tap SET to copy a fresh email, paste it anywhere, and incoming verification codes will auto-copy.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-800/80">
                    {messages.map((msg) => (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => setSelectedEmail(msg)}
                        className="flex min-h-[64px] w-full flex-col gap-1 py-3.5 text-left transition hover:bg-zinc-900/50"
                      >
                        <div className="flex w-full items-center justify-between gap-3">
                          <span className="truncate text-xs font-bold text-[#F5B041]">
                            {msg.from}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                            {msg.time}
                          </span>
                        </div>
                        <p className="w-full truncate text-sm font-semibold text-white">
                          {msg.subject}
                        </p>
                        <div className="flex w-full items-center justify-between gap-3">
                          <p className="truncate text-xs text-zinc-400">
                            {msg.intro}
                          </p>
                          {msg.otp && (
                            <span className="flex shrink-0 items-center gap-1 font-mono text-xs font-bold text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              OTP {msg.otp}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTab === 'overlay' && (
          <OverlaySimulator
            currentEmail={account.email}
            latestOtp={latestOtp}
            onActivateOverlay={activateOverlayMode}
            onTriggerSimulatedOtp={handleSimulateOtp}
            onNotify={pushToast}
          />
        )}

        {activeTab === 'apk' && <ApkBuilderStudio onNotify={pushToast} />}
      </main>

      {/* Mobile Bottom Navigation Bar (Compact 60px, hidden on desktop md+) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 grid h-16 grid-cols-3 border-t border-zinc-800/90 bg-[#0B0B0D]/95 backdrop-blur-lg md:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveTab('inbox')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
            activeTab === 'inbox' ? 'text-[#F5B041]' : 'text-zinc-400'
          }`}
        >
          <Inbox className="h-5 w-5" />
          <span>Inbox</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('overlay')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
            activeTab === 'overlay' ? 'text-[#F5B041]' : 'text-zinc-400'
          }`}
        >
          <Layers className="h-5 w-5" />
          <span>Overlay</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('apk')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
            activeTab === 'apk' ? 'text-[#F5B041]' : 'text-zinc-400'
          }`}
        >
          <Code2 className="h-5 w-5" />
          <span>APK Export</span>
        </button>
      </nav>

      {/* Global Draggable Floating SET Circle */}
      <FloatingSetBubble
        visible={overlayVisible}
        currentEmail={account.email}
        messages={messages}
        latestOtp={latestOtp}
        hasUnreadOtp={hasUnreadOtp}
        pulseKey={bubblePulseKey}
        onTapSet={handleBubbleTap}
        onCopyText={performCopy}
      />

      {/* Modals */}
      <EmailDetailModal
        message={selectedEmail}
        onClose={() => setSelectedEmail(null)}
        onCopyOtp={(otp) => performCopy(otp, 'OTP Copied')}
      />

      <OverlayPermissionModal
        open={permissionModalOpen}
        granted={overlayPermissionGranted}
        onClose={() => setPermissionModalOpen(false)}
        onToggle={handlePermissionToggle}
        onAllowAndLaunch={handleAllowAndLaunch}
      />
    </div>
  );
}

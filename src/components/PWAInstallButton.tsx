import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);

  if (isInstalled) {
    return (
      <div className="text-xs font-semibold text-emerald-400">
        Installed as standalone app on this device.
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-zinc-800 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-zinc-700"
      >
        <Download className="h-4 w-4 text-[#F5B041]" />
        <span>Install SET MAIL App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#0B0B0D] px-4 py-2.5 text-xs font-bold text-zinc-200 transition hover:bg-zinc-800"
        >
          <Download className="h-4 w-4 text-[#F5B041]" />
          <span>Install on iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-[#16161A] p-6 shadow-2xl">
              <h3 className="text-base font-bold text-white">
                Install SET MAIL on iOS
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                1. Tap the <strong>Share</strong> icon in Safari.
                <br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 min-h-[44px] w-full rounded-xl bg-[#F5B041] py-2 text-xs font-bold text-[#0B0B0D]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowAndroidGuide(true)}
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#0B0B0D] px-4 py-2.5 text-xs font-bold text-zinc-200 transition hover:bg-zinc-800"
      >
        <Download className="h-4 w-4 text-[#F5B041]" />
        <span>How to Install on Android Chrome</span>
      </button>

      {showAndroidGuide && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-[#16161A] p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">
              Install SET MAIL via Chrome
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">
              1. Open the app URL directly in Android Chrome (outside iframe preview).
              <br />
              2. Tap Chrome menu (⋮) and choose <strong>Install App</strong> or{' '}
              <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowAndroidGuide(false)}
              className="mt-4 min-h-[44px] w-full rounded-xl bg-[#F5B041] py-2 text-xs font-bold text-[#0B0B0D]"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

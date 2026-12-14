import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
  Smartphone,
} from 'lucide-react';
import type { ApkBuildConfig } from '../types';
import {
  buildAndroidFiles,
  downloadAndroidApkZip,
} from '../services/apkProjectGenerator';
import { copyToClipboardSync } from '../utils/clipboard';
import { PWAInstallButton } from './PWAInstallButton';

interface ApkBuilderStudioProps {
  onNotify: (msg: string, variant?: 'success' | 'info' | 'error') => void;
}

export const ApkBuilderStudio: React.FC<ApkBuilderStudioProps> = ({
  onNotify,
}) => {
  const [config, setConfig] = useState<ApkBuildConfig>({
    appName: 'SET MAIL',
    packageName: 'com.setmail.app',
    versionName: '1.0.0',
    versionCode: 1,
    minSdk: 26,
    targetSdk: 35,
    enableFloatingOverlay: true,
    enableAutoOtpCopy: true,
  });

  const files = useMemo(() => buildAndroidFiles(config), [config]);
  const [selectedPath, setSelectedPath] = useState<string>(files[0].path);
  const [downloading, setDownloading] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile =
    files.find((f) => f.path === selectedPath) || files[0];

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      await downloadAndroidApkZip(config);
      onNotify(
        `${config.appName} Android APK Project ZIP downloaded!`,
        'success',
      );
    } catch {
      onNotify('Failed to generate ZIP archive', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyFile = () => {
    copyToClipboardSync(activeFile.content);
    setCopiedPath(activeFile.path);
    onNotify(`Copied ${activeFile.label}`, 'success');
    window.setTimeout(() => setCopiedPath(null), 1600);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Column: APK Project Config & Export Controls */}
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-[#F5B041]/35 bg-[#121216] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F5B041]/40 bg-[#F5B041]/15 text-[#F5B041]">
              <FolderArchive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                SET MAIL · Android APK Converter
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                আপনার কোডের সব বাগ ফিক্স করে WebView + নেটিভ{' '}
                <strong className="text-white">SYSTEM_ALERT_WINDOW</strong>{' '}
                গোল <strong className="text-[#F5B041]">SET</strong> ওভারলে সার্ভিসসহ পূর্ণাঙ্গ Android Gradle প্রজেক্ট ও GitHub APK বিল্ডার তৈরি করা হয়েছে।
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-zinc-800/80 pt-4">
            <div>
              <label
                htmlFor="apk-app-name"
                className="mb-1 block text-xs font-medium text-zinc-400"
              >
                App Name
              </label>
              <input
                id="apk-app-name"
                type="text"
                value={config.appName}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, appName: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-[#0B0B0D] px-3 py-2 text-xs font-bold text-white focus:border-[#F5B041] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="apk-version"
                className="mb-1 block text-xs font-medium text-zinc-400"
              >
                Version
              </label>
              <input
                id="apk-version"
                type="text"
                value={config.versionName}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    versionName: e.target.value,
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-[#0B0B0D] px-3 py-2 font-mono text-xs font-bold text-white focus:border-[#F5B041] focus:outline-none"
              />
            </div>

            <div className="col-span-2">
              <label
                htmlFor="apk-package"
                className="mb-1 block text-xs font-medium text-zinc-400"
              >
                Android Package ID
              </label>
              <input
                id="apk-package"
                type="text"
                value={config.packageName}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    packageName: e.target.value,
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-[#0B0B0D] px-3 py-2 font-mono text-xs text-white focus:border-[#F5B041] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-zinc-800/80 pt-3">
            <label className="flex min-h-[44px] cursor-pointer items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">
                Include Floating SET Circle Service
              </span>
              <input
                type="checkbox"
                checked={config.enableFloatingOverlay}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    enableFloatingOverlay: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#F5B041]"
              />
            </label>

            <label className="flex min-h-[44px] cursor-pointer items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">
                Background OTP Auto-Copy Worker
              </span>
              <input
                type="checkbox"
                checked={config.enableAutoOtpCopy}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    enableAutoOtpCopy: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#F5B041]"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={downloading}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F8C471] via-[#F5B041] to-[#D4AF37] px-4 py-3 text-sm font-extrabold text-[#0B0B0D] shadow-[0_6px_22px_rgba(245,176,65,0.3)] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>
              {downloading
                ? 'Packaging Project...'
                : 'Download Android APK Project (.zip)'}
            </span>
          </button>

          <div className="border-t border-zinc-800/80 pt-3 text-xs leading-relaxed text-zinc-400">
            <p className="font-semibold text-zinc-200">
              পিসি ছাড়াই মোবাইল থেকে .apk বানানোর নিয়ম:
            </p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>উপরের বাটন থেকে ZIP ফাইলটি ডাউনলোড করে Extract করুন।</li>
              <li>GitHub-এ একটি নতুন Repository খুলে ফাইলগুলো আপলোড করুন।</li>
              <li>
                <strong>Actions</strong> ট্যাব থেকে{' '}
                <strong>Build SET MAIL APK</strong> রান করলেই ২ মিনিটে{' '}
                <code className="text-[#F5B041]">app-debug.apk</code> ডাউনলোড লিংক পাবেন।
              </li>
            </ol>
          </div>
        </div>

        {/* Instant Mobile App Install Card (PWA) */}
        <div className="rounded-2xl border border-zinc-800 bg-[#121216] p-5 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-[#0B0B0D] text-emerald-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Instant Phone Install (PWA)
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Gradle ছাড়াই এখনই Android বা iPhone হোম স্ক্রিনে অ্যাপ হিসেবে ইনস্টল করতে নিচের বাটনে ট্যাপ করুন।
              </p>
            </div>
          </div>
          <PWAInstallButton />
        </div>
      </div>

      {/* Right Column: Complete Generated Android Source Explorer */}
      <div className="flex flex-col rounded-2xl border border-zinc-800 bg-[#121216] overflow-hidden lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-[#0B0B0D] px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <FileCode2 className="h-4 w-4 text-[#F5B041]" />
            <span className="truncate">{activeFile.path}</span>
          </div>
          <button
            type="button"
            onClick={handleCopyFile}
            className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-700"
          >
            {copiedPath === activeFile.path ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy File</span>
              </>
            )}
          </button>
        </div>

        {/* File Selector Bar */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-zinc-800 bg-[#0F0F13] px-3 py-2.5">
          {files.map((file) => {
            const active = file.path === activeFile.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[#F5B041] text-[#0B0B0D]'
                    : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                {file.label}
              </button>
            );
          })}
        </div>

        <pre className="max-h-[540px] flex-1 overflow-auto bg-[#08080A] p-4 font-mono text-[11px] leading-relaxed text-zinc-300">
          {activeFile.content}
        </pre>
      </div>
    </div>
  );
};

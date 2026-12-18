import { useRef, useState } from 'react';
import { BarChart3, Eye, FileJson, Image as ImageIcon, Lock, ShieldCheck, Upload } from 'lucide-react';
import { Logo } from './Logo';
import { DiscordLink } from './DiscordLink';
import { GitHubMark } from './SiteFooter';
import { APP_NAME, GITHUB_URL } from '../version';
import { formatNum } from '../lib/telemetry';
import type { ImportProgress } from '../lib/zipParser';

interface WelcomeViewProps {
  onImportZipFile: (files: FileList) => Promise<void>;
  isBusy: boolean;
  importProgress?: ImportProgress | null;
  errorMessage: string | null;
}

export function WelcomeView({
  onImportZipFile,
  isBusy,
  importProgress = null,
  errorMessage,
}: WelcomeViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await onImportZipFile(files);
      e.target.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      await onImportZipFile(files);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-8 sm:py-12 space-y-10">
      <section className="space-y-6 text-center">
        <div className="flex items-center justify-center gap-2.5">
          <Logo className="w-12 h-12" />
          <span className="text-2xl font-display font-extrabold tracking-tight text-slate-900">
            {APP_NAME}
          </span>
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl sm:text-5xl font-display font-extrabold tracking-tight text-slate-900 leading-[1.1] text-balance">
            See who actually runs your Instagram Reels inbox.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
            Choose your official Instagram export ZIP. Chats, likes, saves, reactions, searches, connections and more are read on this device in your browser. No login, no account, no server.
          </p>
        </div>

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`p-8 rounded-3xl border-2 border-dashed transition-all ${
            isDragging
              ? 'border-rose-500 bg-rose-50/70 scale-[1.01]'
              : 'border-slate-300 hover:border-slate-400 bg-white'
          }`}
        >
          <div className="flex flex-col items-center gap-4">
            <span className="w-14 h-14 rounded-2xl brand-gradient text-white flex items-center justify-center shadow-sm">
              <Upload className="w-6 h-6" />
            </span>
            <div className="space-y-1">
              <div className="text-base font-semibold text-slate-900">
                {isBusy ? 'Reading your export ZIP...' : isDragging ? 'Drop your export ZIP here' : 'Drop your Instagram export .ZIP here'}
              </div>
              <div className="text-xs text-slate-500 max-w-lg">
                {isBusy
                  ? 'Large exports can take 1–2 minutes on a phone. Keep this tab open and wait for the import to finish for the most accurate result.'
                  : 'Get it from Instagram: Settings → Your activity → Download your information → Export to device. Both the new HTML export and the older JSON export work.'}
              </div>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              className="px-5 py-3 rounded-xl brand-gradient text-white font-semibold text-sm shadow-xs hover:opacity-95 active:scale-[0.99] transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>{isBusy ? 'Please wait...' : 'Choose export ZIP'}</span>
            </button>
            {isBusy && importProgress && (
              <div className="w-full max-w-md space-y-2">
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full brand-gradient transition-[width] duration-300"
                    style={{ width: `${Math.min(100, Math.max(2, importProgress.percent))}%` }}
                  />
                </div>
                <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-600 tabular-nums">
                  <span>{Math.min(100, Math.max(0, Math.round(importProgress.percent)))}%</span>
                  {importProgress.threadsTotal ? (
                    <span>
                      {formatNum(importProgress.threadsDone || 0)}/{formatNum(importProgress.threadsTotal)} chats
                    </span>
                  ) : importProgress.filesTotal ? (
                    <span>
                      {formatNum(importProgress.filesDone || 0)}/{formatNum(importProgress.filesTotal)} files
                    </span>
                  ) : null}
                  {importProgress.reels !== undefined && <span>{formatNum(importProgress.reels)} reels</span>}
                  {importProgress.likedReels !== undefined && (
                    <span>{formatNum(importProgress.likedReels)} liked Reels</span>
                  )}
                  {importProgress.reactions !== undefined && (
                    <span>{formatNum(importProgress.reactions)} reactions</span>
                  )}
                </div>
              </div>
            )}
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
              <Lock className="w-3.5 h-3.5" />
              <span>100% on your device · no login · no backend</span>
            </span>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          onChange={handleFilesChange}
          className="hidden"
          aria-label="Select Instagram export ZIP file"
        />

        {errorMessage && (
          <div role="alert" className="max-w-xl mx-auto p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed text-left">
            {errorMessage}
          </div>
        )}

        <div className="mx-auto max-w-2xl rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-left space-y-2">
          <div className="flex items-center gap-2 text-sm font-display font-bold text-emerald-900">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Your data does not leave your phone</span>
          </div>
          <ul className="text-xs text-emerald-900/90 leading-relaxed space-y-1 list-disc pl-4">
            <li>The export ZIP is opened in your browser. Chats, likes, reactions and the rest are stored only in this browser on this device.</li>
            <li>
              No login, no account, no backend server. Nothing is uploaded or shared, so the local data is not
              encrypted: there is nothing to protect in transit because it never leaves your device.
            </li>
            <li>
              The only outside request is GitHub: a small version check for app updates. Update buttons open GitHub in
              a new tab. There is no other third-party server.
            </li>
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <DiscordLink variant="pill" />
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold px-4 py-2.5 transition-all active:scale-[0.98] cursor-pointer"
          >
            <GitHubMark className="w-4 h-4" />
            <span>Support on GitHub</span>
          </a>
        </div>
      </section>

      {/* Feature breakdown */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-6 border-t border-slate-200">
        <div className="space-y-1.5">
          <h3 className="flex items-center gap-2 text-slate-900 font-display font-bold text-sm">
            <FileJson className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Full Export ZIP Read</span>
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Reads chat files plus likes, saves, comments, reactions, searches and connections. Shows the fastest
            reaction to a Reel, busiest reel hour and day, top emoji and total liked Reels.
          </p>
        </div>
        <div className="space-y-1.5">
          <h3 className="flex items-center gap-2 text-sm font-display font-bold text-slate-900">
            <BarChart3 className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Honest Ratios &amp; Streaks</span>
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Active and peak day streaks plus median reply speed calculated strictly from message timestamps.
          </p>
        </div>
        <div className="space-y-1.5">
          <h3 className="flex items-center gap-2 text-sm font-display font-bold text-slate-900">
            <Eye className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Ghost Radar Viewer</span>
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Browse shared reels and chat snippets per friend and inspect them inside the 9:16 spectator modal.
          </p>
        </div>
        <div className="space-y-1.5">
          <h3 className="flex items-center gap-2 text-sm font-display font-bold text-slate-900">
            <ImageIcon className="w-4 h-4 text-rose-600 shrink-0" />
            <span>1080×1920 PNG Export</span>
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Render high-DPI Story cards across 6 themes directly on HTML5 Canvas for instant download.
          </p>
        </div>
      </section>
    </div>
  );
}

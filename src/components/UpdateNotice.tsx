import { ExternalLink, Sparkles, X } from 'lucide-react';
import type { UpdateInfo } from '../lib/update';
import { APP_NAME, APP_VERSION_NAME } from '../version';

interface UpdateNoticeProps {
  info: UpdateInfo | null;
  /** Popup was closed for this launch; a small update bubble stays visible. */
  dismissed: boolean;
  onDismiss: () => void;
  onOpenBubble: () => void;
}

/**
 * In-app update popup. Appears as soon as the editable GitHub update file
 * reports a higher version than this build.
 */
export function UpdateNotice({ info, dismissed, onDismiss, onOpenBubble }: UpdateNoticeProps) {
  if (!info) return null;

  if (dismissed) {
    return (
      <button
        type="button"
        onClick={onOpenBubble}
        className="anim-toast fixed bottom-24 md:bottom-6 right-4 sm:right-6 z-[65] inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-slate-900 text-white text-xs font-semibold shadow-xl ring-1 ring-white/10 hover:bg-slate-800 active:scale-95 transition-all cursor-pointer"
      >
        <Sparkles className="w-3.5 h-3.5 text-rose-300" />
        <span>Update to v{info.versionName}</span>
      </button>
    );
  }

  const openUpdate = () => {
    window.open(info.url, '_blank', 'noopener,noreferrer');
    onDismiss();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-title"
      className="anim-fade fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="anim-pop w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl brand-gradient text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="update-title" className="text-base font-display font-bold text-slate-900">
              Update available
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed mt-1">{info.message}</p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close update notice"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
          <div className="flex justify-between font-mono">
            <span className="text-slate-500">Installed</span>
            <span className="text-slate-800">v{APP_VERSION_NAME}</span>
          </div>
          <div className="flex justify-between font-mono">
            <span className="text-slate-500">Latest</span>
            <span className="text-rose-600 font-bold">v{info.versionName}</span>
          </div>
        </div>

        {info.notes.length > 0 && (
          <ul className="space-y-1 text-xs text-slate-600 leading-relaxed">
            {info.notes.slice(0, 5).map((note, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="text-rose-500">•</span>
                <span>{note}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-2">
          <button
            type="button"
            onClick={openUpdate}
            className="w-full py-2.5 px-4 rounded-xl brand-gradient text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Update {APP_NAME} now</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
}

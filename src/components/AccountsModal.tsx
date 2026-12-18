import { Download, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import type { AccountVault } from '../types/reel';
import { formatNum } from '../lib/telemetry';
import { DiscordLink } from './DiscordLink';
import { GitHubMark } from './SiteFooter';
import { APP_NAME, GITHUB_URL } from '../version';

interface AccountsModalProps {
  isOpen: boolean;
  vaults: AccountVault[];
  activeAccountKey: string;
  onSwitchVault: (accountKey: string) => void;
  onDeleteVault: (accountKey: string) => Promise<void>;
  onPurgeAll: () => Promise<void>;
  onExportActiveJson: () => void;
  onTriggerImport: () => void;
  appVersion: string;
  isCheckingUpdate: boolean;
  updateStatus: string | null;
  onCheckUpdate: () => void;
  onClose: () => void;
}

export function AccountsModal({
  isOpen,
  vaults,
  activeAccountKey,
  onSwitchVault,
  onDeleteVault,
  onPurgeAll,
  onExportActiveJson,
  onTriggerImport,
  appVersion,
  isCheckingUpdate,
  updateStatus,
  onCheckUpdate,
  onClose,
}: AccountsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Local Vaults & Accounts"
      className="anim-fade fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="anim-pop w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">Local Vaults</h2>
            <p className="text-xs text-slate-500">
              Saved on this device only. Switch, export or clear them here.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vaults dialog"
            className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Saved Vaults List */}
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {vaults.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No saved vaults on this device yet.
            </p>
          ) : (
            vaults.map((v) => {
              const active = v.accountKey === activeAccountKey;
              const totalReels = v.friends.reduce((sum, f) => sum + f.totalReels, 0);
              return (
                <div
                  key={v.accountKey}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                    active ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchVault(v.accountKey);
                      onClose();
                    }}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {v.username}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {v.friends.length} threads · {formatNum(totalReels)} reels · export ZIP
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteVault(v.accountKey)}
                    aria-label={`Remove vault ${v.username}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onTriggerImport();
              }}
              className="py-2.5 px-3 rounded-xl brand-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 active:scale-[0.98] transition-all"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import export ZIP</span>
            </button>

            <button
              type="button"
              disabled={vaults.length === 0}
              onClick={onExportActiveJson}
              className="py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.98]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            await onPurgeAll();
            onClose();
          }}
          className="w-full py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Purge All Local Vaults &amp; Reset</span>
        </button>

        {/* About: version, update check and the community link */}
        <div className="space-y-2.5 pt-3 border-t border-slate-200">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono text-slate-500">
              {APP_NAME} v{appVersion}
            </span>
            <button
              type="button"
              disabled={isCheckingUpdate}
              onClick={onCheckUpdate}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98]"
            >
              <RefreshCw className={`w-3 h-3 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
              <span>{isCheckingUpdate ? 'Checking...' : 'Check for updates'}</span>
            </button>
          </div>
          {updateStatus && (
            <p className="text-[11px] text-slate-600 text-right">{updateStatus}</p>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <DiscordLink variant="pill" className="w-full" />
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold px-4 py-2.5 transition-all active:scale-[0.98] cursor-pointer"
            >
              <GitHubMark className="w-4 h-4" />
              <span>GitHub</span>
            </a>
          </div>
          <p className="text-[10px] text-slate-400 leading-relaxed text-center">
            Your data stays on this device. Nothing is uploaded or shared. The only outside request is GitHub
            (update check).
          </p>
        </div>
      </div>
    </div>
  );
}

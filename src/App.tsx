import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Eye,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Trophy,
  Upload,
} from 'lucide-react';
import type { AccountVault, AiDossierAnalysis, FilterType, FriendDossier, SortField } from './types/reel';
import { filterAndSortFriends } from './lib/filter';
import { parseInstagramExportFilesWithProgress } from './lib/instagramParser';
import { parseInstaArchive, type ImportProgress } from './lib/zipParser';
import { hasAnyExtras } from './lib/exportExtras';
import { aggregateGlobalStats, buildHighlightsFallback } from './lib/telemetry';
import {
  deleteAccountVault,
  getActiveAccountKey,
  listSavedVaults,
  loadAccountVault,
  purgeAllVaults,
  saveAccountVault,
} from './lib/vaultDb';
import { WelcomeView } from './components/WelcomeView';
import { LeaderboardView } from './components/LeaderboardView';
import { DossierView } from './components/DossierView';
import { GhostRadarView } from './components/GhostRadarView';
import { StoryExporterView } from './components/StoryExporterView';
import { MoreDataView } from './components/MoreDataView';
import { SpectatorModal } from './components/SpectatorModal';
import { WrappedStoryModal } from './components/WrappedStoryModal';
import { AccountsModal } from './components/AccountsModal';
import { OnboardingTutorial } from './components/OnboardingTutorial';
import { Avatar } from './components/Avatar';
import { Logo } from './components/Logo';
import { DiscordLink } from './components/DiscordLink';
import { UpdateNotice } from './components/UpdateNotice';
import { SiteFooter } from './components/SiteFooter';
import { checkForUpdate, type UpdateInfo } from './lib/update';
import { APP_NAME, APP_VERSION_NAME } from './version';

type AppTab = 'leaderboard' | 'dossier' | 'ghost' | 'story' | 'more';

const ONBOARDING_STORAGE_KEY = 'rw_onboarding_done_v1';

function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [vaults, setVaults] = useState<AccountVault[]>([]);
  const [activeVault, setActiveVault] = useState<AccountVault | null>(null);
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('leaderboard');

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [sortBy, setSortBy] = useState<SortField>('totalReels');

  const [isLoadingBoot, setIsLoadingBoot] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [importLive, setImportLive] = useState<ImportProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [isWrappedOpen, setIsWrappedOpen] = useState(false);
  const [isAccountsOpen, setIsAccountsOpen] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [spectatorState, setSpectatorState] = useState<{ friend: FriendDossier; index: number } | null>(null);

  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);

  const globalFileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const id = setTimeout(() => setToastMessage(null), 3000);
    return () => clearTimeout(id);
  }, [toastMessage]);

  /** Checks the editable GitHub update file. Shows the popup when a newer build exists. */
  const runUpdateCheck = async (manual = false) => {
    if (manual) {
      setIsCheckingUpdate(true);
      setUpdateStatus(null);
    }
    try {
      const info = await checkForUpdate();
      if (info) {
        setUpdateInfo(info);
        setUpdateDismissed(false);
      } else if (manual) {
        setUpdateStatus(`You are on the latest version (v${APP_VERSION_NAME}).`);
      }
    } finally {
      if (manual) setIsCheckingUpdate(false);
    }
  };

  useEffect(() => {
    const first = setTimeout(() => void runUpdateCheck(false), 1200);
    const timer = setInterval(() => void runUpdateCheck(false), 5 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void runUpdateCheck(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Boot from local IndexedDB persistence.
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const all = await listSavedVaults();
        if (cancelled) return;
        setVaults(all);

        const activeKey = getActiveAccountKey();
        let chosen: AccountVault | null = null;
        if (activeKey) {
          chosen = (await loadAccountVault(activeKey)) || all.find((v) => v.accountKey === activeKey) || null;
        } else if (all.length > 0) {
          chosen = all[0];
        }

        if (!cancelled && chosen) {
          setActiveVault(chosen);
          setSelectedFriendId(chosen.friends[0]?.id || null);
        }
      } catch {
        // IndexedDB unavailable; start on the upload screen.
      } finally {
        if (!cancelled) setIsLoadingBoot(false);
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  // A brand-new import gets the tour once; the header help button can replay it.
  useEffect(() => {
    if (!activeVault) return;
    if (hasSeenOnboarding()) return;
    setIsTutorialOpen(true);
  }, [activeVault?.accountKey]);

  const finishTutorial = () => {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
    } catch {
      // private mode: the tour simply shows again next launch
    }
    setIsTutorialOpen(false);
    setActiveTab('leaderboard');
  };

  const friends = activeVault?.friends || [];

  const selectedFriend = useMemo(() => {
    if (friends.length === 0) return null;
    return friends.find((f) => f.id === selectedFriendId) || friends[0];
  }, [friends, selectedFriendId]);

  const filteredFriends = useMemo(
    () => filterAndSortFriends(friends, searchQuery, activeFilter, sortBy),
    [friends, searchQuery, activeFilter, sortBy]
  );

  const globalStats = useMemo(() => aggregateGlobalStats(friends), [friends]);

  // New imports carry highlights computed from every chat; old vaults use a fallback.
  const highlights = useMemo(
    () => activeVault?.highlights ?? buildHighlightsFallback(friends),
    [activeVault, friends]
  );

  // While a new ZIP is loading, the top widgets climb with the live totals
  // instead of waiting for the whole import to finish.
  const liveHighlights = useMemo(() => {
    if (!importLive || importLive.reactions === undefined) return highlights;
    const liveTop = importLive.topEmoji;
    return {
      ...highlights,
      totalReactions: importLive.reactions,
      totalReels: importLive.reels ?? highlights.totalReels,
      emojiStats: liveTop
        ? [
            { emoji: liveTop.emoji, count: liveTop.count },
            ...highlights.emojiStats.filter((e) => e.emoji !== liveTop.emoji),
          ]
        : highlights.emojiStats,
    };
  }, [highlights, importLive]);

  const liveGlobalStats = useMemo(() => {
    if (!importLive || importLive.messages === undefined) return globalStats;
    return {
      ...globalStats,
      totalReels: importLive.reels ?? globalStats.totalReels,
      totalMessages: importLive.messages,
    };
  }, [globalStats, importLive]);

  const liveLikedReels = importLive?.likedReels ?? activeVault?.extras?.likedReelsCount ?? 0;

  const persistAndActivateVault = async (vault: AccountVault) => {
    await saveAccountVault(vault);
    const updatedList = await listSavedVaults();
    setVaults(updatedList);
    setActiveVault(vault);
    setSelectedFriendId(vault.friends[0]?.id || null);
    setActiveTab('leaderboard');
    setSearchQuery('');
    setActiveFilter('all');
  };

  const handleImportZipFile = async (fileList: FileList) => {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const picked = Array.from(fileList);
      // Android file pickers sometimes hide the .zip extension; accept a single file too.
      const zipFile =
        picked.find((file) => file.name.toLowerCase().endsWith('.zip')) ||
        (picked.length === 1 ? picked[0] : undefined);
      if (!zipFile) {
        setErrorMessage('Please choose the Instagram export .zip file.');
        return;
      }
      setImportLive({ phase: 'reading', percent: 0 });
      const { threads: parsedInputs, extras } = await parseInstaArchive(zipFile, (progress) => {
        setImportLive((prev) => ({ ...(prev || { phase: progress.phase, percent: 0 }), ...progress }));
      });
      const extrasFound = hasAnyExtras(extras);
      if (parsedInputs.length === 0 && !extrasFound) {
        setErrorMessage('No Instagram message or activity files were found inside this ZIP. Make sure it is the export ZIP from Instagram (it contains your_instagram_activity/).');
        return;
      }
      setImportLive((prev) => ({
        ...(prev || { phase: 'parsing', percent: 90 }),
        phase: 'parsing',
        percent: Math.max(prev?.percent || 90, 90),
      }));
      const result = await parseInstagramExportFilesWithProgress(parsedInputs, {}, (progress) => {
        setImportLive((prev) => ({
          ...(prev || { phase: 'parsing', percent: 90 }),
          phase: 'parsing',
          percent: 90 + Math.round((progress.threadsDone / Math.max(1, progress.threadsTotal)) * 9),
          threadsDone: progress.threadsDone,
          threadsTotal: progress.threadsTotal,
          messages: progress.messages,
          reels: progress.reels,
          reactions: progress.reactions,
          topEmoji: progress.topEmoji,
        }));
      });
      if (result.friends.length === 0 && !extrasFound) {
        setErrorMessage('The ZIP was read, but no shared Reels were found in your conversations.');
        return;
      }

      const viewerName = result.detectedViewerName || 'Your Archive';
      const slug = viewerName.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'archive';
      const key = `import_${slug}`;
      const existing = (await loadAccountVault(key)) || null;
      const previousAi = new Map(
        (existing?.friends || []).filter((f) => f.aiAnalysis).map((f) => [f.id, f.aiAnalysis])
      );
      const mergedFriends = result.friends.map((f) => ({
        ...f,
        aiAnalysis: previousAi.get(f.id) ?? null,
      }));
      const vault: AccountVault = {
        accountKey: key,
        username: viewerName,
        source: 'export_zip',
        updatedAt: Date.now(),
        detectedViewerName: result.detectedViewerName,
        extras: extrasFound ? extras : existing?.extras,
        highlights: result.highlights || existing?.highlights,
        friends: mergedFriends,
      };
      setImportLive((prev) => ({
        ...(prev || { phase: 'saving', percent: 99 }),
        phase: 'saving',
        percent: 99,
      }));
      await persistAndActivateVault(vault);
      if (result.friends.length === 0) setActiveTab('more');
      showToast(
        `Imported ${result.friends.length} thread${result.friends.length === 1 ? '' : 's'}${extrasFound ? ' and extra activity data' : ''} from ${result.filesProcessed} message file${result.filesProcessed === 1 ? '' : 's'}`
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not read this ZIP. Make sure it is the full Instagram export ZIP.');
    } finally {
      setIsBusy(false);
      setImportLive(null);
    }
  };

  const handleSaveAiAnalysis = async (friendId: string, analysis: AiDossierAnalysis) => {
    if (!activeVault) return;
    const updatedFriends = activeVault.friends.map((f) =>
      f.id === friendId ? { ...f, aiAnalysis: analysis } : f
    );
    const updatedVault: AccountVault = {
      ...activeVault,
      updatedAt: Date.now(),
      friends: updatedFriends,
    };
    await saveAccountVault(updatedVault);
    setActiveVault(updatedVault);
    const updatedList = await listSavedVaults();
    setVaults(updatedList);
  };

  const handleSwitchVault = async (accountKey: string) => {
    const target = vaults.find((v) => v.accountKey === accountKey);
    if (!target) return;
    await persistAndActivateVault(target);
    showToast(`Switched to ${target.username}`);
  };

  const handleDeleteVault = async (accountKey: string) => {
    await deleteAccountVault(accountKey);
    const remaining = await listSavedVaults();
    setVaults(remaining);
    if (activeVault?.accountKey === accountKey) {
      const next = remaining[0] || null;
      setActiveVault(next);
      setSelectedFriendId(next?.friends[0]?.id || null);
    }
    showToast('Removed vault');
  };

  const handlePurgeAll = async () => {
    await purgeAllVaults();
    setVaults([]);
    setActiveVault(null);
    setSelectedFriendId(null);
    setSearchQuery('');
    setActiveFilter('all');
    showToast('All local vaults cleared');
  };

  const handleExportActiveJson = () => {
    if (!activeVault) return;
    const blob = new Blob([JSON.stringify(activeVault.friends, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `instaone-${activeVault.username.toLowerCase().replace(/[^a-z0-9_]/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported local vault JSON');
  };

  const navItems: Array<{ id: AppTab; label: string; icon: typeof Trophy }> = [
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'dossier', label: 'Dossier', icon: BarChart3 },
    { id: 'ghost', label: 'Ghost Radar', icon: Eye },
    { id: 'story', label: 'Story Card', icon: ImageIcon },
    { id: 'more', label: 'More Data', icon: Layers },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="app-safe-top sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('leaderboard')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Logo className="w-8 h-8 shrink-0" />
            <span className="text-base font-display font-extrabold tracking-tight text-slate-900">
              {APP_NAME}
            </span>
          </button>

          {activeVault && (
            <nav aria-label="Primary views" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'text-slate-900 border-rose-600 font-semibold'
                        : 'border-transparent hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <DiscordLink />

            <button
              type="button"
              onClick={() => {
                setActiveTab('leaderboard');
                setIsTutorialOpen(true);
              }}
              aria-label={`How to use ${APP_NAME}`}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 transition-all active:scale-95 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-tour="profile"
              onClick={() => setIsAccountsOpen(true)}
              aria-label={activeVault ? `Your vaults (${activeVault.username})` : 'Manage vaults'}
              className="pl-1 pr-2 sm:pr-3 py-1 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Avatar
                src={undefined}
                name={activeVault ? activeVault.username.replace(/^@/, '') : 'Vaults'}
                size="sm"
              />
              <span className="hidden sm:inline max-w-[9rem] truncate">
                {activeVault ? activeVault.username : 'Vaults'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-10">
        {isLoadingBoot ? (
          <div className="py-20 text-center text-sm text-slate-500">
            Loading local vault...
          </div>
        ) : !activeVault ? (
          <WelcomeView
            onImportZipFile={handleImportZipFile}
            isBusy={isBusy}
            importProgress={importLive}
            errorMessage={errorMessage}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            {/* Desktop Left Sidebar */}
            <aside className="hidden md:block md:col-span-3 lg:col-span-3 sticky top-20 space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="space-y-0.5">
                  <div className="text-xs text-slate-500">Active Vault</div>
                  <div className="text-sm font-display font-bold text-slate-900 truncate">
                    {activeVault.username}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => globalFileInputRef.current?.click()}
                  className="w-full py-2 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import export ZIP</span>
                </button>
                <DiscordLink variant="pill" className="w-full" />
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-mono text-slate-400">v{APP_VERSION_NAME}</span>
                  <button
                    type="button"
                    disabled={isCheckingUpdate}
                    onClick={() => void runUpdateCheck(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98]"
                  >
                    <RefreshCw className={`w-3 h-3 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                    <span>{isCheckingUpdate ? 'Checking...' : 'Check for updates'}</span>
                  </button>
                </div>
                {updateStatus && <p className="text-[11px] text-slate-500 leading-snug">{updateStatus}</p>}
              </div>
            </aside>

            {/* Primary Content Viewport */}
            <div key={activeTab} className="anim-view md:col-span-9 lg:col-span-9 min-w-0">
              {activeTab === 'leaderboard' && (
                <LeaderboardView
                  allFriends={friends}
                  filteredFriends={filteredFriends}
                  globalStats={liveGlobalStats}
                  highlights={liveHighlights}
                  likedReelsCount={liveLikedReels}
                  importProgress={importLive}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  activeFilter={activeFilter}
                  onFilterChange={setActiveFilter}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  onSelectFriend={(id) => {
                    setSelectedFriendId(id);
                    setActiveTab('dossier');
                  }}
                  onOpenWrappedStory={() => setIsWrappedOpen(true)}
                />
              )}

              {activeTab === 'dossier' && (
                <DossierView
                  friends={friends}
                  selectedFriend={selectedFriend}
                  onSelectFriend={(id) => setSelectedFriendId(id)}
                  onOpenGhostRadar={() => setActiveTab('ghost')}
                  onOpenStoryCard={() => setActiveTab('story')}
                  onSaveAiAnalysis={handleSaveAiAnalysis}
                />
              )}

              {activeTab === 'ghost' && (
                <GhostRadarView
                  friends={friends}
                  selectedFriend={selectedFriend}
                  onSelectFriend={(id) => setSelectedFriendId(id)}
                  onOpenSpectator={(friend, index) => setSpectatorState({ friend, index })}
                />
              )}

              {activeTab === 'story' && (
                <StoryExporterView
                  friends={friends}
                  selectedFriend={selectedFriend}
                  onSelectFriend={(id) => setSelectedFriendId(id)}
                />
              )}

              {activeTab === 'more' && <MoreDataView extras={activeVault.extras} highlights={highlights} />}
            </div>
          </div>
        )}
        <SiteFooter />
      </main>

      {/* Mobile Bottom Nav */}
      {activeVault && (
        <nav
          aria-label="Mobile navigation"
          data-tour="tabs"
          className="app-safe-bottom md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-1 py-1.5 grid grid-cols-5 gap-0.5"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                  active ? 'text-rose-600 bg-rose-50' : 'text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
                {active && <span className="leading-tight">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      )}

      {/* Hidden ZIP Input */}
      <input
        ref={globalFileInputRef}
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed,application/octet-stream"
        aria-label="Import an Instagram export ZIP file"
        onChange={async (e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            await handleImportZipFile(files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Modals */}
      <WrappedStoryModal
        isOpen={isWrappedOpen}
        friends={friends}
        globalStats={globalStats}
        onClose={() => setIsWrappedOpen(false)}
        onGoToExporter={() => setActiveTab('story')}
      />

      <SpectatorModal
        friend={spectatorState?.friend || null}
        initialIndex={spectatorState?.index || 0}
        onClose={() => setSpectatorState(null)}
      />

      <AccountsModal
        isOpen={isAccountsOpen}
        vaults={vaults}
        activeAccountKey={activeVault?.accountKey || ''}
        onSwitchVault={handleSwitchVault}
        onDeleteVault={handleDeleteVault}
        onPurgeAll={handlePurgeAll}
        onExportActiveJson={handleExportActiveJson}
        onTriggerImport={() => globalFileInputRef.current?.click()}
        appVersion={APP_VERSION_NAME}
        isCheckingUpdate={isCheckingUpdate}
        updateStatus={updateStatus}
        onCheckUpdate={() => void runUpdateCheck(true)}
        onClose={() => setIsAccountsOpen(false)}
      />

      <UpdateNotice
        info={updateInfo}
        dismissed={updateDismissed}
        onDismiss={() => setUpdateDismissed(true)}
        onOpenBubble={() => setUpdateDismissed(false)}
      />

      <OnboardingTutorial isOpen={isTutorialOpen} onFinish={finishTutorial} />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="anim-toast fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

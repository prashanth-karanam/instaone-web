import { useMemo, useState } from 'react';
import { ExternalLink, Info, Smile } from 'lucide-react';
import type { ExportExtras, ExtraItem, ExtraList } from '../lib/exportExtras';
import type { ExportHighlights } from '../types/reel';
import { formatNum } from '../lib/telemetry';
import { AnimatedNumber } from './AnimatedNumber';

interface MoreDataViewProps {
  extras: ExportExtras | null | undefined;
  highlights?: ExportHighlights | null;
}

interface SectionDef {
  key: keyof ExportExtras;
  title: string;
  hint: string;
  category: string;
}

const SECTIONS: SectionDef[] = [
  { key: 'likedPosts', title: 'Liked posts and Reels', hint: 'Everything you liked, newest first', category: 'Likes & saves' },
  { key: 'savedPosts', title: 'Saved posts', hint: 'Posts and Reels you saved', category: 'Likes & saves' },
  { key: 'savedCollections', title: 'Saved collections', hint: 'Your saved folders', category: 'Likes & saves' },
  { key: 'likedComments', title: 'Liked comments', hint: 'Comments you liked on posts and Reels', category: 'Comments' },
  { key: 'yourComments', title: 'Your comments', hint: 'Comments you wrote', category: 'Comments' },
  { key: 'followers', title: 'Followers', hint: 'Accounts that follow you', category: 'Connections' },
  { key: 'following', title: 'Following', hint: 'Accounts you follow', category: 'Connections' },
  { key: 'pendingRequests', title: 'Pending follow requests', hint: 'Requests you sent that are not accepted yet', category: 'Connections' },
  { key: 'recentlyUnfollowed', title: 'Recently unfollowed', hint: 'Accounts you stopped following', category: 'Connections' },
  { key: 'blocked', title: 'Blocked profiles', hint: 'Accounts you blocked', category: 'Connections' },
  { key: 'restricted', title: 'Restricted profiles', hint: 'Accounts you restricted', category: 'Connections' },
  { key: 'storiesViewed', title: 'Stories viewed', hint: 'Stories and story Reels you opened', category: 'Stories' },
  { key: 'storyLikes', title: 'Stories liked', hint: 'Stories you liked', category: 'Stories' },
  { key: 'storyPolls', title: 'Poll answers', hint: 'Story polls you answered', category: 'Stories' },
  { key: 'recentSearches', title: 'Recent searches', hint: 'What you searched on Instagram', category: 'Searches & links' },
  { key: 'wordSearches', title: 'Word and phrase searches', hint: 'Search terms you typed', category: 'Searches & links' },
  { key: 'profileSearches', title: 'Profile searches', hint: 'Profiles you looked up', category: 'Searches & links' },
  { key: 'linkHistory', title: 'Links visited', hint: 'Web pages you opened from Instagram', category: 'Searches & links' },
  { key: 'ownReels', title: 'Your Reels', hint: 'Reels you posted', category: 'Your media' },
  { key: 'ownStories', title: 'Your stories', hint: 'Stories you posted', category: 'Your media' },
  { key: 'ownReposts', title: 'Your reposts', hint: 'Reposts you shared', category: 'Your media' },
  { key: 'postsViewed', title: 'Posts viewed', hint: 'Posts and Reels shown in your feed', category: 'Viewed & ads' },
  { key: 'videosWatched', title: 'Videos watched', hint: 'Videos and Reels you watched', category: 'Viewed & ads' },
  { key: 'adsViewed', title: 'Ads viewed', hint: 'Ads shown in your feed', category: 'Viewed & ads' },
];

const CATEGORIES = [
  'All',
  'Likes & saves',
  'Comments',
  'Connections',
  'Stories',
  'Searches & links',
  'Your media',
  'Viewed & ads',
  'Profile & insights',
];

const STAT_KEYS: Array<{ key: keyof ExportExtras; label: string }> = [
  { key: 'likedPosts', label: 'Liked posts and Reels' },
  { key: 'storiesViewed', label: 'Stories viewed' },
  { key: 'likedComments', label: 'Liked comments' },
  { key: 'following', label: 'Following' },
  { key: 'followers', label: 'Followers' },
  { key: 'savedPosts', label: 'Saved posts' },
  { key: 'yourComments', label: 'Your comments' },
  { key: 'videosWatched', label: 'Videos watched' },
  { key: 'recentSearches', label: 'Recent searches' },
  { key: 'adsViewed', label: 'Ads viewed' },
  { key: 'storyLikes', label: 'Stories liked' },
  { key: 'ownStories', label: 'Your stories' },
];

function asList(value: unknown): ExtraList | null {
  if (!value || typeof value !== 'object') return null;
  const list = value as ExtraList;
  return typeof list.total === 'number' ? list : null;
}

function ItemRow({ item }: { item: ExtraItem }) {
  const body = (
    <div className="min-w-0 flex-1">
      <div className="text-sm text-slate-900 leading-snug line-clamp-2 break-words">
        {item.title}
      </div>
      {(item.subtitle || item.time) && (
        <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
          {[item.subtitle, item.time].filter(Boolean).join(' · ')}
        </div>
      )}
    </div>
  );
  if (item.link) {
    return (
      <li>
        <a
          href={item.link}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-start gap-3 px-3.5 py-2.5 rounded-xl hover:bg-slate-50 transition-colors"
        >
          {body}
          <ExternalLink className="w-3.5 h-3.5 text-slate-400 mt-1 shrink-0" />
        </a>
      </li>
    );
  }
  return <li className="flex items-start gap-3 px-3.5 py-2.5">{body}</li>;
}

function SectionCard({ section, list, note }: { section: SectionDef; list: ExtraList; note?: string }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? list.items : list.items.slice(0, 12);
  const hiddenCount = list.items.length - visible.length;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-display font-bold text-slate-900">{section.title}</h3>
          <p className="text-xs text-slate-500">{section.hint}</p>
          {note && <p className="text-[11px] font-mono text-rose-600 mt-0.5">{note}</p>}
        </div>
        <span className="shrink-0 text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 tabular-nums">
          <AnimatedNumber value={list.total} />
        </span>
      </div>
      <ul className="divide-y divide-slate-50 py-1">
        {visible.map((item, idx) => (
          <ItemRow key={`${item.link || ''}-${item.title}-${idx}`} item={item} />
        ))}
      </ul>
      {hiddenCount > 0 && (
        <div className="px-4 py-2.5 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
          >
            Show more ({formatNum(hiddenCount)} hidden)
          </button>
        </div>
      )}
      {list.total > list.items.length && (
        <div className="px-4 py-2 border-t border-slate-100 text-[11px] text-slate-500">
          Showing the newest {formatNum(list.items.length)} of {formatNum(list.total)} entries. All{' '}
          {formatNum(list.total)} are counted above.
        </div>
      )}
    </section>
  );
}

export function MoreDataView({ extras, highlights }: MoreDataViewProps) {
  const [category, setCategory] = useState('All');

  const availableSections = useMemo(
    () =>
      SECTIONS.map((section) => ({ section, list: asList(extras?.[section.key]) })).filter(
        (entry): entry is { section: SectionDef; list: ExtraList } => Boolean(entry.list)
      ),
    [extras]
  );

  const likedReelsCount = extras?.likedReelsCount || 0;
  const emojiStats = highlights?.emojiStats || [];
  const totalReactions = highlights?.totalReactions || 0;
  const listedEmojiReactions = emojiStats.reduce((sum, e) => sum + e.count, 0);

  const stats = useMemo(() => {
    const out: Array<{ key: string; label: string; total: number }> = [];
    if (likedReelsCount > 0) {
      out.push({ key: 'likedReels', label: 'Reels liked', total: likedReelsCount });
    }
    if (totalReactions > 0) {
      out.push({ key: 'emojiReactions', label: 'Emoji reactions', total: totalReactions });
    }
    for (const { key, label } of STAT_KEYS) {
      const list = asList(extras?.[key]);
      if (list) out.push({ key: String(key), label, total: list.total });
    }
    return out;
  }, [extras, likedReelsCount, totalReactions]);

  const insights = extras?.insights || [];
  const profile = extras?.profile || [];
  const hasInsightSection = insights.length > 0 || profile.length > 0;

  const visibleSections = useMemo(() => {
    if (category === 'All') {
      return availableSections.filter((s) => s.section.category !== 'Insights');
    }
    return availableSections.filter((s) => s.section.category === category);
  }, [availableSections, category]);

  const showInsights =
    hasInsightSection && (category === 'All' || category === 'Profile & insights');
  const showLists = category !== 'Profile & insights';

  if (availableSections.length === 0 && !hasInsightSection && emojiStats.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
        <Info className="w-6 h-6 text-slate-400 mx-auto" />
        <p className="text-sm font-semibold text-slate-900">No extra activity files in this ZIP</p>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          This export has chat files only. Request a full export from Instagram (include Likes, Connections,
          Comments, Story interactions and Activity) and import the new ZIP to see more here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="space-y-1 pb-5 border-b border-slate-200">
          <p className="text-xs font-medium text-slate-500">Everything else from your export ZIP</p>
          <h2 className="text-xl sm:text-2xl font-display font-extrabold text-slate-900 tracking-tight">
            More from your Instagram activity
          </h2>
          <p className="text-xs text-slate-500">
            Read on this device from your export. Nothing is uploaded.
          </p>
        </div>

        {stats.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 pt-5">
            {stats.map((stat) => (
              <div key={String(stat.key)}>
                <div className="text-xs text-slate-500">{stat.label}</div>
                <div className="text-lg sm:text-xl font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                  <AnimatedNumber value={stat.total} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {emojiStats.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                <Smile className="w-3.5 h-3.5 text-amber-500" />
                <span>Most reacted emoji</span>
              </p>
              <div className="flex items-baseline gap-2.5 mt-1">
                <span className="text-4xl leading-none">{emojiStats[0].emoji}</span>
                <span className="text-2xl font-mono font-bold text-slate-900 tabular-nums">
                  <AnimatedNumber value={emojiStats[0].count} />
                </span>
                <span className="text-xs text-slate-500">reactions</span>
              </div>
            </div>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              <AnimatedNumber value={totalReactions} /> reactions in all chats
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {emojiStats.map((stat, idx) => (
              <span
                key={stat.emoji}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs tabular-nums ${
                  idx === 0
                    ? 'border-rose-200 bg-rose-50 text-rose-700 font-semibold'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <span className="text-sm leading-none">{stat.emoji}</span>
                <span className="font-mono">{formatNum(stat.count)}</span>
              </span>
            ))}
            {totalReactions > listedEmojiReactions && (
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono text-slate-500 tabular-nums">
                +{formatNum(totalReactions - listedEmojiReactions)} more
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Counted from message reactions in your chats (HTML and JSON exports). Notes: read on this device only.
          </p>
        </section>
      )}

      <section className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const active = category === cat;
          if (cat === 'Profile & insights' && !hasInsightSection) return null;
          if (cat !== 'All' && cat !== 'Profile & insights' && !availableSections.some((s) => s.section.category === cat)) {
            return null;
          }
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </section>

      {showInsights && (
        <div className="space-y-4">
          {profile.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl p-5">
              <h3 className="text-sm font-display font-bold text-slate-900 mb-3">Profile information</h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                {profile.map((row, idx) => (
                  <div key={`${row.label}-${idx}`} className="flex justify-between gap-4 text-xs">
                    <dt className="text-slate-500">{row.label}</dt>
                    <dd className="font-semibold text-slate-900 text-right break-words">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {insights.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl p-5">
              <h3 className="text-sm font-display font-bold text-slate-900 mb-3">Instagram insights</h3>
              <dl className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-2.5">
                {insights.map((row, idx) => (
                  <div key={`${row.label}-${idx}`} className="flex justify-between gap-4 text-xs border-b border-slate-50 pb-2">
                    <dt className="text-slate-500 capitalize">{row.label}</dt>
                    <dd className="font-semibold text-slate-900 text-right break-words max-w-[60%]">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      )}

      {showLists && visibleSections.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
          {visibleSections.map(({ section, list }) => {
            const note =
              section.key === 'likedPosts' && likedReelsCount > 0
                ? `${formatNum(likedReelsCount)} Reels · ${formatNum(Math.max(0, list.total - likedReelsCount))} other posts`
                : undefined;
            return (
              <SectionCard key={String(section.key)} section={section} list={list} note={note} />
            );
          })}
        </div>
      )}
    </div>
  );
}

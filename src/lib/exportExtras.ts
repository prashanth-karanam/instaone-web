import { strFromU8 } from 'fflate';
import { decodeHtmlEntities, parseHtmlExportDate } from './htmlExportParser';

/**
 * Reads the extra activity files that sit next to the message inbox in an
 * Instagram export ZIP (likes, comments, saves, connections, stories, searches,
 * link history, your own media, insights and viewed posts/ads).
 *
 * Everything runs locally on the ZIP bytes. Only the most recent items of each
 * list are kept so the vault stays small in IndexedDB; the full count is kept.
 */

export const EXTRA_ITEM_LIMIT = 250;

export interface ExtraItem {
  title: string;
  subtitle?: string;
  link?: string;
  time?: string;
}

export interface ExtraList {
  /** Full number of entries found in the export, even when items are capped. */
  total: number;
  items: ExtraItem[];
}

export interface ExportExtras {
  followers?: ExtraList;
  following?: ExtraList;
  blocked?: ExtraList;
  restricted?: ExtraList;
  pendingRequests?: ExtraList;
  recentlyUnfollowed?: ExtraList;

  likedPosts?: ExtraList;
  /** Full number of liked posts whose link is a Reel or video. */
  likedReelsCount?: number;
  likedComments?: ExtraList;
  yourComments?: ExtraList;
  savedPosts?: ExtraList;
  savedCollections?: ExtraList;

  storiesViewed?: ExtraList;
  storyLikes?: ExtraList;
  storyPolls?: ExtraList;

  recentSearches?: ExtraList;
  wordSearches?: ExtraList;
  profileSearches?: ExtraList;
  linkHistory?: ExtraList;

  ownReels?: ExtraList;
  ownStories?: ExtraList;
  ownReposts?: ExtraList;

  postsViewed?: ExtraList;
  videosWatched?: ExtraList;
  adsViewed?: ExtraList;

  insights?: Array<{ label: string; value: string }>;
  profile?: Array<{ label: string; value: string }>;
}

interface Builder {
  total: number;
  items: ExtraItem[];
  seen: Set<string>;
  add: (item: ExtraItem | null) => void;
}

function makeBuilder(): Builder {
  const items: ExtraItem[] = [];
  const seen = new Set<string>();
  return {
    total: 0,
    items,
    seen,
    add(item) {
      if (!item) return;
      const title = String(item.title || '').trim();
      if (!title && !item.link) return;
      this.total += 1;
      if (items.length >= EXTRA_ITEM_LIMIT) return;
      if (item.link) {
        const key = `${item.link}|${title}|${item.time || ''}`;
        if (seen.has(key)) return;
        seen.add(key);
      }
      items.push({ ...item, title: title || 'Untitled' });
    },
  };
}

function finish(b: Builder): ExtraList | undefined {
  if (b.total === 0) return undefined;
  return { total: b.total, items: b.items };
}

function htmlToText(fragment: string): string {
  return decodeHtmlEntities(
    String(fragment || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseAnyDate(text: string): string {
  const cleaned = htmlToText(text);
  if (!cleaned) return '';
  const m = cleaned.match(
    /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}, \d{4}(?:,? \d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?)?)\b/i
  );
  return m ? m[1] : '';
}

function decodeAttr(value: string): string {
  return decodeHtmlEntities(String(value || ''));
}

/** Walks the top-level `pam` entry blocks inside <main> using balanced div depth. */
function forEachTopLevelBlock(html: string, visit: (block: string) => void): void {
  const mainIdx = html.search(/<main\b/i);
  const source = mainIdx >= 0 ? html.slice(mainIdx) : html;
  const tokenRe = /<div\b[^>]*>|<\/div>/gi;
  let depth = 0;
  let blockStart = -1;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(source))) {
    const token = m[0];
    if (token[1] === '/') {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && blockStart >= 0) {
          visit(source.slice(blockStart, tokenRe.lastIndex));
          blockStart = -1;
        }
      }
    } else {
      if (depth === 0) {
        // Only treat top-level pam entries as blocks.
        if (/class="[^"]*\bpam\b/i.test(token)) {
          blockStart = m.index;
        }
      }
      depth += 1;
    }
  }
  if (blockStart >= 0) visit(source.slice(blockStart));
}

function timeOfBlock(block: string): string {
  const cls = block.match(/<div class="_3-94 _a6-o">([\s\S]*?)<\/div>/i);
  if (cls) return parseAnyDate(cls[1]);
  return parseAnyDate(block);
}

function simpleRow(block: string, label: string): string {
  const re = new RegExp(
    `<td[^>]*>\\s*${escapeRegExp(label)}\\s*<\\/td>\\s*<td[^>]*>([\\s\\S]*?)<\\/td>`,
    'i'
  );
  const m = re.exec(block);
  return m ? htmlToText(m[1]) : '';
}

function inlineRow(block: string, label: string): string {
  const re = new RegExp(
    `${escapeRegExp(label)}\\s*(?:<\\/div>|<\\/td>)?\\s*<div>\\s*<div>\\s*([\\s\\S]*?)<\\/div>`,
    'i'
  );
  const m = re.exec(block);
  return m ? htmlToText(m[1]) : '';
}

function labelValue(block: string, label: string): string {
  return simpleRow(block, label) || inlineRow(block, label);
}

function bestHref(block: string): string | undefined {
  const hrefs: string[] = [];
  const re = /<a\b[^>]*href="([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block))) hrefs.push(decodeAttr(m[1]));
  if (hrefs.length === 0) return undefined;
  const igPost = hrefs.find((h) => /instagram\.com\/(?:p|reel|reels|stories)\//i.test(h));
  if (igPost) return igPost;
  const igAny = hrefs.find((h) => /instagram\.com\//i.test(h) && !/scontent|cdninstagram/i.test(h));
  if (igAny) return igAny;
  const web = hrefs.find((h) => /^https?:\/\//i.test(h) && !/scontent|cdninstagram/i.test(h));
  return web;
}

function instagramProfileLink(href: string | undefined, username: string): string | undefined {
  if (href) {
    const m = href.match(/^https?:\/\/(?:www\.)?instagram\.com\/(?:_u\/)?([A-Za-z0-9._]+)\/?$/i);
    if (m && m[1] && m[1].toLowerCase() !== 'p' && m[1].toLowerCase() !== 'reel') {
      return `https://www.instagram.com/${m[1]}/`;
    }
  }
  const u = username.replace(/^@/, '');
  return u ? `https://www.instagram.com/${u}/` : undefined;
}

function firstH2(block: string): string {
  const m = block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
  return m ? htmlToText(m[1]) : '';
}

function anchorText(block: string): string {
  const m = block.match(/<a\b[^>]*>([\s\S]*?)<\/a>/i);
  return m ? htmlToText(m[1]) : '';
}

function trimTitle(text: string, max = 240): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function parsePostBlock(block: string): ExtraItem | null {
  const link = bestHref(block);
  const caption = labelValue(block, 'Caption');
  const username = simpleRow(block, 'Username').replace(/^@/, '');
  const name = simpleRow(block, 'Name');
  const time = timeOfBlock(block);
  if (!link && !caption && !username) return null;
  const title = trimTitle(caption || name || (username ? `@${username}` : '') || 'Post');
  const subtitleParts: string[] = [];
  if (username) subtitleParts.push(`@${username}`);
  else if (name) subtitleParts.push(name);
  return {
    title,
    subtitle: subtitleParts.join(' · ') || undefined,
    link,
    time: time || undefined,
  };
}

function isReelLink(link: string | undefined): boolean {
  return Boolean(link && /instagram\.com\/(?:reel|reels|video)\//i.test(link));
}

function countLikedReel(extras: ExportExtras, link: string | undefined): void {
  if (isReelLink(link)) extras.likedReelsCount = (extras.likedReelsCount || 0) + 1;
}

function parseOwnMediaBlock(block: string, fallbackTitle: string): ExtraItem | null {
  const caption = firstH2(block) || labelValue(block, 'Caption');
  const time = timeOfBlock(block);
  if (!caption && !time) return null;
  return {
    title: trimTitle(caption || fallbackTitle),
    subtitle: caption ? fallbackTitle : undefined,
    time: time || undefined,
  };
}

/** Connections pages (blocked, pending requests, unfollowed) list Name + Username rows. */
function parseConnectionBlock(block: string): ExtraItem | null {
  const username = simpleRow(block, 'Username').replace(/^@/, '');
  const name = simpleRow(block, 'Name');
  if (username || name) {
    return {
      title: name || username,
      subtitle: username && name ? `@${username}` : undefined,
      link: username ? `https://www.instagram.com/${username}/` : undefined,
      time: timeOfBlock(block) || undefined,
    };
  }
  return parseProfileBlock(block);
}

function parseProfileBlock(block: string): ExtraItem | null {
  const h2 = firstH2(block);
  const href = bestHref(block);
  const time = timeOfBlock(block);
  const aText = anchorText(block);
  const username = (h2 || aText || '').replace(/^@/, '').trim();
  if (!username) return null;
  const isUsername = !/\s/.test(username);
  const link = isUsername ? instagramProfileLink(href, username) : href;
  return {
    title: username,
    link,
    time: time || undefined,
  };
}

function rowsFromFlatTable(html: string): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];
  let m: RegExpExecArray | null;

  // Label cell + value cell rows (e.g. "Contact Syncing | True").
  const pairRe =
    /<td[^>]*class="[^"]*_a6_q[^"]*"[^>]*>\s*([A-Za-z][^<]{0,70}?)\s*<\/td>\s*<td[^>]*class="[^"]*_2piu[^"]*"[^>]*>([\s\S]*?)<\/td>/gi;
  while ((m = pairRe.exec(html))) {
    rows.push({ label: htmlToText(m[1]), value: htmlToText(m[2]) });
  }

  // colspan rows with label and nested value div (e.g. "Followers<div><div>128</div></div>").
  const inlineRe =
    /<td[^>]*class="[^"]*_a6_q[^"]*"[^>]*>\s*([A-Za-z][^<]{0,70}?)\s*<div>\s*<div>([\s\S]*?)<\/div>/gi;
  while ((m = inlineRe.exec(html))) {
    rows.push({ label: htmlToText(m[1]), value: htmlToText(m[2]) });
  }
  return rows.filter((r) => r.label && !/login|logout|password|session|device|email|phone|ip address|syncing/i.test(r.label));
}

function dedupeRows(rows: Array<{ label: string; value: string }>): Array<{ label: string; value: string }> {
  const seen = new Set<string>();
  const out: Array<{ label: string; value: string }> = [];
  for (const r of rows) {
    if (!r.value) continue;
    const key = r.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ label: trimTitle(r.label, 80), value: trimTitle(r.value, 400) });
  }
  return out;
}

function addList(
  extras: ExportExtras,
  key: keyof ExportExtras,
  builder: Builder
): void {
  const list = finish(builder);
  if (list) (extras as any)[key] = list;
}

function parseHtmlExtrasInto(extras: ExportExtras, lowerPath: string, html: string): void {
  const builders: Partial<Record<keyof ExportExtras, Builder>> = {};
  const b = (key: keyof ExportExtras): Builder => {
    if (!builders[key]) builders[key] = makeBuilder();
    return builders[key]!;
  };

  const base = lowerPath.split('/').pop() || lowerPath;
  let handler: ((block: string) => void) | null = null;

  // Connections
  if (/followers_and_following\/followers_1\.html$/.test(lowerPath)) {
    handler = (block) => b('followers').add(parseProfileBlock(block));
  } else if (/followers_and_following\/following\.html$/.test(lowerPath)) {
    handler = (block) => b('following').add(parseProfileBlock(block));
  } else if (/followers_and_following\/blocked_profiles\.html$/.test(lowerPath)) {
    handler = (block) => b('blocked').add(parseConnectionBlock(block));
  } else if (/followers_and_following\/restricted_profiles\.html$/.test(lowerPath)) {
    handler = (block) => b('restricted').add(parseConnectionBlock(block));
  } else if (/followers_and_following\/pending_follow_requests\.html$/.test(lowerPath)) {
    handler = (block) => b('pendingRequests').add(parseConnectionBlock(block));
  } else if (/followers_and_following\/recently_unfollowed_profiles\.html$/.test(lowerPath)) {
    handler = (block) => b('recentlyUnfollowed').add(parseConnectionBlock(block));
  }
  // Likes, saves, stories, viewed posts and ads (all share URL + Caption + Owner + time)
  else if (/likes\/liked_posts\.html$/.test(lowerPath)) {
    handler = (block) => {
      const item = parsePostBlock(block);
      countLikedReel(extras, item?.link);
      b('likedPosts').add(item);
    };
  } else if (/likes\/liked_comments\.html$/.test(lowerPath)) {
    handler = (block) => {
      const who = firstH2(block);
      const link = bestHref(block);
      const time = parseAnyDate(block.slice(block.lastIndexOf('<div class="_a6-p"') >= 0 ? block.lastIndexOf('<div class="_a6-p"') : 0));
      if (!who && !link) return;
      b('likedComments').add({
        title: who ? `@${who.replace(/^@/, '')}` : 'Comment',
        subtitle: 'Liked a comment',
        link,
        time: time || undefined,
      });
    };
  } else if (/comments\/post_comments_\d+\.html$/.test(lowerPath)) {
    handler = (block) => {
      const comment = inlineRow(block, 'Comment') || labelValue(block, 'Comment');
      const owner = (inlineRow(block, 'Media Owner') || simpleRow(block, 'Media Owner')).replace(/^@/, '');
      const time = simpleRow(block, 'Time') || timeOfBlock(block);
      if (!comment) return;
      b('yourComments').add({
        title: trimTitle(comment),
        subtitle: owner ? `on @${owner}` : undefined,
        link: owner ? `https://www.instagram.com/${owner}/` : undefined,
        time: time || undefined,
      });
    };
  } else if (/saved\/saved_posts\.html$/.test(lowerPath)) {
    handler = (block) => b('savedPosts').add(parsePostBlock(block));
  } else if (/saved\/saved_collections\.html$/.test(lowerPath)) {
    handler = (block) => {
      const name = simpleRow(block, 'Name');
      if (!name) return;
      const type = simpleRow(block, 'Type');
      const privacy = simpleRow(block, 'Privacy');
      const parts = [type, privacy].filter(Boolean);
      b('savedCollections').add({
        title: name,
        subtitle: parts.length ? parts.join(' · ') : undefined,
        time: simpleRow(block, 'Update time') || timeOfBlock(block) || undefined,
      });
    };
  } else if (/story_interactions\/stories_viewed\.html$/.test(lowerPath)) {
    handler = (block) => b('storiesViewed').add(parsePostBlock(block));
  } else if (/story_interactions\/story_likes\.html$/.test(lowerPath)) {
    handler = (block) => {
      const item = parsePostBlock(block) || parseProfileBlock(block);
      b('storyLikes').add(item);
    };
  } else if (/story_interactions\/polls\.html$/.test(lowerPath)) {
    handler = (block) => {
      const question = labelValue(block, 'Question') || inlineRow(block, 'Question');
      if (!question) return;
      const options: string[] = [];
      for (let i = 1; i <= 4; i++) {
        const opt = simpleRow(block, `Option ${i}`);
        if (opt && !/^\d+$/.test(opt)) options.push(opt);
      }
      b('storyPolls').add({
        title: trimTitle(question),
        subtitle: options.length ? trimTitle(options.join(' · '), 200) : undefined,
        time: timeOfBlock(block) || undefined,
      });
    };
  }
  // Searches & links
  else if (/recent_searches\/recent_searches\.html$/.test(lowerPath)) {
    handler = (block) => {
      const query = simpleRow(block, 'Search query');
      if (!query) return;
      b('recentSearches').add({
        title: trimTitle(query),
        time: simpleRow(block, 'Update time') || timeOfBlock(block) || undefined,
      });
    };
  } else if (/recent_searches\/word_or_phrase_searches\.html$/.test(lowerPath)) {
    handler = (block) => {
      const query = inlineRow(block, 'Search') || labelValue(block, 'Search');
      if (!query) return;
      b('wordSearches').add({
        title: trimTitle(query),
        time: simpleRow(block, 'Time') || timeOfBlock(block) || undefined,
      });
    };
  } else if (/recent_searches\/profile_searches\.html$/.test(lowerPath)) {
    handler = (block) => b('profileSearches').add(parseProfileBlock(block));
  } else if (/link_history\/link_history\.html$/.test(lowerPath)) {
    handler = (block) => {
      const url = simpleRow(block, 'Website link you visited');
      const title = simpleRow(block, 'Title of website page you visited');
      if (!url && !title) return;
      let host = '';
      try {
        host = url ? new URL(url).hostname.replace(/^www\./, '') : '';
      } catch {
        host = '';
      }
      b('linkHistory').add({
        title: trimTitle(title || host || url),
        subtitle: host || trimTitle(url, 120),
        link: /^https?:\/\//i.test(url) ? url : undefined,
        time: timeOfBlock(block) || undefined,
      });
    };
  }
  // Your own media
  else if (/\/media\/reels\.html$/.test(lowerPath)) {
    handler = (block) => b('ownReels').add(parseOwnMediaBlock(block, 'Reel'));
  } else if (/\/media\/stories\.html$/.test(lowerPath)) {
    handler = (block) => b('ownStories').add(parseOwnMediaBlock(block, 'Story'));
  } else if (/\/media\/reposts\.html$/.test(lowerPath)) {
    handler = (block) => b('ownReposts').add(parseOwnMediaBlock(block, 'Repost'));
  }
  // Viewed posts, watched videos, ads
  else if (/ads_and_topics\/posts_viewed\.html$/.test(lowerPath)) {
    handler = (block) => b('postsViewed').add(parsePostBlock(block));
  } else if (/ads_and_topics\/videos_watched\.html$/.test(lowerPath)) {
    handler = (block) => b('videosWatched').add(parsePostBlock(block));
  } else if (/ads_and_topics\/ads_viewed\.html$/.test(lowerPath)) {
    handler = (block) => b('adsViewed').add(parsePostBlock(block));
  }
  // Profile & insights key/value pages
  else if (/instagram_profile_information\.html$/.test(lowerPath)) {
    extras.profile = dedupeRows(rowsFromFlatTable(html));
    return;
  } else if (/past_instagram_insights\/(audience_insights|content_interactions|profiles_reached)\.html$/.test(lowerPath)) {
    const rows = dedupeRows(rowsFromFlatTable(html));
    if (rows.length) {
      const prefix = base.replace(/\.html$/i, '').replace(/_/g, ' ');
      extras.insights = [
        ...(extras.insights || []),
        ...rows.map((r) => ({ label: `${prefix}: ${r.label}`, value: r.value })),
      ];
    }
    return;
  } else {
    return;
  }

  if (!handler) return;
  forEachTopLevelBlock(html, handler);

  for (const key of Object.keys(builders) as Array<keyof ExportExtras>) {
    addList(extras, key, builders[key]!);
  }
}

interface JsonRow {
  label: string;
  value: string;
  href: string;
}

function rowsFromJsonItem(item: any): Map<string, JsonRow> {
  const map = new Map<string, JsonRow>();
  const lv = Array.isArray(item?.label_values) ? item.label_values : [];
  for (const row of lv) {
    if (!row) continue;
    const label = String(row.label || row.title || '').trim();
    if (!label) continue;
    map.set(label.toLowerCase(), {
      label,
      value: row.value != null ? String(row.value) : '',
      href: row.href ? String(row.href) : '',
    });
  }
  return map;
}

function parseJsonExtrasInto(extras: ExportExtras, lowerPath: string, raw: string): void {
  let json: any;
  try {
    json = JSON.parse(raw);
  } catch {
    return;
  }

  const listKeyFor = (path: string): keyof ExportExtras | null => {
    if (/followers_and_following\/followers_1\.json$/.test(path)) return 'followers';
    if (/followers_and_following\/following\.json$/.test(path)) return 'following';
    if (/likes\/liked_posts\.json$/.test(path)) return 'likedPosts';
    if (/likes\/liked_comments\.json$/.test(path)) return 'likedComments';
    if (/comments\/post_comments_\d+\.json$/.test(path)) return 'yourComments';
    if (/saved\/saved_posts\.json$/.test(path)) return 'savedPosts';
    if (/story_interactions\/stories_viewed\.json$/.test(path)) return 'storiesViewed';
    if (/story_interactions\/story_likes\.json$/.test(path)) return 'storyLikes';
    if (/recent_searches\/recent_searches\.json$/.test(path)) return 'recentSearches';
    if (/recent_searches\/word_or_phrase_searches\.json$/.test(path)) return 'wordSearches';
    if (/recent_searches\/profile_searches\.json$/.test(path)) return 'profileSearches';
    if (/link_history\/link_history\.json$/.test(path)) return 'linkHistory';
    if (/media\/reels\.json$/.test(path)) return 'ownReels';
    if (/media\/stories\.json$/.test(path)) return 'ownStories';
    if (/ads_and_topics\/posts_viewed\.json$/.test(path)) return 'postsViewed';
    if (/ads_and_topics\/videos_watched\.json$/.test(path)) return 'videosWatched';
    if (/ads_and_topics\/ads_viewed\.json$/.test(path)) return 'adsViewed';
    return null;
  };

  if (/instagram_profile_information\.json$/.test(lowerPath)) {
    const rows = rowsFromFlatTable(raw).filter((r) => r.value);
    if (rows.length) extras.profile = dedupeRows(rows);
    return;
  }

  const key = listKeyFor(lowerPath);
  if (!key) return;
  if (!Array.isArray(json)) return;
  const builder = makeBuilder();

  const pushItemFromRows = (rows: Map<string, JsonRow>, item: any) => {
    const get = (...labels: string[]) => {
      for (const l of labels) {
        const r = rows.get(l.toLowerCase());
        if (r && (r.value || r.href)) return r;
      }
      return null;
    };
    const url = get('URL', 'Website link you visited', 'link');
    const caption = get('Caption', 'Title of website page you visited', 'Title', 'Comment', 'Search query', 'Search');
    const owner = get('Username', 'Media Owner', 'Name');
    const time = get('Time', 'Update time', 'Upload Timestamp', 'Timestamp');
    const link = url?.href || url?.value || undefined;
    const title =
      caption?.value ||
      owner?.value ||
      (typeof item === 'string' ? item : '') ||
      item?.title ||
      link ||
      '';
    if (!title) return;
    const cleanLink = /^https?:\/\//i.test(String(link || '')) ? String(link) : undefined;
    if (key === 'likedPosts') countLikedReel(extras, cleanLink);
    builder.add({
      title: trimTitle(String(title)),
      subtitle: owner?.value && caption?.value ? `@${String(owner.value).replace(/^@/, '')}` : undefined,
      link: cleanLink,
      time: time?.value || undefined,
    });
  };

  for (const item of json) {
    if (typeof item === 'string') {
      builder.add({ title: trimTitle(item) });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const rows = rowsFromJsonItem(item);
    if (rows.size > 0) {
      pushItemFromRows(rows, item);
    } else if (key === 'likedPosts' && Array.isArray(item.string_list_data) && item.string_list_data.length > 0) {
      const entries = item.string_list_data as Array<{ href?: string }>;
      const href = entries[0]?.href;
      if (!href) continue;
      countLikedReel(extras, href);
      builder.add({
        title: trimTitle(String(item.title || href)),
        link: /^https?:\/\//i.test(href) ? href : undefined,
      });
    } else if (key === 'followers' || key === 'following' || key === 'profileSearches') {
      const title = String(item.string_list_data?.[0]?.href || item.title || '');
      const value = item.string_list_data?.[0]?.value || item.string_map_data?.Username?.value || item.title || '';
      if (!value && !title) continue;
      const username = String(value || title).replace(/^@/, '');
      builder.add({
        title: username,
        link: `https://www.instagram.com/${username}/`,
        time: item.string_list_data?.[0]?.timestamp
          ? new Date(Number(item.string_list_data[0].timestamp) * 1000).toISOString().slice(0, 10)
          : undefined,
      });
    }
  }
  addList(extras, key, builder);
}

/**
 * Reads every extra activity file from an already unzipped archive.
 * HTML files are the modern default export; JSON files work for older exports.
 */
export function extractExtrasFromUnzipped(unzipped: Record<string, Uint8Array>): ExportExtras {
  const extras: ExportExtras = {};

  for (const [relativePath, bytes] of Object.entries(unzipped)) {
    const lower = relativePath.toLowerCase().replace(/\\/g, '/');
    if (lower.endsWith('/') || lower.includes('__macosx')) continue;
    const isHtml = lower.endsWith('.html');
    const isJson = lower.endsWith('.json');
    if (!isHtml && !isJson) continue;

    const relevant =
      /followers_and_following\/(followers_1|following|blocked_profiles|restricted_profiles|pending_follow_requests|recently_unfollowed_profiles)\.(html|json)$/.test(lower) ||
      /likes\/(liked_posts|liked_comments)\.(html|json)$/.test(lower) ||
      /comments\/post_comments_\d+\.(html|json)$/.test(lower) ||
      /saved\/(saved_posts|saved_collections)\.html$/.test(lower) ||
      /story_interactions\/(stories_viewed|story_likes|polls)\.html$/.test(lower) ||
      /recent_searches\/(recent_searches|word_or_phrase_searches|profile_searches)\.(html|json)$/.test(lower) ||
      /link_history\/link_history\.(html|json)$/.test(lower) ||
      /\/media\/(reels|stories|reposts)\.(html|json)$/.test(lower) ||
      /ads_and_topics\/(posts_viewed|videos_watched|ads_viewed)\.(html|json)$/.test(lower) ||
      /instagram_profile_information\.(html|json)$/.test(lower) ||
      /past_instagram_insights\/(audience_insights|content_interactions|profiles_reached)\.html$/.test(lower);
    if (!relevant) continue;

    // Skip huge unrelated files; these are all modest except liked_posts and stories_viewed.
    try {
      const text = strFromU8(bytes);
      if (isHtml) {
        parseHtmlExtrasInto(extras, lower, text);
      } else {
        parseJsonExtrasInto(extras, lower, text);
      }
    } catch {
      // Ignore a file that cannot be read; other files still load.
    }
  }

  return extras;
}

/** True when at least one extra section was found. */
export function hasAnyExtras(extras: ExportExtras | null | undefined): boolean {
  if (!extras) return false;
  for (const value of Object.values(extras)) {
    if (Array.isArray(value)) {
      if (value.length > 0) return true;
    } else if (value && typeof value === 'object' && typeof (value as ExtraList).total === 'number' && (value as ExtraList).total > 0) {
      return true;
    }
  }
  return false;
}

/** Utility for tests and callers that need a stable date string from an export timestamp. */
export function formatExtraTime(label: string): string {
  const ms = parseHtmlExportDate(label);
  return ms ? new Date(ms).toISOString() : '';
}

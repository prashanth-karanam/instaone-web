import { strFromU8, unzip, type Unzipped } from 'fflate';
import type { RawInstagramExportFile } from './instagramParser';
import { parseInstagramHtmlExport } from './htmlExportParser';
import { extractExtrasFromUnzipped, type ExportExtras } from './exportExtras';

/** Live import progress, so totals can climb while a big ZIP is still loading. */
export interface ImportProgress {
  phase: 'reading' | 'unzipping' | 'parsing' | 'saving';
  percent: number;
  bytesRead?: number;
  totalBytes?: number;
  filesDone?: number;
  filesTotal?: number;
  threadsDone?: number;
  threadsTotal?: number;
  messages?: number;
  reels?: number;
  reactions?: number;
  topEmoji?: { emoji: string; count: number } | null;
  likedReels?: number;
}

/**
 * Files inside an Instagram export that the app can read. Photos and videos are
 * skipped before decompression, so a large ZIP with media does not fill the
 * phone's memory.
 */
const EXTRAS_FILE_RE =
  /(?:followers_and_following\/(?:followers_1|following|blocked_profiles|restricted_profiles|pending_follow_requests|recently_unfollowed_profiles)|likes\/(?:liked_posts|liked_comments)|comments\/post_comments_\d+|saved\/(?:saved_posts|saved_collections)|story_interactions\/(?:stories_viewed|story_likes|polls)|recent_searches\/(?:recent_searches|word_or_phrase_searches|profile_searches)|link_history\/link_history|\/media\/(?:reels|stories|reposts)|ads_and_topics\/(?:posts_viewed|videos_watched|ads_viewed)|instagram_profile_information|past_instagram_insights\/(?:audience_insights|content_interactions|profiles_reached))\.(?:html|json)$/;

/** True for chat pages, chat JSON and the extra activity pages in the export. */
export function isNeededExportFile(name: string): boolean {
  const lower = String(name || '').toLowerCase().replace(/\\/g, '/');
  if (!lower || lower.endsWith('/') || lower.includes('__macosx')) return false;
  const isJson = lower.endsWith('.json');
  const isHtml = lower.endsWith('.html');
  if (!isJson && !isHtml) return false;
  if (isHtml && lower.includes('/messages/inbox/') && /\/message[^/]*\.html$/.test(lower)) {
    return true;
  }
  if (isJson && lower.includes('/messages/')) return true;
  return EXTRAS_FILE_RE.test(lower);
}

function describeZipError(message: string): string {
  if (/invalid zip|unexpected eof|corrupt|invalid|truncated/i.test(message)) {
    return 'This ZIP could not be read. It may be incomplete or damaged. Download the export from Instagram again and pick the ZIP file itself (not a file inside an unzipped folder or part of a split archive).';
  }
  return `Failed to read ZIP archive: ${message}`;
}

/** Opens an Instagram export ZIP once and returns the files the app needs. */
export async function unzipArchive(
  zipFileOrBuffer: File | Blob | ArrayBuffer | Uint8Array,
  onProgress?: (progress: ImportProgress) => void
): Promise<Unzipped> {
  let uint8: Uint8Array;

  if (zipFileOrBuffer instanceof Uint8Array) {
    uint8 = zipFileOrBuffer;
  } else if (zipFileOrBuffer instanceof ArrayBuffer) {
    uint8 = new Uint8Array(zipFileOrBuffer);
  } else {
    const total = typeof zipFileOrBuffer.size === 'number' ? zipFileOrBuffer.size : 0;
    const stream = typeof zipFileOrBuffer.stream === 'function' ? zipFileOrBuffer.stream() : null;
    if (stream && total > 0) {
      // Read in chunks so the progress bar moves while a 300 MB file loads.
      const reader = stream.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          chunks.push(value);
          loaded += value.byteLength;
          onProgress?.({
            phase: 'reading',
            percent: Math.min(55, Math.round((loaded / total) * 55)),
            bytesRead: loaded,
            totalBytes: total,
          });
        }
      }
      const merged = new Uint8Array(loaded);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      uint8 = merged;
    } else {
      const arrayBuf = await zipFileOrBuffer.arrayBuffer();
      uint8 = new Uint8Array(arrayBuf);
    }
  }

  if (uint8.length === 0) {
    throw new Error('This file is empty. Choose the export .zip file that Instagram gave you.');
  }

  // ZIP files start with "PK". HTML error pages and renamed files do not.
  const looksLikeZip = uint8.length >= 4 && uint8[0] === 0x50 && uint8[1] === 0x4b;
  if (!looksLikeZip) {
    const head = strFromU8(uint8.subarray(0, 64)).trimStart().toLowerCase();
    if (head.startsWith('<')) {
      throw new Error(
        'This file is a web page, not a ZIP archive. Open the export link from Instagram again and download the .zip file.'
      );
    }
    throw new Error(
      'This file is not a ZIP archive. Choose the Instagram export .zip file itself. Do not rename it or unzip it first.'
    );
  }

  onProgress?.({ phase: 'unzipping', percent: 58 });
  return new Promise<Unzipped>((resolve, reject) => {
    unzip(uint8, { filter: (file) => isNeededExportFile(file.name) }, (err, data) => {
      if (err) {
        reject(new Error(describeZipError(err.message || String(err))));
      } else {
        onProgress?.({ phase: 'unzipping', percent: 70 });
        resolve(data);
      }
    });
  });
}

/**
 * Extracts and parses all chat threads from an Instagram export ZIP archive.
 * Supports standard Meta exports (`your_instagram_activity/messages/inbox/* /message_*.json`)
 * as well as HTML chat pages (`message_*.html`) and direct JSON zip archives.
 */
export async function extractInstagramJsonFromUnzipped(
  unzipped: Unzipped,
  onProgress?: (done: number, total: number) => void
): Promise<RawInstagramExportFile[]> {
  const parsedFiles: RawInstagramExportFile[] = [];
  const entries = Object.entries(unzipped);
  let processed = 0;

  for (const [relativePath, fileBytes] of entries) {
    processed += 1;
    if (onProgress && (processed === entries.length || processed % 4 === 0)) {
      onProgress(processed, entries.length);
    }
    // Let the page paint the live progress between files.
    if (processed % 4 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    const lowerPath = relativePath.toLowerCase();

    const isJson = lowerPath.endsWith('.json');
    // Newer Instagram exports ship chat pages as message_1.html under inbox/.
    const isMessageHtml =
      lowerPath.endsWith('.html') &&
      lowerPath.includes('/messages/inbox/') &&
      /\/message[^/]*\.html$/i.test(lowerPath);

    // Skip directories, mac metadata, and unrelated files
    if (
      lowerPath.endsWith('/') ||
      lowerPath.includes('__macosx') ||
      (!isJson && !isMessageHtml)
    ) {
      continue;
    }

    try {
      if (isMessageHtml) {
        const html = strFromU8(fileBytes);
        const thread = parseInstagramHtmlExport(html, relativePath);
        if (thread) {
          const htmlParts = relativePath.split(/[/\\]/);
          const fileName = htmlParts.slice(-2).join('/');
          parsedFiles.push({ fileName: fileName || relativePath, data: thread });
        }
        continue;
      }

      // Extra activity JSON files (likes, connections, etc.) are read by the
      // extras parser, not as threads.
      if (!lowerPath.includes('/messages/')) continue;

      const text = strFromU8(fileBytes);
      const json = JSON.parse(text);

      // Check if it's an Instagram thread (contains messages array) or prebuilt vault array
      const isIgThread =
        json && typeof json === 'object' && Array.isArray((json as { messages?: unknown }).messages);
      const isVaultArray = Array.isArray(json) && json.some((item) => item?.totalReels !== undefined);

      if (isIgThread || isVaultArray) {
        // Use the base filename or parent folder for friendly display
        const pathParts = relativePath.split(/[/\\]/);
        const fileName = pathParts.slice(-2).join('/');
        parsedFiles.push({ fileName: fileName || relativePath, data: json });
      }
    } catch {
      // Ignore unparseable or corrupted JSON entries in archive
    }
  }

  return parsedFiles;
}

export async function extractInstagramJsonFromZip(
  zipFileOrBuffer: File | Blob | ArrayBuffer | Uint8Array
): Promise<RawInstagramExportFile[]> {
  const unzipped = await unzipArchive(zipFileOrBuffer);
  return extractInstagramJsonFromUnzipped(unzipped);
}

export interface ParsedInstaArchive {
  threads: RawInstagramExportFile[];
  extras: ExportExtras;
}

/** Single pass over the ZIP: chat threads for the leaderboard plus all extra activity data. */
export async function parseInstaArchive(
  zipFileOrBuffer: File | Blob | ArrayBuffer | Uint8Array,
  onProgress?: (progress: ImportProgress) => void
): Promise<ParsedInstaArchive> {
  const unzipped = await unzipArchive(zipFileOrBuffer, onProgress);
  onProgress?.({ phase: 'parsing', percent: 72 });
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const extras = extractExtrasFromUnzipped(unzipped);
  onProgress?.({ phase: 'parsing', percent: 78, likedReels: extras.likedReelsCount || 0 });
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const threads = await extractInstagramJsonFromUnzipped(unzipped, (done, total) => {
    onProgress?.({
      phase: 'parsing',
      percent: 78 + Math.round((done / Math.max(1, total)) * 12),
      filesDone: done,
      filesTotal: total,
      likedReels: extras.likedReelsCount || 0,
    });
  });
  return { threads, extras };
}

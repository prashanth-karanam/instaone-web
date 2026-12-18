import test from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';
import { decodeIgMojibake, extractReelShortcode, getInitials } from './mojibake';
import { gradeFor, parseLikes, scoreFeed } from './feedScoring';
import {
  aggregateGlobalStats,
  buildHighlightsFallback,
  computeNightScore,
  computeRatio,
  computeResponseReflex,
  computeStreakStats,
  formatDateKey,
  formatNum,
  formatReactionTime,
} from './telemetry';
import {
  parseInstagramExportFiles,
  parseInstagramExportFilesWithProgress,
  type ParseProgress,
} from './instagramParser';
import { extractInstagramJsonFromZip, isNeededExportFile, unzipArchive } from './zipParser';
import { parseInstagramHtmlExport } from './htmlExportParser';
import { buildRoastPrompt, generateLocalAiRoast } from './aiRoast';
import { extractExtrasFromUnzipped } from './exportExtras';
import { filterAndSortFriends } from './filter';
import { DEMO_FRIENDS } from './demoData';

test('decodeIgMojibake decodes Latin-1 UTF-8 sequences and leaves normal Unicode intact', () => {
  assert.equal(decodeIgMojibake('\u00f0\u009f\u0092\u0080'), '💀');
  assert.equal(decodeIgMojibake('Maya \u00f0\u009f\u0094\u00a5'), 'Maya 🔥');
  assert.equal(decodeIgMojibake('Already clean 💀'), 'Already clean 💀');
  assert.equal(decodeIgMojibake('ASCII text'), 'ASCII text');
});

test('extractReelShortcode and getInitials handle edge cases', () => {
  assert.equal(extractReelShortcode('https://www.instagram.com/reel/C9xMaya01/?igsh=123'), 'C9xMaya01');
  assert.equal(extractReelShortcode('https://instagram.com/p/AbC_12-3/'), 'AbC_12-3');
  assert.equal(extractReelShortcode('hello world'), '');
  assert.equal(getInitials('Maya Lin'), 'ML');
  assert.equal(getInitials('@priya.codes'), 'PC');
});

test('formatNum formats integers consistently with en-US commas and handles edge cases', () => {
  assert.equal(formatNum(19060), '19,060');
  assert.equal(formatNum(2840), '2,840');
  assert.equal(formatNum(0), '0');
  assert.equal(formatNum(null), '0');
  assert.equal(formatNum(undefined), '0');
  assert.equal(formatNum(NaN), '0');
});

test('computeStreakStats returns 0 for empty input and computes active/peak streaks accurately', () => {
  const empty = computeStreakStats([], 1700000000000);
  assert.equal(empty.displayStreak, 0);
  assert.equal(empty.bestStreak, 0);

  const day = 19700;
  const nowMs = day * 86400000;
  const streaks = computeStreakStats([day - 10, day - 9, day - 8, day - 7, day - 1, day], nowMs);
  assert.equal(streaks.bestStreak, 4);
  assert.equal(streaks.activeStreak, 2);
  assert.equal(streaks.displayStreak, 2);
});

test('computeRatio always sums to 100 and handles zero totals safely', () => {
  assert.deepEqual(computeRatio(0, 0), { friendRatio: 50, youRatio: 50 });
  const r = computeRatio(2, 3);
  assert.equal(r.friendRatio, 67);
  assert.equal(r.youRatio, 33);
  assert.equal(r.friendRatio + r.youRatio, 100);
});

test('computeResponseReflex returns null without alternating turns and computes median cleanly', () => {
  assert.equal(computeResponseReflex([{ isMe: true, timestampMs: 100000 }]), null);
  const res = computeResponseReflex([
    { isMe: false, timestampMs: 1000000 },
    { isMe: true, timestampMs: 1030000 },
    { isMe: false, timestampMs: 1090000 },
    { isMe: true, timestampMs: 1180000 },
  ]);
  assert.equal(res?.medianSeconds, 60);
  assert.equal(res?.label, '1m median reply');
});

test('parseInstagramExportFiles merges multi-file threads, deduplicates, infers viewer, and avoids fake likes', () => {
  const dayMs = 1730000000000;
  const file1 = {
    fileName: 'message_1.json',
    data: {
      participants: [{ name: 'Alex' }, { name: 'Maya \u00f0\u009f\u0094\u00a5' }],
      messages: [
        {
          sender_name: 'Maya \u00f0\u009f\u0094\u00a5',
          timestamp_ms: dayMs,
          share: {
            link: 'https://www.instagram.com/reel/ReelOne123/',
            original_content_owner: 'film.archive',
            share_text: 'Look at this #cinema',
          },
          reactions: [{ reaction: '\u00f0\u009f\u0092\u0080', actor: 'Alex' }],
        },
      ],
    },
  };
  const file2 = {
    fileName: 'message_2.json',
    data: {
      participants: [{ name: 'Maya \u00f0\u009f\u0094\u00a5' }, { name: 'Alex' }],
      messages: [
        {
          sender_name: 'Maya \u00f0\u009f\u0094\u00a5',
          timestamp_ms: dayMs,
          share: { link: 'https://www.instagram.com/reel/ReelOne123/' },
        },
        {
          sender_name: 'Alex',
          timestamp_ms: dayMs + 45000,
          share: {
            link: 'https://www.instagram.com/reel/ReelTwo456/',
            original_content_owner: 'tokyo.frames',
          },
        },
      ],
    },
  };
  const file3 = {
    fileName: 'message_1_other.json',
    data: {
      participants: [{ name: 'Alex' }, { name: 'Marcus' }],
      messages: [
        {
          sender_name: 'Marcus',
          timestamp_ms: dayMs + 90000,
          share: { link: 'https://www.instagram.com/reel/ReelThree789/' },
        },
      ],
    },
  };

  const parsed = parseInstagramExportFiles([file1, file2, file3], { nowMs: dayMs + 100000 });
  assert.equal(parsed.detectedViewerName, 'Alex');
  assert.equal(parsed.threadsMerged, 2);
  assert.equal(parsed.friends.length, 2);

  const maya = parsed.friends[0];
  assert.equal(maya.name, 'Maya 🔥');
  assert.equal(maya.totalReels, 2);
  assert.equal(maya.friendCount, 1);
  assert.equal(maya.youCount, 1);
  assert.equal(maya.reactions[0].emoji, '💀');
  assert.equal(maya.totalReelLikes, null);
  assert.equal(maya.responseReflex, '45s median reply');
  assert.equal(maya.fastestReelReplySeconds, 45);
  assert.equal(parsed.highlights.fastestReelReply?.seconds, 45);
  assert.equal(parsed.highlights.fastestReelReply?.actor, 'Alex');
  assert.equal(parsed.highlights.totalReactions, 1);
  assert.deepEqual(parsed.highlights.emojiStats, [{ emoji: '💀', count: 1 }]);
  assert.equal(parsed.highlights.totalReels, 3);
  assert.equal(parsed.highlights.reelsSent, 1);
});

test('parseInstagramExportFilesWithProgress reports live totals and matches the sync result', async () => {
  const dayMs = 1730000000000;
  const files = [
    {
      fileName: 'message_1.json',
      data: {
        participants: [{ name: 'Alex' }, { name: 'Maya' }],
        messages: [
          {
            sender_name: 'Maya',
            timestamp_ms: dayMs,
            share: { link: 'https://www.instagram.com/reel/ReelOne123/' },
            reactions: [{ reaction: '\u2764\uFE0F', actor: 'Alex' }],
          },
          {
            sender_name: 'Alex',
            timestamp_ms: dayMs + 5000,
            share: { link: 'https://www.instagram.com/reel/ReelTwo456/' },
          },
        ],
      },
    },
    {
      fileName: 'message_2.json',
      data: {
        participants: [{ name: 'Alex' }, { name: 'Marcus' }],
        messages: [
          {
            sender_name: 'Marcus',
            timestamp_ms: dayMs + 9000,
            share: { link: 'https://www.instagram.com/reel/ReelThree789/' },
          },
        ],
      },
    },
  ];
  const events: ParseProgress[] = [];
  const live = await parseInstagramExportFilesWithProgress(files, { nowMs: dayMs + 10000 }, (p) =>
    events.push(p)
  );
  const sync = parseInstagramExportFiles(files, { nowMs: dayMs + 10000 });
  assert.ok(events.length >= 2);
  assert.equal(events[events.length - 1].threadsDone, 2);
  assert.equal(events[events.length - 1].reels, 3);
  assert.equal(events[events.length - 1].reactions, 1);
  assert.equal(live.highlights.totalReels, sync.highlights.totalReels);
  assert.equal(live.highlights.totalReactions, sync.highlights.totalReactions);
  assert.equal(live.friends.length, sync.friends.length);
});

test('filterAndSortFriends and aggregateGlobalStats work deterministically', () => {
  const groups = filterAndSortFriends(DEMO_FRIENDS, '', 'groups');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].name, 'Weekend Crew Chat');

  const nightOwls = filterAndSortFriends(DEMO_FRIENDS, 'maya', 'night');
  assert.equal(nightOwls.length, 1);
  assert.equal(nightOwls[0].id, 'demo_maya');

  const stats = aggregateGlobalStats(DEMO_FRIENDS);
  assert.equal(stats.totalThreads, 6);
  assert.ok(stats.totalReels > 0);
  assert.equal(computeNightScore(new Array(24).fill(0), 0), 0);
});

test('extractInstagramJsonFromZip reads zip buffers and extracts Instagram messages JSON', async () => {
  const fileContent = JSON.stringify({
    participants: [{ name: 'Alex' }, { name: 'Jordan' }],
    messages: [
      {
        sender_name: 'Jordan',
        timestamp_ms: 1730000000000,
        share: { link: 'https://www.instagram.com/reel/C9xDemoZip/' },
      },
    ],
  });

  const zipData = zipSync({
    'your_instagram_activity/messages/inbox/jordan_123/message_1.json': strToU8(fileContent),
    'unrelated_notes.txt': strToU8('not a json file'),
  });

  const extracted = await extractInstagramJsonFromZip(zipData);
  assert.equal(extracted.length, 1);
  assert.ok(extracted[0].fileName.includes('message_1.json'));
  assert.equal((extracted[0].data as any).participants[0].name, 'Alex');
});

test('parseInstagramHtmlExport reads HTML export chat pages (reel attachments, text, dates)', () => {
  const html = `
    <h1>bestie</h1><aside>Generated by my_user on <time>Wednesday</time></aside>
    <div class="pam _3-95 _2ph- _a6-g uiBoxWhite noborder"><h2 class="_3-95 _2pim">bestie</h2><div class="_3-95 _a6-p"><div><div></div><div>bestie sent an attachment.</div><div><div><div>Funny #reels clip</div><div>page.one</div><div><a target="_blank" href="https://www.instagram.com/reel/ABC123/?id=1_2">https://www.instagram.com/reel/ABC123/?id=1_2</a></div></div></div><div></div></div></div><div class="_3-94 _a6-o">Dec 08, 2026 5:11 am</div></div>
    <div class="pam _3-95 _2ph- _a6-g uiBoxWhite noborder"><h2 class="_3-95 _2pim">me</h2><div class="_3-95 _a6-p"><div><div></div><div>Ooh acha &#039;lol&#039;</div><div></div><div></div></div></div><div class="_3-94 _a6-o">Dec 04, 2026 4:25 am</div></div>
  `;
  const thread = parseInstagramHtmlExport(html, 'inbox/bestie_1/message_1.html');
  assert.ok(thread);
  assert.equal(thread.title, 'bestie');
  assert.equal(thread.messages.length, 2);
  assert.equal(thread.messages[0].sender_name, 'bestie');
  assert.equal(thread.messages[0].share?.link, 'https://www.instagram.com/reel/ABC123/?id=1_2');
  assert.equal(thread.messages[0].share?.share_text, 'Funny #reels clip');
  assert.equal(thread.messages[0].share?.original_content_owner, 'page.one');
  assert.equal(thread.messages[0].timestamp_ms, Date.UTC(2026, 11, 8, 5, 11));
  assert.equal(thread.messages[1].content, "Ooh acha 'lol'");
  assert.equal(thread.messages[1].sender_name, 'me');
  assert.deepEqual(thread.participants.map((p) => p.name), ['bestie', 'me']);
});

test('extractInstagramJsonFromZip reads HTML export chat pages too', async () => {
  const html = `
    <h1>friend</h1>
    <div class="pam _3-95 _2ph- _a6-g uiBoxWhite noborder"><h2>friend</h2><div class="_3-95 _a6-p"><div><div>friend sent an attachment.</div><div><div><div>caption</div><div>creator</div><div><a href="https://www.instagram.com/reel/ZIPHTML1/">https://www.instagram.com/reel/ZIPHTML1/</a></div></div></div></div></div><div class="_3-94 _a6-o">Dec 08, 2026 5:11 am</div></div>
  `;
  const zipData = zipSync({
    'your_instagram_activity/messages/inbox/friend_1/message_1.html': strToU8(html),
    'your_instagram_activity/messages/chats.html': strToU8('<h1>Chats</h1>'),
  });
  const extracted = await extractInstagramJsonFromZip(zipData);
  assert.equal(extracted.length, 1);
  assert.ok(extracted[0].fileName.includes('message_1.html'));
  assert.equal((extracted[0].data as any).messages[0].share.link, 'https://www.instagram.com/reel/ZIPHTML1/');
});

test('generateLocalAiRoast and buildRoastPrompt generate coherent outputs across all styles', () => {
  const friend = DEMO_FRIENDS[0];
  const roast = generateLocalAiRoast(friend, 'You', 'roast');
  assert.ok(roast.length > 20);
  const diagnosis = generateLocalAiRoast(friend, 'You', 'diagnosis');
  assert.ok(diagnosis.includes('Diagnosis:') && diagnosis.includes('Prescription:'));
  const wholesome = generateLocalAiRoast(friend, 'You', 'wholesome');
  assert.ok(wholesome.length > 20);
  const promptRoast = buildRoastPrompt(friend, 'You', 'roast');
  assert.ok(promptRoast.includes('TELEMETRY DATA'));
});

test('parseLikes understands K/M suffixes, separators and junk', () => {
  assert.equal(parseLikes('12.3K'), 12300);
  assert.equal(parseLikes('1,234'), 1234);
  assert.equal(parseLikes('2M'), 2000000);
  assert.equal(parseLikes('987'), 987);
  assert.equal(parseLikes(''), null);
  assert.equal(parseLikes('liked by you'), null);
});

test('scoreFeed rewards a varied feed and flags a monotone one', () => {
  const varied = Array.from({ length: 20 }, (_, i) => ({
    author: `creator${i}`,
    caption: `post ${i}`,
    likesText: '5K',
    hasVideo: i % 2 === 0,
  }));
  const good = scoreFeed(varied);
  assert.ok(good.overall >= 80);
  assert.equal(good.grade, gradeFor(good.overall));

  const monotone = Array.from({ length: 20 }, () => ({
    author: 'repost_account',
    caption: 'same thing',
    likesText: '',
    hasVideo: true,
  }));
  const bad = scoreFeed(monotone);
  assert.ok(bad.overall < good.overall);
  assert.ok(bad.recommendations.length > 0);
});

test('scoreFeed never produces NaN on an empty sample', () => {
  const empty = scoreFeed([]);
  assert.equal(empty.overall, 0);
  assert.equal(empty.sampleSize, 0);
  assert.equal(empty.grade, '—');
  assert.ok(Number.isFinite(empty.variety));
  assert.ok(empty.recommendations.length > 0);
});

test('HTML reactions, fastest reel reaction/reply and emoji totals are computed from chat pages', () => {
  const block = (sender: string, time: string, inner: string, reactions = '') =>
    `<div class="pam _3-95 _2ph- _a6-g uiBoxWhite noborder"><h2 class="_3-95 _2pim">${sender}</h2><div class="_3-95 _a6-p"><div><div></div>${inner}<div></div></div><div></div>${reactions}</div><div class="_3-94 _a6-o">${time}</div></div>`;
  const reel = (name: string, who: string, caption: string) =>
    `<div>${who} sent an attachment.</div><div><div><div>${caption}</div><div>creator</div><div><a href="https://www.instagram.com/reel/${name}/">https://www.instagram.com/reel/${name}/</a></div></div></div>`;
  const html = `<html><body><h1>bestie</h1>
    ${block('bestie', 'Dec 08, 2026 12:00 pm', reel('BESTIE1', 'bestie', 'Cat clip'), '<ul class="_a6-q"><li><span>😂me</span></li></ul>')}
    ${block('me', 'Dec 08, 2026 12:02 pm', reel('MINE1', 'You', 'My clip'), '<ul class="_a6-q"><li><span>🔥bestie</span></li></ul>')}
    ${block('bestie', 'Dec 08, 2026 12:03 pm', '<div>Reacted 🔥 to your message </div>')}
    ${block('me', 'Dec 08, 2026 12:05 pm', reel('MINE2', 'You', 'Second clip'))}
    ${block('bestie', 'Dec 08, 2026 12:06 pm', '<div>lol</div>')}
  </body></html>`;
  const thread = parseInstagramHtmlExport(html, 'inbox/bestie_1/message_1.html');
  assert.ok(thread);
  // Reaction list text must not leak into the message content.
  assert.equal(thread.messages[0].share?.share_text, 'Cat clip');
  assert.equal(thread.messages[0].reactions?.[0]?.reaction, '😂');
  assert.equal(thread.messages[0].reactions?.[0]?.actor, 'me');
  assert.equal(thread.messages[2].content, 'Reacted 🔥 to your message');

  const parsed = parseInstagramExportFiles([{ fileName: 'message_1.html', data: thread }], {
    nowMs: Date.UTC(2026, 11, 8, 13, 0),
  });
  assert.equal(parsed.friends.length, 1);
  const bestie = parsed.friends[0];
  assert.equal(bestie.name, 'bestie');
  assert.equal(bestie.totalReels, 3);
  assert.equal(bestie.friendCount, 1);
  assert.equal(bestie.youCount, 2);

  // The "Reacted 🔥" event comes 1 minute after my Reel; HTML labels are minute-only.
  assert.equal(bestie.fastestReelReactionSeconds, 60);
  assert.equal(bestie.fastestReelReplySeconds, 60);
  const h = parsed.highlights;
  assert.equal(h.fastestReelReaction?.seconds, 60);
  assert.equal(h.fastestReelReaction?.emoji, '🔥');
  assert.equal(h.fastestReelReaction?.actor, 'bestie');
  assert.equal(h.fastestReelReaction?.granularitySeconds, 60);
  assert.equal(h.fastestReelReply?.seconds, 60);
  assert.equal(h.fastestReelReply?.actor, 'bestie');
  // 🔥 is counted once (from the Reacted event), not twice from the message reaction list.
  const fire = h.emojiStats.find((e) => e.emoji === '🔥');
  const joy = h.emojiStats.find((e) => e.emoji === '😂');
  assert.equal(fire?.count, 1);
  assert.equal(joy?.count, 1);
  assert.equal(h.totalReactions, 2);
  assert.equal(h.busiestReelHour?.count, 3);
  assert.equal(h.busiestReelDate?.count, 3);
  assert.equal(h.topSendHour?.count, 2);
  assert.equal(h.topSendDate?.count, 2);
  assert.equal(h.totalReels, 3);
  assert.equal(h.reelsSent, 2);
});

test('formatReactionTime, formatDateKey and fallback highlights handle old vaults', () => {
  assert.equal(formatReactionTime(45), '45s');
  assert.equal(formatReactionTime(0), 'under 1s');
  assert.equal(formatReactionTime(0, 60), 'under 1 min');
  assert.equal(formatReactionTime(60, 60), '1m');
  assert.equal(formatReactionTime(150), '2m 30s');
  assert.equal(formatReactionTime(null), '—');
  assert.equal(formatDateKey('2026-12-08'), 'Dec 8, 2026');
  assert.equal(formatDateKey(null), '—');

  const demo = buildHighlightsFallback(DEMO_FRIENDS);
  assert.ok(demo.emojiStats.length > 0);
  assert.ok(demo.totalReactions > 0);
  assert.ok(demo.busiestReelHour && demo.busiestReelHour.count > 0);
  assert.equal(demo.busiestReelDate, null);
});

test('unzipArchive skips media, keeps messages and extras, and explains bad files', async () => {
  assert.equal(isNeededExportFile('your_instagram_activity/messages/inbox/a/message_1.html'), true);
  assert.equal(isNeededExportFile('your_instagram_activity/likes/liked_posts.html'), true);
  assert.equal(isNeededExportFile('media/posts/photo.jpg'), false);
  assert.equal(isNeededExportFile('__MACOSX/._message_1.html'), false);

  const zipData = zipSync({
    'media/posts/photo.jpg': strToU8('x'.repeat(20000)),
    'your_instagram_activity/messages/inbox/bestie_1/message_1.html': strToU8(
      '<h1>bestie</h1><div class="pam"><h2>bestie</h2><div class="_3-95 _a6-p"><div><div>hi</div></div></div><div class="_3-94 _a6-o">Dec 08, 2026 12:00 pm</div></div>'
    ),
    'your_instagram_activity/likes/liked_posts.html': strToU8('<main></main>'),
  });
  const unzipped = await unzipArchive(zipData);
  assert.ok(!('media/posts/photo.jpg' in unzipped));
  assert.ok('your_instagram_activity/messages/inbox/bestie_1/message_1.html' in unzipped);
  assert.ok('your_instagram_activity/likes/liked_posts.html' in unzipped);

  await assert.rejects(() => unzipArchive(strToU8('<html>not a zip</html>')), /web page, not a ZIP/i);
  await assert.rejects(() => unzipArchive(strToU8('plain text')), /not a ZIP archive/i);
  await assert.rejects(() => unzipArchive(new Uint8Array()), /empty/i);
});

test('extractExtrasFromUnzipped reads extra HTML export files without login data', () => {
  const likedPostsHtml = `<main>
    <div class="pam _3-95 _2ph- _a6-g uiBoxWhite noborder"><div class="_3-95 _a6-p"><div class="pam"><div class="_a6-p"><table>
      <tr><td colspan="2" class="_a6_q">URL<div><a href="https://www.instagram.com/p/ABC123/">https://www.instagram.com/p/ABC123/</a></div></td></tr>
      <tr><td class="_a6_q">Caption</td><td class="_2piu _a6_r">Cat video</td></tr>
      <tr><td colspan="2" class="_a6_q"><div><div class="pam"><h2>Owner</h2><div class="_a6-p"><table><tr><td class="_a6_q">Username</td><td class="_2piu _a6_r">catpage</td></tr></table></div></div></div></td></tr>
    </table></div></div></div><div class="_3-94 _a6-o">Dec 09, 2026 2:09 am</div></div>
    <div class="pam _3-95 _2ph- _a6-g uiBoxWhite noborder"><div class="_3-95 _a6-p"><div class="pam"><div class="_a6-p"><table>
      <tr><td colspan="2" class="_a6_q">URL<div><a href="https://www.instagram.com/reel/REEL999/">https://www.instagram.com/reel/REEL999/</a></div></td></tr>
      <tr><td class="_a6_q">Caption</td><td class="_2piu _a6_r">Dance clip</td></tr>
    </table></div></div></div><div class="_3-94 _a6-o">Dec 08, 2026 2:09 am</div></div>
  </main>`;
  const followersHtml = `<main>
    <div class="pam _3-95 _2ph- _a6-g uiBoxWhite noborder"><div class="_a6-p"><div><div><a href="https://www.instagram.com/fan_one">fan_one</a></div><div>Dec 08, 2026 7:45 pm</div></div></div></div>
  </main>`;
  const commentsHtml = `<main>
    <div class="pam _3-95 _2ph- _a6-g uiBoxWhite noborder"><div class="_a6-p"><table>
      <tr><td colspan="2" class="_2pin _a6_q">Comment<div><div>Nice one</div></div></td></tr>
      <tr><td colspan="2" class="_2pin _a6_q">Media Owner<div><div>creator.x</div></div></td></tr>
      <tr><td class="_2pin _a6_q">Time</td><td class="_2pin _2piu _a6_r">Dec 08, 2026 9:07 pm</td></tr>
    </table></div></div>
  </main>`;
  const profileHtml = `<main><table>
    <tr><td class="_a6_q">Last Login</td><td class="_2piu _a6_r">Dec 08, 2026 10:15 am</td></tr>
    <tr><td class="_a6_q">First Story Time</td><td class="_2piu _a6_r">Aug 19, 2026 10:29 pm</td></tr>
  </table></main>`;
  const extras = extractExtrasFromUnzipped({
    'your_instagram_activity/likes/liked_posts.html': strToU8(likedPostsHtml),
    'connections/followers_and_following/followers_1.html': strToU8(followersHtml),
    'your_instagram_activity/comments/post_comments_1.html': strToU8(commentsHtml),
    'personal_information/personal_information/instagram_profile_information.html': strToU8(profileHtml),
  });
  assert.equal(extras.likedPosts?.total, 2);
  assert.equal(extras.likedReelsCount, 1);
  assert.equal(extras.likedPosts?.items[0].link, 'https://www.instagram.com/p/ABC123/');
  assert.equal(extras.likedPosts?.items[0].subtitle, '@catpage');
  assert.equal(extras.likedPosts?.items[0].time, 'Dec 09, 2026 2:09 am');
  assert.equal(extras.followers?.items[0].title, 'fan_one');
  assert.equal(extras.yourComments?.items[0].title, 'Nice one');
  assert.equal(extras.yourComments?.items[0].subtitle, 'on @creator.x');
  assert.deepEqual(extras.profile, [{ label: 'First Story Time', value: 'Aug 19, 2026 10:29 pm' }]);
});

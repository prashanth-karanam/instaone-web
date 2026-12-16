import { strFromU8, unzip, type Unzipped } from 'fflate';
import type { RawInstagramExportFile } from './instagramParser';
import { parseInstagramHtmlExport } from './htmlExportParser';

/**
 * Extracts and parses all relevant JSON files from an Instagram export ZIP archive.
 * Supports standard Meta exports (`your_instagram_activity/messages/inbox/* /message_*.json`)
 * as well as direct JSON zip archives.
 */
export async function extractInstagramJsonFromZip(
  zipFileOrBuffer: File | Blob | ArrayBuffer | Uint8Array
): Promise<RawInstagramExportFile[]> {
  let uint8: Uint8Array;

  if (zipFileOrBuffer instanceof Uint8Array) {
    uint8 = zipFileOrBuffer;
  } else if (zipFileOrBuffer instanceof ArrayBuffer) {
    uint8 = new Uint8Array(zipFileOrBuffer);
  } else {
    const arrayBuf = await zipFileOrBuffer.arrayBuffer();
    uint8 = new Uint8Array(arrayBuf);
  }

  const unzipped = await new Promise<Unzipped>((resolve, reject) => {
    unzip(uint8, (err, data) => {
      if (err) {
        reject(new Error(`Failed to read ZIP archive: ${err.message}`));
      } else {
        resolve(data);
      }
    });
  });

  const parsedFiles: RawInstagramExportFile[] = [];

  for (const [relativePath, fileBytes] of Object.entries(unzipped)) {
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

      const text = strFromU8(fileBytes);
      const json = JSON.parse(text);

      // Check if it's an Instagram thread (contains messages array) or prebuilt Reel Wrapped vault array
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

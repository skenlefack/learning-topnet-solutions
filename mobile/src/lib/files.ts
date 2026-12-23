// ============================================================================
// Topnet Academy mobile — open a document (lesson PDF, certificate) in the
// phone's own viewer: downloaded once to the cache, then previewed; the share
// sheet ("Open with…") when no viewer is available. The web opens a tab.
// ============================================================================
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

/** A safe file name, keeping the extension */
function fileName(name: string) {
  return name.replace(/[^\w.-]+/g, '_').slice(-120) || 'document.pdf';
}

export async function openDocument(
  url: string,
  options: { name: string; mimeType?: string; headers?: Record<string, string> },
) {
  if (Platform.OS === 'web') {
    await WebBrowser.openBrowserAsync(url);
    return;
  }
  const mimeType = options.mimeType || 'application/pdf';
  const folder = new Directory(Paths.cache, 'documents');
  folder.create({ idempotent: true });
  let file = new File(folder, fileName(options.name));
  if (!file.exists) {
    file = await File.downloadFileAsync(url, file, { headers: options.headers });
  }
  if (await File.canPreview(file, { mimeType })) {
    await File.preview(file, { mimeType, title: options.name });
  } else if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType });
  } else {
    await WebBrowser.openBrowserAsync(url);
  }
}

/** A document already on the phone (saved with a downloaded course) */
export async function openLocalDocument(uri: string, options: { name: string; mimeType?: string }) {
  const mimeType = options.mimeType || 'application/pdf';
  const file = new File(uri);
  if (await File.canPreview(file, { mimeType })) {
    await File.preview(file, { mimeType, title: options.name });
  } else if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType });
  } else {
    throw new Error('No viewer');
  }
}

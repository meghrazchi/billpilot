export const receiptAccept = 'image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif,.heic,.heif';
const maxBytes = 15 * 1024 * 1024;
const extensions = /\.(jpe?g|png|gif|webp|heic|heif)$/i;

/** Why a file cannot be used as a receipt, or null when it can. The API checks the content again. */
export function receiptFileProblem(file: File): string | null {
  // Some browsers report no type for HEIC photos, so the name is accepted too.
  if (!file.type.startsWith('image/') && !extensions.test(file.name)) return 'Choose a photo: JPEG, PNG, GIF, WebP or HEIC.';
  if (file.size > maxBytes) return 'This file is larger than 15 MB.';
  return null;
}

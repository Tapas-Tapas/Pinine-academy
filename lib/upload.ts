import apiClient, { errorMessage } from './apiClient';

/** Upload an image straight to Cloudinary with a short-lived signature from the backend.
 * `label` (a book or notice title, a name) becomes a readable file name, so files can be told
 * apart in the Cloudinary console. Returns the hosted URL and public id. Throws with a readable message on failure. */
export async function uploadImage(
  file: File,
  kind: 'cover' | 'notice' | 'question' | 'team',
  label?: string,
): Promise<{ url: string; public_id: string }> {
  const { data: s } = await apiClient.post('/admin/uploads/sign', { kind, label: label?.trim() || undefined });
  if (file.size > s.max_bytes) throw new Error(`The file is larger than ${Math.round(s.max_bytes / 1048576)} MB.`);
  const fd = new FormData();
  fd.append('file', file);
  fd.append('api_key', s.api_key);
  fd.append('timestamp', String(s.timestamp));
  fd.append('folder', s.folder);
  fd.append('public_id', s.public_id);
  fd.append('signature', s.signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${s.cloud_name}/${kind === 'notice' ? 'auto' : 'image'}/upload`, { method: 'POST', body: fd });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || 'Upload failed.');
  return { url: body.secure_url, public_id: body.public_id };
}

/** The sentence to show when an upload fails: our own size/Cloudinary message, or the server's. */
export const uploadError = (e: unknown, fallback: string) =>
  e instanceof Error && !('response' in e) ? e.message : errorMessage(e, fallback);

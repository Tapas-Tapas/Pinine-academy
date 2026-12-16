import apiClient from './apiClient';

/** Upload an image straight to Cloudinary with a short-lived signature from the backend.
 * Returns the hosted URL and public id. Throws with a readable message on failure. */
export async function uploadImage(file: File, kind: 'cover' | 'notice' | 'question' | 'topper' | 'team'): Promise<{ url: string; public_id: string }> {
  const { data: s } = await apiClient.post('/admin/uploads/sign', { kind });
  if (file.size > s.max_bytes) throw new Error(`The file is larger than ${Math.round(s.max_bytes / 1048576)} MB.`);
  const fd = new FormData();
  fd.append('file', file);
  fd.append('api_key', s.api_key);
  fd.append('timestamp', String(s.timestamp));
  fd.append('folder', s.folder);
  fd.append('signature', s.signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${s.cloud_name}/${kind === 'notice' ? 'auto' : 'image'}/upload`, { method: 'POST', body: fd });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || 'Upload failed.');
  return { url: body.secure_url, public_id: body.public_id };
}

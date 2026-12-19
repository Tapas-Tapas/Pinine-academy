'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { ApiBook, BOOK_CATEGORIES, bookCategoryLabel, fromApiBook, inr } from '@/lib/pinene';
import { uploadImage } from '@/lib/upload';
import { CROP, useImageCropper } from './ImageCropper';
import { AdminBody, AdminHeader, Check, Field, FormCard, MobileActions } from './admin';
import { BookCover, CoverTile } from './BookCover';

const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Social Science', 'Mental Ability', 'Social Studies', 'Science', 'All subjects'];
const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 200);

export function BookForm({ book }: { book?: ApiBook }) {
  const router = useRouter();
  const editing = !!book;
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [f, setF] = useState({
    title: book?.title || '',
    slug: book?.slug || '',
    subtitle: book?.subtitle || '',
    category: book?.category || 'class_11_12',
    class_level: book?.class_level || '',
    subject: book?.subject || 'Physics',
    useful_for: book?.useful_for || '',
    author: book?.author || 'Pinene Academy',
    edition: book?.edition || '',
    isbn: book?.isbn || '',
    pages: book?.pages ? String(book.pages) : '',
    description: book?.description || '',
    price: book ? String(Number(book.price)) : '',
    mrp: book ? String(Number(book.mrp)) : '',
    stock: book?.stock !== undefined ? String(book.stock) : '100',
    cover_url: book?.cover_url || '',
    cover_public_id: (book as any)?.cover_public_id || '',
    cover_color: book?.cover_color || '#161A47',
    series: book?.series || '',
    module: book?.module ? String(book.module) : '',
    module_to: book?.module_to ? String(book.module_to) : '',
  });
  const [flags, setFlags] = useState({ is_active: book?.is_active ?? true, is_featured: !!book?.is_featured });
  const [slugTouched, setSlugTouched] = useState(editing);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const onTitle = (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, title: e.target.value, slug: slugTouched ? f.slug : slugify(e.target.value) });

  const { crop, dialog: cropDialog } = useImageCropper();

  const pickCover = async (picked: File) => {
    const file = await crop(picked, CROP.bookCover);
    if (!file) return;
    setUploading(true);
    try {
      const { url, public_id } = await uploadImage(file, 'cover', f.title);
      setF((x) => ({ ...x, cover_url: url, cover_public_id: public_id }));
      toast.success('Cover uploaded');
    } catch (e) {
      toast.error(e instanceof Error && !('response' in e) ? e.message : errorMessage(e, 'Could not upload the cover.'), {
        description: 'You can paste an image URL instead.',
      });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!f.title.trim()) return toast.error('Add the book title.');
    if (!f.slug.trim()) return toast.error('Add a web address (slug).');
    const price = Number(f.price);
    const mrp = Number(f.mrp || f.price);
    if (!price) return toast.error('Set a selling price.');
    if (price > mrp) return toast.error('Price can’t be more than MRP.');
    setBusy(true);
    const payload = {
      title: f.title.trim(),
      slug: slugify(f.slug),
      subtitle: f.subtitle.trim(),
      category: f.category,
      class_level: f.class_level.trim(),
      subject: f.subject,
      useful_for: f.useful_for.trim(),
      author: f.author.trim(),
      edition: f.edition.trim(),
      isbn: f.isbn.trim(),
      pages: f.pages ? Number(f.pages) : null,
      description: f.description.trim(),
      price: price.toFixed(2),
      mrp: mrp.toFixed(2),
      stock: Number(f.stock) || 0,
      cover_url: f.cover_url.trim(),
      cover_public_id: f.cover_public_id,
      cover_color: /^#[0-9a-f]{6}$/i.test(f.cover_color) ? f.cover_color : '#161A47',
      series: f.series.trim(),
      module: f.series.trim() && f.module ? Number(f.module) : null,
      module_to: f.series.trim() && f.module && f.module_to && Number(f.module_to) > Number(f.module) ? Number(f.module_to) : null,
      ...flags,
    };
    try {
      const { data } = editing ? await apiClient.patch(`/admin/books/${book!.id}`, payload) : await apiClient.post('/admin/books', payload);
      toast.success(editing ? 'Book saved' : 'Book added', { description: data?.title });
      router.push('/admin/books');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the book.'));
    } finally {
      setBusy(false);
    }
  };

  const preview = fromApiBook({
    id: book?.id || 0,
    slug: f.slug,
    title: f.title || 'Book title',
    subtitle: f.subtitle,
    category: f.category,
    class_level: f.class_level,
    subject: f.subject,
    useful_for: f.useful_for,
    author: f.author,
    edition: f.edition,
    pages: null,
    description: '',
    price: f.price || '0',
    mrp: f.mrp || f.price || '0',
    in_stock: Number(f.stock) > 0,
    cover_url: f.cover_url,
    cover_color: f.cover_color,
    is_featured: flags.is_featured,
  });

  const actions = (
    <button onClick={save} disabled={busy || uploading} className="btn btn-teal">
      {busy ? 'Saving…' : editing ? 'Save book' : 'Add book'}
    </button>
  );

  return (
    <>
      <AdminHeader title={editing ? 'Edit book' : 'Add book'} back={{ href: '/admin/books', label: 'Books' }}>
        <div className="hidden gap-2 md:flex">{actions}</div>
      </AdminHeader>
      <AdminBody className="grid grid-cols-[minmax(0,1fr)] gap-4 space-y-0 pb-24 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-4">
          <FormCard title="Book information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Title" className="sm:col-span-2">
                <input className="field" value={f.title} onChange={onTitle} placeholder="Physics for Class 12, Part 2" maxLength={200} />
              </Field>
              <Field label="Web address" hint={`pineneacademy.in/books/${f.slug || '…'}`}>
                <input
                  className="field"
                  value={f.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setF({ ...f, slug: e.target.value });
                  }}
                />
              </Field>
              <Field label="Subtitle">
                <input className="field" value={f.subtitle} onChange={set('subtitle')} placeholder="With chapter-wise PYQs" />
              </Field>
              <Field label="Store section">
                <select className="field" value={f.category} onChange={set('category')}>
                  {BOOK_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Subject">
                <select className="field" value={f.subject} onChange={set('subject')}>
                  {Array.from(new Set([...SUBJECTS, f.subject])).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Class" hint="e.g. Class 11, Class 12">
                <input className="field" value={f.class_level} onChange={set('class_level')} />
              </Field>
              <Field label="Useful for" hint="e.g. JEE and NEET">
                <input className="field" value={f.useful_for} onChange={set('useful_for')} />
              </Field>
              <Field label="Series" hint="Modules of one series are shown together, e.g. JEE Physics">
                <input className="field" value={f.series} onChange={set('series')} maxLength={80} placeholder="JEE Physics" />
              </Field>
              <Field label="First module" hint={f.series ? 'Where this book starts in the series: 1, 5…' : 'Set a series first'}>
                <input className="field" inputMode="numeric" disabled={!f.series.trim()} value={f.module} onChange={(e) => setF({ ...f, module: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
              </Field>
              <Field label="Last module" hint="For a book of several modules, e.g. 4 for modules 1–4. Empty for one module.">
                <input className="field" inputMode="numeric" disabled={!f.module} value={f.module_to} onChange={(e) => setF({ ...f, module_to: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
              </Field>
              <Field label="Author">
                <input className="field" value={f.author} onChange={set('author')} />
              </Field>
              <Field label="Edition">
                <input className="field" value={f.edition} onChange={set('edition')} placeholder="2026–27" />
              </Field>
              <Field label="ISBN">
                <input className="field" value={f.isbn} onChange={set('isbn')} />
              </Field>
              <Field label="Pages">
                <input className="field" inputMode="numeric" value={f.pages} onChange={(e) => setF({ ...f, pages: e.target.value.replace(/\D/g, '') })} />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <textarea className="field min-h-[96px]" value={f.description} onChange={set('description')} placeholder="Complete Class 12 Physics with solved examples, exercises and chapter-wise JEE and NEET PYQs." />
              </Field>
            </div>
          </FormCard>

          <FormCard title="Price and stock">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Selling price (₹)">
                <input className="field" inputMode="decimal" value={f.price} onChange={set('price')} />
              </Field>
              <Field label="MRP (₹)" hint="Printed price. Leave empty if same.">
                <input className="field" inputMode="decimal" value={f.mrp} onChange={set('mrp')} />
              </Field>
              <Field label="Stock (copies)">
                <input className="field" inputMode="numeric" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value.replace(/\D/g, '') })} />
              </Field>
            </div>
            <div className="mt-3">
              <Check label="Show on the store" checked={flags.is_active} onChange={(v) => setFlags({ ...flags, is_active: v })} />
              <Check label="Feature on the home page" checked={flags.is_featured} onChange={(v) => setFlags({ ...flags, is_featured: v })} />
            </div>
          </FormCard>

          <FormCard title="Cover">
            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
              <Field label="Front cover image" hint="JPG, PNG or WebP. After choosing, you crop it to the book card’s shape. Without one, a drawn cover in the colour on the right is used.">
                <div className="flex gap-2">
                  <input className="field" placeholder="https://… or /books/covers/…" value={f.cover_url} onChange={(e) => setF({ ...f, cover_url: e.target.value, cover_public_id: '' })} />
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) pickCover(file);
                    }}
                  />
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="btn btn-ghost shrink-0">
                    <Upload className="h-4 w-4" /> {uploading ? 'Uploading…' : 'Upload'}
                  </button>
                </div>
              </Field>
              <Field label="Cover colour">
                <div className="flex gap-2">
                  <input type="color" className="h-[42px] w-12 shrink-0 cursor-pointer rounded-lg border border-line" value={f.cover_color} onChange={set('cover_color')} aria-label="Pick cover colour" />
                  <input className="field font-mono" value={f.cover_color} onChange={set('cover_color')} maxLength={7} />
                </div>
              </Field>
            </div>
          </FormCard>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <section className="pa-card p-4">
            <h2 className="mb-3 font-display text-[15px] font-semibold">Preview on the store</h2>
            <CoverTile>
              <BookCover book={preview} />
            </CoverTile>
            <p className="mt-3 text-[11px] font-semibold text-teal">
              {bookCategoryLabel(f.category)} · {f.subject}
            </p>
            <p className="font-display text-[16px] font-semibold">{preview.title}</p>
            <p className="mt-1 flex items-center gap-2">
              <span className="font-display font-semibold">{inr(preview.price)}</span>
              {preview.mrp && <span className="text-[13px] text-slate line-through">{inr(preview.mrp)}</span>}
            </p>
            <p className={`mt-1 text-[12px] font-semibold ${Number(f.stock) > 0 ? 'text-ok' : 'text-live'}`}>{Number(f.stock) > 0 ? 'In stock' : 'Out of stock'}</p>
            {!flags.is_active && <p className="mt-1 text-[12px] text-slate">Hidden from the store</p>}
          </section>
        </aside>
      </AdminBody>
      <MobileActions>{actions}</MobileActions>
      {cropDialog}
    </>
  );
}

'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { ApiBook, fromApiBook, inr, moduleRange } from '@/lib/pinene';
import { AdminBody, AdminHeader, Table, Td } from '@/components/pa/admin';
import { BookCover } from '@/components/pa/BookCover';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { Spinner } from '@/components/pa/Section';

export default function AdminBooksPage() {
  const { items, setItems, loading, error } = useList<ApiBook>('/admin/books?page_size=400');
  const [q, setQ] = useState('');
  // Books replaced by a newer set stay in the list for past orders; show the store's books first.
  const [show, setShow] = useState<'live' | 'hidden' | 'all'>('live');
  const [hiding, setHiding] = useState<ApiBook | null>(null);
  const counts = useMemo(() => {
    const hidden = items.filter((b) => b.is_active === false).length;
    return { live: items.length - hidden, hidden, all: items.length };
  }, [items]);
  const list = items.filter((b) => {
    if (show === 'live' && b.is_active === false) return false;
    if (show === 'hidden' && b.is_active !== false) return false;
    return !q || `${b.title} ${b.series || ''} ${b.subject} ${b.class_level} ${b.category}`.toLowerCase().includes(q.toLowerCase());
  });

  const setActive = async (b: ApiBook, is_active: boolean) => {
    try {
      const { data } = is_active ? await apiClient.patch(`/admin/books/${b.id}`, { is_active }) : (await apiClient.delete(`/admin/books/${b.id}`), { data: { ...b, is_active: false } });
      setItems(items.map((x) => (x.id === b.id ? data : x)));
      toast.success(is_active ? `${b.title} is back on the store` : `${b.title} hidden from the store`);
      setHiding(null);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not update the book.'));
    }
  };

  return (
    <>
      <AdminHeader title="Books" sub="Titles, prices and stock on the store.">
        <Link href="/admin/books/new" className="btn btn-teal">
          Add book
        </Link>
      </AdminHeader>
      <AdminBody>
        {/* Same layout as the other admin lists: filter tabs on the left, search on the right. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="group" aria-label="Which books to list" className="seg max-w-full self-start overflow-x-auto">
            {([
              ['live', 'On store'],
              ['hidden', 'Hidden'],
              ['all', 'All'],
            ] as const).map(([v, label]) => (
              <button key={v} data-active={show === v} aria-pressed={show === v} onClick={() => setShow(v)}>
                {label} <span className="num ml-1 opacity-60">{counts[v]}</span>
              </button>
            ))}
          </div>
          <label className="relative">
            <span className="sr-only">Search books</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" />
            <input className="field w-full pl-9 sm:w-72" placeholder="Search title, series, subject or class" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {error && <p className="rounded-lg bg-live-soft px-3 py-2 text-sm text-live">Could not load books. Check that the backend is running.</p>}
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <Table head={['Book', 'Section', 'Price', 'Stock', 'Status', { label: '', className: 'text-right' }]}>
            {list.map((b) => {
              const book = fromApiBook(b);
              return (
                <tr key={b.id}>
                  <Td>
                    <span className="flex items-center gap-3">
                      <BookCover book={book} size="xs" className="h-11 w-8" />
                      <span>
                        <span className="block font-semibold">{b.title}</span>
                        <span className="text-[12px] text-slate">
                          {b.series ? [b.series, moduleRange(book)].filter(Boolean).join(' · ') : [b.subject, b.class_level].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </span>
                  </Td>
                  <Td>{book.category}</Td>
                  <Td className="num whitespace-nowrap">
                    {inr(book.price)}
                    {book.mrp && <span className="ml-1 text-[12px] text-slate line-through">{inr(book.mrp)}</span>}
                  </Td>
                  <Td className={(b.stock ?? 0) < 10 ? 'num font-semibold text-live' : 'num'}>{b.stock ?? '—'}</Td>
                  <Td>
                    {b.is_active === false ? <span className="tag bg-paper-2 text-slate">Hidden</span> : <span className="tag bg-teal-soft text-teal">On store</span>}
                    {b.is_featured && <span className="tag ml-1 bg-mustard-soft text-mustard-dark">Featured</span>}
                  </Td>
                  <Td className="whitespace-nowrap text-right text-[13px] font-semibold">
                    <Link href={`/admin/books/${b.id}/edit`} className="mr-3 text-teal">
                      Edit
                    </Link>
                    {b.is_active === false ? (
                      <button onClick={() => setActive(b, true)} className="text-ink hover:text-teal">
                        Show
                      </button>
                    ) : (
                      <button onClick={() => setHiding(b)} className="text-live">
                        Hide
                      </button>
                    )}
                  </Td>
                </tr>
              );
            })}
            {!list.length && (
              <tr>
                <Td className="py-10 text-center text-slate">
                  {!items.length ? 'No books yet. Add the first one.' : q ? 'No books match your search.' : show === 'hidden' ? 'No hidden books.' : 'No books on the store.'}
                </Td>
              </tr>
            )}
          </Table>
        )}
      </AdminBody>
      <ConfirmDelete
        open={!!hiding}
        onOpenChange={(v) => !v && setHiding(null)}
        title="Hide this book from the store?"
        body={
          <>
            <b className="text-ink">{hiding?.title}</b> will no longer be shown or orderable. Past orders keep their details, and you can show it again any time.
          </>
        }
        confirmLabel="Hide book"
        onConfirm={() => hiding && setActive(hiding, false)}
      />
    </>
  );
}

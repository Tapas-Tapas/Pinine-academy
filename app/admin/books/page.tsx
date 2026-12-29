'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { ApiBook, fromApiBook, moduleRange } from '@/lib/pinene';
import { AdminBody, AdminHeader, Table, Td } from '@/components/pa/admin';
import { BookCover } from '@/components/pa/BookCover';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { Spinner } from '@/components/pa/Section';
import { SetPrices } from '@/components/pa/SetPrices';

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
      <AdminHeader title="Books" sub="Set prices, and the books shown in each set.">
        <Link href="/admin/books/new" className="h5-btn h5-btn-green">
          Add book
        </Link>
      </AdminHeader>
      <AdminBody>
        <SetPrices />
        {/* Same layout as the other admin lists: filter tabs on the left, search on the right. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="group" aria-label="Which books to list" className="h5-tabs max-w-full self-start overflow-x-auto">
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
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-h5-muted" />
            <input className="h5-input w-full pl-9 sm:w-72" placeholder="Search title, series, subject or class" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {error && <p className="rounded-lg bg-h5-red-soft px-3 py-2 text-[15px] text-h5-red">Could not load books. Check that the backend is running.</p>}
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <Table head={['Book', 'Section', 'Status', { label: '', className: 'text-right' }]}>
            {list.map((b) => {
              const book = fromApiBook(b);
              return (
                <tr key={b.id}>
                  <Td>
                    <span className="flex items-center gap-3">
                      <BookCover book={book} size="xs" className="h-11 w-8" />
                      <span>
                        <span className="block font-semibold">{b.title}</span>
                        <span className="text-[13px] text-h5-muted">
                          {b.series ? [b.series, moduleRange(book)].filter(Boolean).join(' · ') : [b.subject, b.class_level].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </span>
                  </Td>
                  <Td>{book.category}</Td>
                  <Td>
                    {b.is_active === false ? <span className="h5-k bg-h5-ice text-h5-muted">Hidden</span> : <span className="h5-k bg-h5-green-soft text-h5-green">On store</span>}
                  </Td>
                  <Td className="whitespace-nowrap text-right text-[14px] font-semibold">
                    <Link href={`/admin/books/${b.id}/edit`} className="mr-3 text-h5-blue font-bold">
                      Edit
                    </Link>
                    {b.is_active === false ? (
                      <button onClick={() => setActive(b, true)} className="text-h5-text hover:text-h5-blue font-bold">
                        Show
                      </button>
                    ) : (
                      <button onClick={() => setHiding(b)} className="text-h5-red">
                        Hide
                      </button>
                    )}
                  </Td>
                </tr>
              );
            })}
            {!list.length && (
              <tr>
                <Td className="py-10 text-center text-h5-muted">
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
            <b className="text-h5-text">{hiding?.title}</b> will no longer be shown or orderable. Past orders keep their details, and you can show it again any time.
          </>
        }
        confirmLabel="Hide book"
        onConfirm={() => hiding && setActive(hiding, false)}
      />
    </>
  );
}

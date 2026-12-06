'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { ApiBook, fromApiBook, inr } from '@/lib/pinene';
import { AdminBody, AdminHeader, Table, Td } from '@/components/pa/admin';
import { BookCover } from '@/components/pa/BookCover';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { Spinner } from '@/components/pa/Section';

export default function AdminBooksPage() {
  const { items, setItems, loading, error } = useList<ApiBook>('/admin/books?page_size=100', null);
  const [q, setQ] = useState('');
  const [hiding, setHiding] = useState<ApiBook | null>(null);
  const list = items.filter((b) => !q || `${b.title} ${b.subject} ${b.class_level} ${b.category}`.toLowerCase().includes(q.toLowerCase()));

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
        <label className="relative block sm:w-72">
          <span className="sr-only">Search books</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" />
          <input className="field pl-9" placeholder="Search by title, subject or class" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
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
                        <span className="text-[12px] text-slate">{[b.subject, b.class_level].filter(Boolean).join(' · ')}</span>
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
                <Td className="py-10 text-center text-slate">{items.length ? 'No books match your search.' : 'No books yet. Add the first one.'}</Td>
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

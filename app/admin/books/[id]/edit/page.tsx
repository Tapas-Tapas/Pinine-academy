'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import apiClient from '@/lib/apiClient';
import { ApiBook } from '@/lib/pinene';
import { BookForm } from '@/components/pa/BookForm';
import { Spinner } from '@/components/pa/Section';

export default function EditBookPage() {
  const { id } = useParams<{ id: string }>();
  const [book, setBook] = useState<ApiBook | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    apiClient
      .get(`/admin/books/${id}`)
      .then((r) => setBook(r.data))
      .catch(() => setError(true));
  }, [id]);

  if (error) return <p className="px-8 py-16 text-center text-h5-muted">Couldn&apos;t load this book.</p>;
  if (!book) return <div className="grid place-items-center py-24"><Spinner /></div>;
  return <BookForm book={book} />;
}

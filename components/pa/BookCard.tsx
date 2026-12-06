'use client';

import Link from 'next/link';
import { Check, Plus, Star } from 'lucide-react';
import { Book, bookClassLabel, bookHref, inr } from '@/lib/pinene';
import { useCart } from '@/lib/CartContext';
import { cn } from '@/lib/utils';
import { BookCover, CoverTile } from './BookCover';

export function useAddBook() {
  const { addToCart, items } = useCart();
  const inCart = (id: number) => items.some((i) => i.book_id === Number(id));
  const add = (b: Book) =>
    addToCart({
      id: b.id,
      slug: b.slug,
      title: b.title,
      price: Number(b.price),
      category: b.category,
      subject: b.subject,
      image_url: b.image_url,
      inStock: b.inStock,
      stock_quantity: b.stock_quantity,
    });
  return { add, inCart };
}

function Badge({ text }: { text: string }) {
  const cls =
    text === 'Out of stock'
      ? 'bg-live-soft text-live'
      : text === 'New edition'
        ? 'bg-mustard-soft text-mustard-dark'
        : 'bg-teal-soft text-teal';
  return <span className={cn('tag absolute left-3 top-3 z-10', cls)}>{text}</span>;
}

/** Card on the Books page (and home "Books for every class"). */
export function BookCard({ book, variant = 'store' }: { book: Book; variant?: 'store' | 'home' }) {
  const { add, inCart } = useAddBook();
  const out = book.inStock === false;
  const added = inCart(book.id);
  const mrp = book.mrp && Number(book.mrp) > Number(book.price) ? book.mrp : undefined;

  return (
    <article className="pa-card group flex min-w-0 flex-col p-3">
      <Link href={bookHref(book)} className="relative block" aria-label={`${book.title} details`}>
        {variant === 'store' && book.badge && <Badge text={book.badge} />}
        <CoverTile>
          <BookCover book={book} className="transition-transform duration-300 group-hover:-translate-y-1" />
        </CoverTile>
      </Link>
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        <p className="text-[11px] font-semibold text-teal">{variant === 'home' ? bookClassLabel(book).toUpperCase().replace(' AND ', ' / ') : bookClassLabel(book)}</p>
        <h3 className="mt-0.5 font-display text-[16px] font-semibold leading-snug">
          <Link href={bookHref(book)} className="hover:text-teal">
            {book.title}
          </Link>
        </h3>
        {book.subtitle && <p className="text-[13px] text-slate">{book.subtitle}</p>}

        {variant === 'home' ? (
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
            <span className="font-display text-[17px] font-semibold">{inr(book.price)}</span>
            <button
              disabled={out}
              onClick={() => add(book)}
              className={cn('btn btn-sm', added ? 'btn-teal' : 'btn-soft')}
            >
              {out ? 'Out of stock' : added ? 'Added' : 'Add to cart'}
            </button>
          </div>
        ) : (
          <>
            <div className="mt-3 flex items-center gap-2">
              <span className="font-display text-[17px] font-semibold">{inr(book.price)}</span>
              {mrp && <s className="text-[12px] text-slate-light">{inr(mrp)}</s>}
            </div>
            <button
              disabled={out}
              onClick={() => add(book)}
              className={cn('btn mt-3 w-full', added ? 'btn-teal' : 'btn-soft', 'max-md:hidden')}
            >
              {out ? 'Out of stock' : added ? (
                <>
                  <Check className="h-4 w-4" /> Added – add another
                </>
              ) : (
                'Add to order'
              )}
            </button>
            {/* compact mobile control */}
            <button
              disabled={out}
              onClick={() => add(book)}
              aria-label={`Add ${book.title} to order`}
              className={cn('btn btn-sm mt-2 self-end md:hidden', added ? 'btn-teal' : 'btn-soft')}
            >
              {out ? 'Sold out' : added ? 'Added' : <><Plus className="h-4 w-4" /> Add</>}
            </button>
          </>
        )}
      </div>
    </article>
  );
}

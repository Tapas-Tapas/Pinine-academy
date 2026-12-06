'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SITE } from './pinene';

/**
 * The order being built ("Your order"). It lives in this browser only; the backend
 * gets it once, when the student places the order (POST /orders). Prices shown here
 * are for display: the server always recalculates them from its own book prices.
 */
export interface CartBookItem {
  book_id: number;
  slug?: string;
  title: string;
  price: number;
  category?: string;
  subject?: string;
  image_url?: string;
  quantity: number;
  stock_quantity?: number;
  inStock?: boolean;
}

type AddableBook = {
  id: number | string;
  slug?: string;
  title: string;
  price: number;
  category?: string;
  subject?: string;
  image_url?: string;
  inStock?: boolean;
  stock_quantity?: number;
};

interface CartContextType {
  items: CartBookItem[];
  itemCount: number;
  subtotal: number;
  shippingCharges: number;
  grandTotal: number;
  isLoading: boolean;
  addToCart: (book: AddableBook, quantity?: number) => Promise<boolean>;
  updateQuantity: (bookId: number, quantity: number) => Promise<boolean>;
  removeFromCart: (bookId: number) => Promise<boolean>;
  clearCart: () => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const STORAGE_KEY = 'pinine_cart';
const MAX_PER_BOOK = 20; // the backend refuses more than 20 copies of one book
export const SHIPPING_FEE = 49;

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartBookItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setItems(JSON.parse(stored));
      localStorage.removeItem('pinine_cart_guest'); // from the old cart sync
    } catch {}
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (isLoading) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {}
  }, [items, isLoading]);

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingCharges = items.length === 0 || subtotal >= SITE.freeDeliveryAbove ? 0 : SHIPPING_FEE;
  const grandTotal = Math.round((subtotal + shippingCharges) * 100) / 100;

  const cap = (it: Pick<CartBookItem, 'stock_quantity'>) => Math.min(MAX_PER_BOOK, it.stock_quantity ?? MAX_PER_BOOK);

  const addToCart = async (book: AddableBook, quantity = 1) => {
    const bookId = typeof book.id === 'string' ? parseInt(book.id, 10) : book.id;
    if (Number.isNaN(bookId)) return false;
    if (book.inStock === false) {
      toast.error(`${book.title} is out of stock.`);
      return false;
    }
    const existing = items.find((it) => it.book_id === bookId);
    const max = cap({ stock_quantity: book.stock_quantity });
    if ((existing?.quantity || 0) + quantity > max) {
      toast.error(`You can order at most ${max} copies of ${book.title}.`);
      return false;
    }
    const next = existing
      ? items.map((it) => (it.book_id === bookId ? { ...it, quantity: it.quantity + quantity } : it))
      : [
          ...items,
          {
            book_id: bookId,
            slug: book.slug,
            title: book.title,
            price: Number(book.price),
            category: book.category,
            subject: book.subject,
            image_url: book.image_url,
            quantity,
            stock_quantity: book.stock_quantity,
            inStock: book.inStock ?? true,
          },
        ];
    setItems(next);
    toast.success(`Added ${book.title} to your order`, {
      description: `${next.reduce((s, i) => s + i.quantity, 0)} books in your order`,
    });
    return true;
  };

  const removeFromCart = async (bookId: number) => {
    const item = items.find((it) => it.book_id === bookId);
    setItems(items.filter((it) => it.book_id !== bookId));
    if (item) toast.info(`Removed ${item.title} from your order`);
    return true;
  };

  const updateQuantity = async (bookId: number, quantity: number) => {
    if (quantity <= 0) return removeFromCart(bookId);
    const item = items.find((it) => it.book_id === bookId);
    if (!item) return false;
    if (quantity > cap(item)) {
      toast.error(`You can order at most ${cap(item)} copies of ${item.title}.`);
      return false;
    }
    setItems(items.map((it) => (it.book_id === bookId ? { ...it, quantity } : it)));
    return true;
  };

  const clearCart = async () => {
    setItems([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  return (
    <CartContext.Provider
      value={{ items, itemCount, subtotal, shippingCharges, grandTotal, isLoading, addToCart, updateQuantity, removeFromCart, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}

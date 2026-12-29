'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SITE } from './pinene';
import type { BookSet, SetKind } from './sets';

/**
 * The order being built ("Your order"): book sets, one per student. It lives in this
 * browser only; the backend gets it once, when the student places the order (POST /orders).
 * Prices shown here are for display: the server always uses its own set prices.
 */
export interface CartSetItem {
  set_id: number;
  kind: SetKind;
  class_level: number;
  name: string;
  volumes: number;
  price: number;
  quantity: number;
}

interface CartContextType {
  items: CartSetItem[];
  /** Number of sets (students) in the order. */
  itemCount: number;
  subtotal: number;
  shippingCharges: number;
  grandTotal: number;
  isLoading: boolean;
  hasSet: (setId: number) => boolean;
  addSet: (set: BookSet, quantity?: number) => boolean;
  updateQuantity: (setId: number, quantity: number) => boolean;
  removeFromCart: (setId: number) => void;
  clearCart: () => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

// A new key: carts of single books from before books were sold as sets are dropped.
const STORAGE_KEY = 'pinine_sets';
export const MAX_SETS = 500; // the backend refuses more of one set in one order
export const SHIPPING_FEE = 49;

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartSetItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setItems((JSON.parse(stored) as CartSetItem[]).filter((i) => i && i.set_id));
      localStorage.removeItem('pinine_cart');
      localStorage.removeItem('pinine_cart_guest');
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

  const label = (i: Pick<CartSetItem, 'name' | 'class_level'>) => `${i.name}, Class ${i.class_level}`;
  const hasSet = (setId: number) => items.some((i) => i.set_id === setId);

  const addSet = (set: BookSet, quantity = 1) => {
    if (hasSet(set.id)) return true;
    const item: CartSetItem = {
      set_id: set.id,
      kind: set.kind,
      class_level: set.class_level,
      name: set.name,
      volumes: set.volumes,
      price: Number(set.price),
      quantity: Math.min(quantity, MAX_SETS),
    };
    setItems((prev) => [...prev, item]);
    toast.success(`Added the ${label(item)} to your order`);
    return true;
  };

  const removeFromCart = (setId: number) => {
    const item = items.find((it) => it.set_id === setId);
    setItems((prev) => prev.filter((it) => it.set_id !== setId));
    if (item) toast.info(`Removed the ${label(item)} from your order`);
  };

  const updateQuantity = (setId: number, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(setId);
      return true;
    }
    const item = items.find((it) => it.set_id === setId);
    if (!item) return false;
    if (quantity > MAX_SETS) {
      toast.error(`You can order at most ${MAX_SETS} of one set online. For more, talk to us.`);
      return false;
    }
    setItems((prev) => prev.map((it) => (it.set_id === setId ? { ...it, quantity } : it)));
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
      value={{ items, itemCount, subtotal, shippingCharges, grandTotal, isLoading, hasSet, addSet, updateQuantity, removeFromCart, clearCart }}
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

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Place your order',
  description: 'Choose your book sets and send your order to Pinene Academy on WhatsApp.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

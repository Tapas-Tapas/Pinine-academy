import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Contact us',
  description: 'Questions about an order, a mock test or bulk orders for your school. Reach Pinene Academy on WhatsApp, phone or email.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

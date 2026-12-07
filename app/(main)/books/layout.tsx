import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { default: 'Books for Classes 9–12, JEE and NEET', template: '%s · Pinene Academy' },
  description: 'Pinene Academy books for Classes 9–12, JEE and NEET: Physics, Chemistry, Mathematics, Biology and solved previous-year papers.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

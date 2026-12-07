import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sunday test toppers',
  description: 'The top 3 students in JEE and NEET from the Pinene Academy Sunday test, every week.',
};

export default function ToppersLayout({ children }: { children: React.ReactNode }) {
  return children;
}

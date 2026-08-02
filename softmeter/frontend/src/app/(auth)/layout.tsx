import { Hanken_Grotesk } from 'next/font/google';

const hanken = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-hanken' });

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${hanken.variable} min-h-[calc(100vh-0px)] w-full bg-gradient-to-br from-brand-background via-white to-[#eaf3f8] font-hanken`}
      style={{ minHeight: '100vh' }}
    >
      {children}
    </div>
  );
}

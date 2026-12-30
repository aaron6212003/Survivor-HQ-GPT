import type { Metadata, Viewport } from 'next';
import './globals.css';
import './pass.css';
import Navbar from '@/components/Navbar';
import { AccountProvider } from '@/components/AccountProvider';
import BingoLaunchPopup from '@/components/BingoLaunchPopup';

export const metadata: Metadata = {
  title: 'Pickem HQ | Football & Hockey',
  description: 'Play NFL Survivor and NFL or NHL Pick’em with friends. Follow scores and league rankings.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:`try{for(const sport of ['NFL','NHL']){const t=JSON.parse(localStorage.getItem('hq.team.'+sport)||'null');const valid=/^#[0-9a-f]{6}$/i;if(t&&valid.test(t.base)&&valid.test(t.accent)){const style=document.documentElement.style;style.setProperty('--'+sport+'-base',t.base);style.setProperty('--'+sport,t.accent);continue}const c=localStorage.getItem('hq.color.'+sport);if(/^#[0-9a-f]{6}$/i.test(c))document.documentElement.style.setProperty('--'+sport,c)}}catch{}`}}/></head>
      <body className="bg-[#080b10] text-slate-100 min-h-screen flex flex-col font-sans antialiased">
        <AccountProvider>
        <Navbar />
        <BingoLaunchPopup />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 pb-5 sm:py-6 md:pb-12">
          {children}
        </main>
        <footer className="site-footer bg-[#0b1017] border-t border-slate-800 py-6 text-center text-xs text-slate-500">
          <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-400">PICKEM HQ</span>
              <span>•</span>
              <span>Football & hockey</span>
            </div>
            <div className="flex items-center gap-4">
              <a className="hover:text-white" href="/privacy">Privacy</a>
              <a className="hover:text-white" href="/terms">Terms</a>
              <a className="hover:text-white" href="/support">Support</a>
            </div>
          </div>
        </footer>
        </AccountProvider>
      </body>
    </html>
  );
}

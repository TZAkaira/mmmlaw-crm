import { Outlet } from "react-router";
import { Navbar } from "./Navbar";
import { getCurrentLanguage } from '@/shared/copy';

export function Layout() {
  const isArabic = getCurrentLanguage() === 'ar';

  return (
    <div className="workspace-glass-shell min-h-screen" dir={isArabic ? 'rtl' : 'ltr'}>
      <Navbar />
      <main className="workspace-shell-content max-w-[1200px] mx-auto px-4 sm:px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}

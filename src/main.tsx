import { createRoot } from 'react-dom/client';
import App from './app/App.tsx';
import './styles/index.css';
import { setupLocale } from '@/shared/lib/locale';

// Language, text direction, Arabic/Hijri dates and Arabic server messages.
setupLocale();

const root = createRoot(document.getElementById('root')!);

root.render(<App />);

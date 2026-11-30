import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installDiagnostics } from './lib/diaglog';

installDiagnostics();
// Für automatische Tests: Dokumentoperationen erreichbar machen
import('./engine/docops4').then((m) => { (window as any).__ops4 = m; });
import('./engine/docops5').then((m) => { (window as any).__ops5 = m; });
import '@fontsource-variable/inter/wght.css';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(<App />);

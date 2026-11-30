import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installDiagnostics } from './lib/diaglog';

installDiagnostics();
import '@fontsource-variable/inter/wght.css';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(<App />);

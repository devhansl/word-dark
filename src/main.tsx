import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installDiagnostics } from './lib/diaglog';

installDiagnostics();
import './styles/app.css';

createRoot(document.getElementById('root')!).render(<App />);

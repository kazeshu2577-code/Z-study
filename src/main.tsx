import { createRoot } from 'react-dom/client';
import './styles/global.css';
import 'katex/dist/katex.min.css';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import './styles/refined.css';

import './studio.css'
import './v4.css'
document.documentElement.dataset.skin=localStorage.getItem('z3.skin')||''
import {style4} from './Style4'
style4()
createRoot(document.getElementById('root') as HTMLElement).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

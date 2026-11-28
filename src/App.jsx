import { useState } from 'react';
import Calculator from './components/Calculator';
import DesmosView from './components/DesmosView';
import './styles/calculator.css';

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const [desmosLatex, setDesmosLatex] = useState(() => params.get('desmos'));

  const closeDesmos = () => {
    window.history.replaceState({}, '', window.location.pathname);
    setDesmosLatex(null);
  };

  if (desmosLatex !== null) {
    return <DesmosView latex={desmosLatex} onBack={closeDesmos} />;
  }

  return <Calculator />;
}
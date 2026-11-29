import { useEffect, useState } from 'react';
import Calculator from './components/Calculator';
import DesmosView from './components/DesmosView';
import { recordVisit } from './engine/hitCounter';
import './styles/calculator.css';

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const [desmosLatex, setDesmosLatex] = useState(() => params.get('desmos'));

  useEffect(() => {
    recordVisit();
  }, []);

  const closeDesmos = () => {
    window.history.replaceState({}, '', window.location.pathname);
    setDesmosLatex(null);
  };

  return (
    <>
      {desmosLatex !== null && (
        <DesmosView latex={desmosLatex} onBack={closeDesmos} />
      )}
      <div style={{ display: desmosLatex !== null ? 'none' : 'contents' }}>
        <Calculator onOpenDesmos={setDesmosLatex} />
      </div>
    </>
  );
}
import { useEffect, useRef } from 'react';

export default function DesmosView({ latex, onBack }) {
  const elt = useRef(null);

  useEffect(() => {
    let calc = null;
    const init = () => {
      if (!window.Desmos || !elt.current) return;
      calc = window.Desmos.GraphingCalculator(elt.current, {
        keypad: true,
        expressions: true,
      });
      const expr = latex.includes('=') ? latex : `y=${latex}`;
      calc.setExpression({ id: 'casio-qr', latex: expr });
    };

    if (window.Desmos) {
      init();
    } else {
      const script = document.createElement('script');
      script.src = 'https://www.desmos.com/api/v1.9/calculator.js?apiKey=dcb31709b452b1cf9dc26972add0fda6';
      script.async = true;
      script.onload = init;
      document.body.appendChild(script);
    }

    return () => {
      if (calc) calc.destroy();
    };
  }, [latex]);

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column', background: '#18181b' }}>
      <div style={{ padding: '10px 16px', background: '#262629', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, fontSize: '15px' }}>CASIO ClassWiz → Desmos Graph</span>
        <button
          onClick={onBack}
          style={{ padding: '6px 14px', borderRadius: '6px', border: 0, background: '#1f4fc4', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
        >
          ← Back to Calculator
        </button>
      </div>
      <div ref={elt} style={{ flex: 1, width: '100%' }} />
    </div>
  );
}
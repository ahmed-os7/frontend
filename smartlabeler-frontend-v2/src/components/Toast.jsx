export default function Toast({items=[]}){ return <div className="toast-stack">{items.map(t=><div key={t.id} className={`toast ${t.type}`}>{t.message}</div>)}</div>; }

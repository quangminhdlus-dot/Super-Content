import React,{lazy,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import './style.css';
import './recognition/diagnostics.css';
const Record=lazy(()=>import('./recording/RecordPage'));
createRoot(document.getElementById('root')!).render(<React.StrictMode>{location.pathname.replace(/\/$/,'')==='/record'?<Suspense fallback={<p>Đang mở chế độ quay…</p>}><Record/></Suspense>:<App/>}</React.StrictMode>);
if('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js', {updateViaCache:'none'}).catch(console.error);
}

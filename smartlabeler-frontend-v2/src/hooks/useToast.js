import React, { createContext, useContext, useMemo, useState } from "react";
import Toast from "../components/Toast";
const ToastContext = createContext(null);
export function ToastProvider({children}){
  const [toasts,setToasts]=useState([]);
  const push=(message,type="info")=>{ const id=crypto.randomUUID(); setToasts(t=>[...t,{id,message,type}]); setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),4500); };
  const value=useMemo(()=>({success:m=>push(m,"success"),error:m=>push(m,"error"),info:m=>push(m,"info")}),[]);
  return React.createElement(ToastContext.Provider,{value},children,React.createElement(Toast,{items:toasts}));
}
export function useToast(){ return useContext(ToastContext); }

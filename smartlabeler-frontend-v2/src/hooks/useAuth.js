import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { authApi, getToken, pickToken, setToken } from "../api/api";
import { useToast } from "./useToast";
const AuthContext = createContext(null);
export function AuthProvider({children}){
  const toast = useToast();
  const [token,setTokenState]=useState(getToken());
  const [user,setUser]=useState(null);
  const [loading,setLoading]=useState(Boolean(getToken()));
  const authenticated=Boolean(token);
  const save=(t)=>{ setToken(t); setTokenState(t); };
  async function loadUser(){ if(!getToken()){setLoading(false);return;} try{setUser(await authApi.me());}catch{} finally{setLoading(false);} }
  useEffect(()=>{ loadUser(); const fn=()=>{ save(null); setUser(null); toast?.error("Session expired. Please sign in again."); }; window.addEventListener("smartlabeler:unauthorized",fn); return()=>window.removeEventListener("smartlabeler:unauthorized",fn); },[]);
  async function login(credentials){ const res=await authApi.login(credentials); const t=pickToken(res); if(!t) throw new Error("Login succeeded, but no JWT token was returned by the backend."); save(t); try{setUser(await authApi.me());}catch{} return res; }
  async function logout(){ try{ if(getToken()) await authApi.logout(); }catch{} finally{ save(null); setUser(null); } }
  const value=useMemo(()=>({token,user,loading,authenticated,login,logout,refreshUser:loadUser}),[token,user,loading]);
  return React.createElement(AuthContext.Provider,{value},children);
}
export function useAuth(){ return useContext(AuthContext); }

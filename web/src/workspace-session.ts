import {useState, type Dispatch, type SetStateAction} from 'react'

// In-memory only: preserve unfinished work across app tabs, never photos/audio
// or drafts in persistent browser storage. A full reload starts a fresh session.
// Each key belongs to a single mounted editor; this is not a cross-component store.
const sessions=new Map<string,unknown>()
export function useWorkspaceSession<T>(key:string,initial:T|(()=>T)):readonly [T,Dispatch<SetStateAction<T>>]{
 const [value,setValue]=useState<T>(()=>sessions.has(key)?sessions.get(key) as T:typeof initial==='function'?(initial as ()=>T)():initial)
 const update:Dispatch<SetStateAction<T>>=next=>setValue(previous=>{const value=typeof next==='function'?(next as (previous:T)=>T)(previous):next;sessions.set(key,value);return value})
 return [value,update] as const
}
export function clearWorkspaceSession(prefix:string){for(const key of sessions.keys())if(key.startsWith(prefix))sessions.delete(key)}

export function seedWorkspaceSession(key:string,value:unknown){sessions.set(key,value)}

import {useCallback,useRef} from 'react'
/** Attach when the frame mounts, including after the platform shell finishes
 * loading; an App effect can run before the shell renders its children. */
export function useWorkspaceHeight(){
 const cleanup=useRef<(()=>void)|undefined>(undefined)
 const ref=useCallback((frame:HTMLDivElement|null)=>{
  cleanup.current?.();cleanup.current=undefined
  if(!frame)return
  const header=document.querySelector('#root > div > header')
  const update=()=>{
   const height=Math.max(0,(window.visualViewport?.height??innerHeight)-(header?.getBoundingClientRect().height??0))
   frame.style.setProperty('--workspace-height',`${height}px`)
   frame.dataset.short=String(height<540)
  }
  update()
  const observer=new ResizeObserver(update);if(header)observer.observe(header)
  window.addEventListener('resize',update);window.visualViewport?.addEventListener('resize',update)
  cleanup.current=()=>{observer.disconnect();window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update)}
 },[])
 return ref
}

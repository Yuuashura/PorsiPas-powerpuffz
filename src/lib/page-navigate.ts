import { useEffect, useRef } from "react";
import { useNavigate, type NavigateOptions } from "react-router-dom";

/** Leads on after a save. Someone who opened another page while it was being saved stays there, with what they have typed. */
export function usePageNavigate() {
  const navigate = useNavigate();
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  return (path: string, options?: NavigateOptions) => {
    if (open.current) navigate(path, options);
  };
}

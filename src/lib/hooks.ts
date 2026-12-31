"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "./api/http";

/**
 * Executa `fn` durante a renderização sempre que `value` muda
 * (padrão recomendado pelo React para "resetar estado quando uma prop muda", sem useEffect).
 */
export function useOnChange<T>(value: T, fn: (value: T) => void) {
  const [prev, setPrev] = useState(value);
  if (!Object.is(prev, value)) {
    setPrev(value);
    fn(value);
  }
}

/** Busca dados com estados de carregando/erro e função de recarregar. Ignora respostas antigas. */
export function useResource<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  const requestId = useRef(0);
  /** A busca (deps) que gerou os dados atuais. */
  const loadedKey = useRef<string | null>(null);
  const key = JSON.stringify(deps);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    loaderRef.current = loader;
  });

  // Mudou a busca (ex.: outra semana na agenda): volta a mostrar o esqueleto.
  useOnChange(key, () => setLoading(true));

  useEffect(() => {
    const id = ++requestId.current;
    loaderRef.current().then(
      (d) => {
        if (id !== requestId.current) return;
        loadedKey.current = key;
        setData(d);
        setError(null);
        setLoading(false);
      },
      (e) => {
        if (id !== requestId.current) return;
        // Dados de outro filtro não podem passar pelos do filtro atual.
        if (loadedKey.current !== key) setData(undefined);
        setError(errorMessage(e));
        setLoading(false);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  /** silent = recarrega sem mostrar o esqueleto (após salvar algo). */
  const reload = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    setTick((t) => t + 1);
  }, []);

  return { data, setData, error, loading, reload };
}

/** Atalho `?novo=1`: abre o formulário uma vez, assim que `ready`, e limpa o endereço. */
export function useOpenFromUrl(ready: boolean, open: () => void) {
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    if (!ready || !new URLSearchParams(window.location.search).has("novo")) return;
    window.history.replaceState(null, "", window.location.pathname);
    openRef.current();
  }, [ready]);
}

export function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

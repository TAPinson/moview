import { useEffect, useSyncExternalStore } from "react";
import type { AuthUser } from "../auth/cognito";
import { getMovieStateStore } from "./movieState";
import { fetchMovieState } from "./movies";

export function useMovieState(authUser: AuthUser | null) {
  const store = getMovieStateStore(authUser);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useEffect(() => {
    if (authUser) store.load(() => fetchMovieState(authUser));
  }, [authUser, store]);
  return state;
}

import type { AuthUser } from "../auth/cognito";
import type { WatchlistStatus } from "./movies";

const emptyMovieState = {
  likedMovieIds: new Set<number>(),
  watchlistStatuses: new Map<number, WatchlistStatus>(),
};

type MovieState = typeof emptyMovieState;
type Update = (state: MovieState) => MovieState;

function createStore() {
  let state = emptyMovieState;
  let loaded = false;
  let pending: Update[] | null = null;
  const listeners = new Set<() => void>();

  function publish(next: MovieState) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => state,
    load(fetchState: () => Promise<MovieState>) {
      if (loaded || pending) return;
      const updates: Update[] = [];
      pending = updates;
      void fetchState().then((result) => {
        loaded = true;
        pending = null;
        publish(updates.reduce((snapshot, update) => update(snapshot), result));
      }, () => {
        pending = null;
      });
    },
    update(update: Update) {
      pending?.push(update);
      publish(update(state));
    },
  };
}

const stores = new WeakMap<AuthUser, ReturnType<typeof createStore>>();
const signedOutStore = createStore();

export function getMovieStateStore(authUser: AuthUser | null) {
  if (!authUser) return signedOutStore;
  let store = stores.get(authUser);
  if (!store) {
    store = createStore();
    stores.set(authUser, store);
  }
  return store;
}

export function updateMovieLike(authUser: AuthUser, movieId: number, liked: boolean) {
  stores.get(authUser)?.update((state) => {
    const likedMovieIds = new Set(state.likedMovieIds);
    if (liked) likedMovieIds.add(movieId);
    else likedMovieIds.delete(movieId);
    return { ...state, likedMovieIds };
  });
}

export function updateWatchlistStatus(
  authUser: AuthUser,
  movieId: number,
  status: WatchlistStatus | null,
) {
  stores.get(authUser)?.update((state) => {
    const watchlistStatuses = new Map(state.watchlistStatuses);
    if (status) watchlistStatuses.set(movieId, status);
    else watchlistStatuses.delete(movieId);
    return { ...state, watchlistStatuses };
  });
}

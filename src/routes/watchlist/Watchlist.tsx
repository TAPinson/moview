import { useEffect, useState } from "react";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import type { AuthUser } from "../../auth/cognito";
import {
  fetchWatchlist,
  markMovieWatched,
  removeMovieFromWatchlist,
  type MovieSearchResult,
  type MovieListCursor,
  type WatchlistItem,
  type WatchlistStatus,
} from "../../api/movies";
import { MovieListPagination } from "../../components/MovieListPagination";
import { MovieCard } from "../../components/MovieCard";
import { UnavailableMovieCard } from "../../components/UnavailableMovieCard";

type MovieListProps = {
  authUser: AuthUser | null;
  emptyMessage: string;
  status: WatchlistStatus;
  title: string;
};

type WatchlistProps = {
  authUser: AuthUser | null;
};

function errorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return "Movie list failed to load.";
}

function MovieList({
  authUser,
  emptyMessage,
  status,
  title,
}: MovieListProps) {
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pageCursors, setPageCursors] = useState<MovieListCursor[]>([]);
  const [nextCursor, setNextCursor] = useState<MovieListCursor | null>(null);
  const before = pageCursors[pageCursors.length - 1] ?? null;
  const [retryCount, setRetryCount] = useState(0);
  const [watchlistErrors, setWatchlistErrors] = useState<Record<number, string>>({});
  const [savingWatchlistActions, setSavingWatchlistActions] = useState<
    Record<number, "watched" | "remove">
  >({});
  const [isLoading, setIsLoading] = useState(authUser !== null);

  useEffect(() => {
    if (!authUser) {
      return;
    }

    let isMounted = true;
    fetchWatchlist(authUser, status, before)
      .then((page) => {
        if (isMounted) {
          setItems(page.items);
          setNextCursor(page.nextCursor);
          setWatchlistErrors({});
        }
      })
      .catch((caughtError) => {
        if (isMounted) {
          setError(errorMessage(caughtError));
          setItems([]);
          setNextCursor(null);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [authUser, status, retryCount, before]);

  async function handleRemoveFromWatchlist(movie: MovieSearchResult) {
    if (!authUser || movie.id === null) {
      return;
    }

    const movieId = movie.id;
    setSavingWatchlistActions((currentActions) => ({
      ...currentActions,
      [movieId]: "remove",
    }));
    setWatchlistErrors((currentErrors) => {
      const nextErrors = { ...currentErrors };
      delete nextErrors[movieId];
      return nextErrors;
    });

    try {
      await removeMovieFromWatchlist(authUser, movieId);
      setItems((currentItems) =>
        currentItems.filter((item) => item.movieId !== movieId),
      );
    } catch (caughtError) {
      setWatchlistErrors((currentErrors) => ({
        ...currentErrors,
        [movieId]: errorMessage(caughtError),
      }));
    } finally {
      setSavingWatchlistActions((currentActions) => {
        const nextActions = { ...currentActions };
        delete nextActions[movieId];
        return nextActions;
      });
    }
  }

  async function handleMarkWatched(movie: MovieSearchResult) {
    if (!authUser || movie.id === null || status !== "want_to_watch") {
      return;
    }

    const movieId = movie.id;
    setSavingWatchlistActions((currentActions) => ({
      ...currentActions,
      [movieId]: "watched",
    }));
    setWatchlistErrors((currentErrors) => {
      const nextErrors = { ...currentErrors };
      delete nextErrors[movieId];
      return nextErrors;
    });

    try {
      await markMovieWatched(authUser, movieId);
      setItems((currentItems) =>
        currentItems.filter((item) => item.movieId !== movieId),
      );
    } catch (caughtError) {
      setWatchlistErrors((currentErrors) => ({
        ...currentErrors,
        [movieId]: errorMessage(caughtError),
      }));
    } finally {
      setSavingWatchlistActions((currentActions) => {
        const nextActions = { ...currentActions };
        delete nextActions[movieId];
        return nextActions;
      });
    }
  }

  function handleRetryDetails() {
    setIsLoading(true);
    setError(null);
    setRetryCount((count) => count + 1);
  }

  function changePage(cursors: MovieListCursor[]) {
    setItems([]);
    setError(null);
    setIsLoading(true);
    setNextCursor(null);
    setPageCursors(cursors);
  }

  return (
    <main className="page watchlist-page">
      <h1>{title}</h1>

      {isLoading && (
        <div className="movie-list-progress" role="status" aria-label="Loading movies">
          <CircularProgress size={32} />
        </div>
      )}
      {error && (
        <Alert
          severity="error"
          className="movie-search-alert"
          action={<Button color="inherit" onClick={handleRetryDetails}>Retry</Button>}
        >
          {error}
        </Alert>
      )}
      {!isLoading && !error && items.length === 0 && (
        <Alert severity="info" className="movie-search-alert">
          {pageCursors.length ? "There are no movies on this page." : emptyMessage}
        </Alert>
      )}

      <section className="movie-results" aria-label={`${title} movies`}>
        {items.map((item) =>
          item.movie ? (
            <MovieCard
              authUser={authUser}
              key={`${item.movieId}-${item.status}`}
              movie={item.movie}
              onMarkWatched={
                status === "want_to_watch" ? handleMarkWatched : undefined
              }
              onRemoveFromWatchlist={handleRemoveFromWatchlist}
              watchlistError={watchlistErrors[item.movieId] ?? null}
              watchlistSavingAction={
                savingWatchlistActions[item.movieId] ?? null
              }
              watchlistStatus={item.status}
            />
          ) : (
            <UnavailableMovieCard
              key={`${item.movieId}-${item.status}`}
              movieId={item.movieId}
              isRetrying={isLoading}
              onRetry={handleRetryDetails}
            />
          ),
        )}
      </section>
      <MovieListPagination
        page={pageCursors.length + 1}
        hasNext={nextCursor !== null}
        disabled={isLoading || Object.keys(savingWatchlistActions).length > 0}
        onPrevious={() => changePage(pageCursors.slice(0, -1))}
        onNext={() => nextCursor && changePage([...pageCursors, nextCursor])}
      />
    </main>
  );
}

export function Watchlist({ authUser }: WatchlistProps) {
  return (
    <MovieList
      authUser={authUser}
      emptyMessage="Your watchlist is empty."
      status="want_to_watch"
      title="Watchlist"
    />
  );
}

export function Watched({ authUser }: WatchlistProps) {
  return (
    <MovieList
      authUser={authUser}
      emptyMessage="You have not marked any movies watched yet."
      status="watched"
      title="Watched"
    />
  );
}

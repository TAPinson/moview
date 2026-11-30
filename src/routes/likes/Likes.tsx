import { useEffect, useState } from "react";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import type { AuthUser } from "../../auth/cognito";
import {
  fetchLikedMovies,
  removeMovieLike,
  type MovieLike,
  type MovieSearchResult,
  type MovieListCursor,
} from "../../api/movies";
import { MovieListPagination } from "../../components/MovieListPagination";
import { MovieCard } from "../../components/MovieCard";
import { UnavailableMovieCard } from "../../components/UnavailableMovieCard";

type LikesProps = {
  authUser: AuthUser | null;
};

function errorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return "Liked movies failed to load.";
}

export function Likes({ authUser }: LikesProps) {
  const [likes, setLikes] = useState<MovieLike[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pageCursors, setPageCursors] = useState<MovieListCursor[]>([]);
  const [nextCursor, setNextCursor] = useState<MovieListCursor | null>(null);
  const before = pageCursors[pageCursors.length - 1] ?? null;
  const [retryCount, setRetryCount] = useState(0);
  const [removeErrors, setRemoveErrors] = useState<Record<number, string>>({});
  const [removingMovieId, setRemovingMovieId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(authUser !== null);

  useEffect(() => {
    if (!authUser) {
      return;
    }

    let isMounted = true;
    fetchLikedMovies(authUser, before)
      .then((page) => {
        if (isMounted) {
          setLikes(page.items);
          setNextCursor(page.nextCursor);
          setRemoveErrors({});
        }
      })
      .catch((caughtError) => {
        if (isMounted) {
          setError(errorMessage(caughtError));
          setLikes([]);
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
  }, [authUser, retryCount, before]);

  async function handleRemoveLike(movie: MovieSearchResult) {
    if (!authUser || movie.id === null) {
      return;
    }

    const movieId = movie.id;
    setRemovingMovieId(movieId);
    setRemoveErrors((currentErrors) => {
      const nextErrors = { ...currentErrors };
      delete nextErrors[movieId];
      return nextErrors;
    });

    try {
      await removeMovieLike(authUser, movieId);
      setLikes((currentLikes) =>
        currentLikes.filter((like) => like.movieId !== movieId),
      );
    } catch (caughtError) {
      setRemoveErrors((currentErrors) => ({
        ...currentErrors,
        [movieId]: errorMessage(caughtError),
      }));
    } finally {
      setRemovingMovieId((currentMovieId) =>
        currentMovieId === movieId ? null : currentMovieId,
      );
    }
  }

  function handleRetryDetails() {
    setIsLoading(true);
    setError(null);
    setRetryCount((count) => count + 1);
  }

  function changePage(cursors: MovieListCursor[]) {
    setLikes([]);
    setError(null);
    setIsLoading(true);
    setNextCursor(null);
    setPageCursors(cursors);
  }

  return (
    <main className="page likes-page">
      <h1>Likes</h1>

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
      {!isLoading && !error && likes.length === 0 && (
        <Alert severity="info" className="movie-search-alert">
          {pageCursors.length ? "There are no movies on this page." : "You have not liked any movies yet."}
        </Alert>
      )}

      <section className="movie-results" aria-label="Liked movies">
        {likes.map((like) =>
          like.movie ? (
            <MovieCard
              authUser={authUser}
              key={`${like.movieId}-${like.createdAt}`}
              isLiked
              isSavingLike={removingMovieId === like.movieId}
              likeError={removeErrors[like.movieId] ?? null}
              movie={like.movie}
              onRemoveLike={handleRemoveLike}
            />
          ) : (
            <UnavailableMovieCard
              key={`${like.movieId}-${like.createdAt}`}
              movieId={like.movieId}
              isRetrying={isLoading}
              onRetry={handleRetryDetails}
            />
          ),
        )}
      </section>
      <MovieListPagination
        page={pageCursors.length + 1}
        hasNext={nextCursor !== null}
        disabled={isLoading || removingMovieId !== null}
        onPrevious={() => changePage(pageCursors.slice(0, -1))}
        onNext={() => nextCursor && changePage([...pageCursors, nextCursor])}
      />
    </main>
  );
}

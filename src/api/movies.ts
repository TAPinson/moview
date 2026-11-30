import { updateMovieLike, updateWatchlistStatus } from "./movieState";
import { appSyncGraphqlUrl, type AuthUser } from "../auth/cognito";

export type MovieSearchResult = {
  poster_path: string | null;
  adult: boolean | null;
  overview: string | null;
  release_date: string | null;
  genre_ids: number[];
  id: number | null;
  original_title: string | null;
  original_language: string | null;
  title: string | null;
  backdrop_path: string | null;
  popularity: number | null;
  vote_count: number | null;
  video: boolean | null;
  vote_average: number | null;
};

export type MovieLike = {
  userId: number;
  movieId: number;
  createdAt: string;
  movie?: MovieSearchResult | null;
};

export type WatchlistStatus = "want_to_watch" | "watching" | "watched";

export type WatchlistEntry = {
  userId: number;
  movieId: number;
  status: WatchlistStatus;
};

export type WatchlistItem = WatchlistEntry & {
  addedAt: string;
  watchedAt: string | null;
  notes: string | null;
  movie?: MovieSearchResult | null;
};

export type MovieInvitationInput = {
  friendUserId: number;
  movieId: number;
  startsAt: string;
  timezone: string;
  durationMinutes: number;
  location: string | null;
  message: string | null;
  idempotencyKey: string;
};

export type MovieInvitation = {
  id: number;
  createdByUserId: number;
  friendUserId: number;
  movieId: number;
  startsAt: string;
  endsAt: string;
  timezone: string;
  eventSummary: string;
  location: string | null;
  message: string | null;
  calendarSequence: number;
  status: "pending" | "sending" | "sent" | "failed" | "cancelled";
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
  cancelledAt: string | null;
};

type GraphQLResponse<T> = {
  data?: T;
  errors?: Array<{ message?: string }>;
};

async function graphQLRequest<T>(
  authUser: AuthUser,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  if (!appSyncGraphqlUrl) {
    throw new Error("Missing AppSync configuration. Set VITE_APPSYNC_GRAPHQL_URL.");
  }

  const response = await fetch(appSyncGraphqlUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: authUser.idToken,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}.`);
  }

  const body = (await response.json()) as GraphQLResponse<T>;
  if (body.errors?.length) {
    throw new Error(body.errors[0]?.message || "Request failed.");
  }

  if (!body.data) {
    throw new Error("Request did not return data.");
  }

  return body.data;
}

export async function searchMovies(
  authUser: AuthUser,
  searchText: string,
): Promise<MovieSearchResult[]> {
  const data = await graphQLRequest<{
    movies: { search: MovieSearchResult[] };
  }>(
    authUser,
    `
      query MovieSearch($query: String!) {
        movies {
          search(query: $query) {
            poster_path
            adult
            overview
            release_date
            genre_ids
            id
            original_title
            original_language
            title
            backdrop_path
            popularity
            vote_count
            video
            vote_average
          }
        }
      }
    `,
    { query: searchText },
  );

  return data.movies.search;
}

export type MovieResultPage = {
  page: number;
  totalPages: number;
  results: MovieSearchResult[];
};

export async function fetchMoviesByGenre(
  authUser: AuthUser,
  genreId: number | null,
  page: number,
  includeAdult = false,
  personId: number | null = null,
  certification: string | null = null,
): Promise<MovieResultPage> {
  const data = await graphQLRequest<{ movies: { byGenre: MovieResultPage } }>(
    authUser,
    `
      query MoviesByGenre($genreId: Int, $page: Int!, $includeAdult: Boolean!, $personId: Int, $certification: String) {
        movies {
          byGenre(genreId: $genreId, page: $page, includeAdult: $includeAdult, personId: $personId, certification: $certification) {
            page
            totalPages
            results {
              poster_path adult overview release_date genre_ids id original_title
              original_language title backdrop_path popularity vote_count video vote_average
            }
          }
        }
      }
    `,
    { genreId, page, includeAdult, personId, certification },
  );

  return data.movies.byGenre;
}

export type MoviePerson = {
  id: number;
  name: string;
  department: string | null;
};

export async function searchMoviePeople(
  authUser: AuthUser,
  query: string,
  includeAdult: boolean,
): Promise<MoviePerson[]> {
  const data = await graphQLRequest<{ movies: { people: MoviePerson[] } }>(
    authUser,
    `query MoviePeople($query: String!, $includeAdult: Boolean!) {
      movies {
        people(query: $query, includeAdult: $includeAdult) {
          id name department
        }
      }
    }`,
    { query, includeAdult },
  );
  return data.movies.people;
}

export async function addMovieLike(
  authUser: AuthUser,
  movieId: number,
): Promise<MovieLike> {
  const data = await graphQLRequest<{ addLike: MovieLike }>(
    authUser,
    `
      mutation AddLike($movieId: Int!) {
        addLike(movieId: $movieId) {
          userId
          movieId
          createdAt
        }
      }
    `,
    { movieId },
  );

  updateMovieLike(authUser, data.addLike.movieId, true);
  return data.addLike;
}

export async function removeMovieLike(
  authUser: AuthUser,
  movieId: number,
): Promise<boolean> {
  const data = await graphQLRequest<{ removeLike: boolean }>(
    authUser,
    `
      mutation RemoveLike($movieId: Int!) {
        removeLike(movieId: $movieId)
      }
    `,
    { movieId },
  );

  updateMovieLike(authUser, movieId, false);
  return data.removeLike;
}

export async function addMovieToWatchlist(
  authUser: AuthUser,
  movieId: number,
): Promise<WatchlistItem> {
  const data = await graphQLRequest<{ addToWatchlist: WatchlistItem }>(
    authUser,
    `
      mutation AddToWatchlist($movieId: Int!) {
        addToWatchlist(movieId: $movieId) {
          userId
          movieId
          status
          addedAt
          watchedAt
          notes
        }
      }
    `,
    { movieId },
  );

  updateWatchlistStatus(authUser, movieId, data.addToWatchlist.status);
  return data.addToWatchlist;
}

export async function markMovieWatched(
  authUser: AuthUser,
  movieId: number,
): Promise<WatchlistItem> {
  const data = await graphQLRequest<{ markWatched: WatchlistItem }>(
    authUser,
    `
      mutation MarkWatched($movieId: Int!) {
        markWatched(movieId: $movieId) {
          userId
          movieId
          status
          addedAt
          watchedAt
          notes
        }
      }
    `,
    { movieId },
  );

  updateWatchlistStatus(authUser, movieId, data.markWatched.status);
  return data.markWatched;
}

export async function removeMovieFromWatchlist(
  authUser: AuthUser,
  movieId: number,
): Promise<boolean> {
  const data = await graphQLRequest<{ removeFromWatchlist: boolean }>(
    authUser,
    `
      mutation RemoveFromWatchlist($movieId: Int!) {
        removeFromWatchlist(movieId: $movieId)
      }
    `,
    { movieId },
  );

  updateWatchlistStatus(authUser, movieId, null);
  return data.removeFromWatchlist;
}

export type MovieListCursor = {
  timestamp: string;
  movieId: number;
};

export type MovieListPage<T> = {
  items: T[];
  nextCursor: MovieListCursor | null;
};

export async function fetchLikedMovies(
  authUser: AuthUser,
  before: MovieListCursor | null,
): Promise<MovieListPage<MovieLike>> {
  const data = await graphQLRequest<{
    users: { likesPage: MovieListPage<MovieLike> };
  }>(
    authUser,
    `
      query LikesPage($before: MovieListCursorInput) {
        users {
          likesPage(before: $before) {
            nextCursor { timestamp movieId }
            items {
              userId
              movieId
              createdAt
              movie {
                poster_path
                adult
                overview
                release_date
                genre_ids
                id
                original_title
                original_language
                title
                backdrop_path
                popularity
                vote_count
                video
                vote_average
              }
            }
          }
        }
      }
    `,
    { before },
  );

  return data.users.likesPage;
}

export async function fetchMovieState(authUser: AuthUser) {
  const data = await graphQLRequest<{
    users: {
      likes: Pick<MovieLike, "movieId">[];
      watchlistEntries: Pick<WatchlistEntry, "movieId" | "status">[];
    };
  }>(
    authUser,
    `
      query MovieState {
        users {
          likes(includeMovie: false) { movieId }
          watchlistEntries { movieId status }
        }
      }
    `,
  );

  return {
    likedMovieIds: new Set(data.users.likes.map(({ movieId }) => movieId)),
    watchlistStatuses: new Map(
      data.users.watchlistEntries.map(({ movieId, status }) => [movieId, status]),
    ),
  };
}

export async function fetchWatchlist(
  authUser: AuthUser,
  status: WatchlistStatus,
  before: MovieListCursor | null,
): Promise<MovieListPage<WatchlistItem>> {
  const data = await graphQLRequest<{
    users: { watchlistPage: MovieListPage<WatchlistItem> };
  }>(
    authUser,
    `
      query WatchlistPage($status: WatchlistStatus!, $before: MovieListCursorInput) {
        users {
          watchlistPage(status: $status, before: $before) {
            nextCursor { timestamp movieId }
            items {
              userId
              movieId
              status
              addedAt
              watchedAt
              notes
              movie {
                poster_path
                adult
                overview
                release_date
                genre_ids
                id
                original_title
                original_language
                title
                backdrop_path
                popularity
                vote_count
                video
                vote_average
              }
            }
          }
        }
      }
    `,
    { status, before },
  );

  return data.users.watchlistPage;
}

export async function fetchSharedWatchlist(
  authUser: AuthUser,
  friendUserId: number,
): Promise<WatchlistItem[]> {
  const data = await graphQLRequest<{
    users: { sharedWatchlist: WatchlistItem[] };
  }>(
    authUser,
    `
      query SharedWatchlist($friendUserId: Int!) {
        users {
          sharedWatchlist(friendUserId: $friendUserId) {
            userId
            movieId
            status
            addedAt
            watchedAt
            notes
            movie {
              poster_path
              adult
              overview
              release_date
              genre_ids
              id
              original_title
              original_language
              title
              backdrop_path
              popularity
              vote_count
              video
              vote_average
            }
          }
        }
      }
    `,
    { friendUserId },
  );

  return data.users.sharedWatchlist;
}

export async function sendMovieInvitation(
  authUser: AuthUser,
  input: MovieInvitationInput,
): Promise<MovieInvitation> {
  const data = await graphQLRequest<{
    sendMovieInvitation: MovieInvitation;
  }>(
    authUser,
    `
      mutation SendMovieInvitation($input: MovieInvitationInput!) {
        sendMovieInvitation(input: $input) {
          id
          createdByUserId
          friendUserId
          movieId
          startsAt
          endsAt
          timezone
          eventSummary
          location
          message
          calendarSequence
          status
          createdAt
          updatedAt
          sentAt
          cancelledAt
        }
      }
    `,
    { input },
  );

  return data.sendMovieInvitation;
}

export type MovieComment = {
  id: number;
  movieId: number;
  author: {
    id: number;
    username: string;
  };
  body: string;
  createdAt: string;
  canDelete: boolean;
};

export type MovieCommentCursor = {
  createdAt: string;
  id: number;
};

export type MovieCommentPage = {
  comments: MovieComment[];
  nextCursor: MovieCommentCursor | null;
};

const COMMENT_FIELDS = `
  id movieId body createdAt canDelete
  author { id username }
`;

export async function fetchMovieComments(
  authUser: AuthUser,
  movieId: number,
  before: MovieCommentCursor | null = null,
): Promise<MovieCommentPage> {
  const data = await graphQLRequest<{ movieComments: MovieCommentPage }>(
    authUser,
    `query MovieComments($movieId: Int!, $before: MovieCommentCursorInput) {
      movieComments(movieId: $movieId, before: $before) {
        comments { ${COMMENT_FIELDS} }
        nextCursor { createdAt id }
      }
    }`,
    { movieId, before },
  );
  return data.movieComments;
}

export async function addMovieComment(
  authUser: AuthUser,
  movieId: number,
  body: string,
): Promise<MovieComment> {
  const data = await graphQLRequest<{ addMovieComment: MovieComment }>(
    authUser,
    `mutation AddMovieComment($movieId: Int!, $body: String!) {
      addMovieComment(movieId: $movieId, body: $body) {
        ${COMMENT_FIELDS}
      }
    }`,
    { movieId, body },
  );
  return data.addMovieComment;
}

export async function deleteMovieComment(
  authUser: AuthUser,
  commentId: number,
): Promise<boolean> {
  const data = await graphQLRequest<{ deleteMovieComment: boolean }>(
    authUser,
    `mutation DeleteMovieComment($commentId: Int!) {
      deleteMovieComment(commentId: $commentId)
    }`,
    { commentId },
  );
  return data.deleteMovieComment;
}

export type MovieDetails = {
  movie: MovieSearchResult;
  isLiked: boolean;
  watchlistStatus: WatchlistStatus | null;
};

export async function fetchMovie(
  authUser: AuthUser,
  movieId: number,
): Promise<MovieDetails | null> {
  const data = await graphQLRequest<{ movie: MovieDetails | null }>(
    authUser,
    `query Movie($movieId: Int!) {
      movie(movieId: $movieId) {
        movie {
          id poster_path adult overview release_date genre_ids
          original_title original_language title backdrop_path
          popularity vote_count video vote_average
        }
        isLiked
        watchlistStatus
      }
    }`,
    { movieId },
  );
  return data.movie;
}

export type MovieNightDecision = "accepted" | "declined";

export type MovieNightInvitation = {
  id: number;
  movieId: number;
  eventSummary: string;
  startsAt: string;
  location: string | null;
  message: string | null;
  friendName: string;
  friendProfilePhotoUrl: string | null;
  incoming: boolean;
  response: "awaiting" | MovieNightDecision;
};

export async function listMovieNights(authUser: AuthUser) {
  const data = await graphQLRequest<{ movieNightInvitations: MovieNightInvitation[] }>(
    authUser,
    `query MovieNightInvitations {
      movieNightInvitations {
        id movieId eventSummary startsAt location message
        friendName friendProfilePhotoUrl incoming response
      }
    }`,
  );
  return data.movieNightInvitations;
}

export async function respondToMovieNight(
  authUser: AuthUser,
  id: number,
  decision: MovieNightDecision,
) {
  const data = await graphQLRequest<{ respondToMovieNight: boolean }>(
    authUser,
    `mutation RespondToMovieNight($id: Int!, $decision: MovieNightDecision!) {
      respondToMovieNight(id: $id, decision: $decision)
    }`,
    { id, decision },
  );
  return data.respondToMovieNight;
}

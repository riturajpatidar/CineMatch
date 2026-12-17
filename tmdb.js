/**
 * TMDB (The Movie Database) Live API Client
 * Supports both TMDB v3 API Keys and v4 Read Access Tokens (JWT).
 */

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG_W500 = "https://image.tmdb.org/t/p/w500";
const TMDB_IMG_W1280 = "https://image.tmdb.org/t/p/w1280";

const FALLBACK_PALETTES = [
  ["#1e3a8a", "#0f172a"],
  ["#991b1b", "#09090b"],
  ["#065f46", "#090d0c"],
  ["#7e22ce", "#0f172a"],
  ["#b45309", "#1c1917"],
  ["#0369a1", "#1e293b"]
];

// Standard TMDB genre IDs mapped to names used in the UI
const DEFAULT_TMDB_GENRES = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Sci-Fi",
  53: "Thriller",
  10752: "War",
  37: "Western"
};

const MOOD_TO_TMDB_GENRES = {
  "Mind-Bending": [878, 9648],
  "Feel-Good": [35, 10751, 16],
  "Adrenaline": [28, 12],
  "Emotional": [18, 10749],
  "Dark": [27, 80, 53],
  "Quirky": [35, 14]
};

const TmdbClient = {
  genreMap: { ...DEFAULT_TMDB_GENRES },
  reverseGenreMap: {},

  initReverseMap() {
    this.reverseGenreMap = {};
    for (const [id, name] of Object.entries(this.genreMap)) {
      this.reverseGenreMap[name.toLowerCase()] = Number(id);
    }
  },

  getPalette(id) {
    return FALLBACK_PALETTES[Math.abs(Number(id) || 0) % FALLBACK_PALETTES.length];
  },

  isBearerToken(credential) {
    const trimmed = (credential || "").trim();
    return trimmed.length > 50 || trimmed.startsWith("eyJ");
  },

  async request(path, params = {}, credential) {
    const cred = (credential || "").trim();
    if (!cred) {
      throw new Error("TMDB API key or token is missing.");
    }

    const url = new URL(`${TMDB_BASE}${path}`);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        url.searchParams.set(k, String(v));
      }
    });

    const headers = { Accept: "application/json" };
    if (this.isBearerToken(cred)) {
      headers.Authorization = `Bearer ${cred}`;
    } else {
      url.searchParams.set("api_key", cred);
    }

    const res = await fetch(url.toString(), { headers });
    if (!res.ok) {
      if (res.status === 401) {
        throw new Error("Invalid TMDB API key or Read Access Token (401 Unauthorized).");
      }
      throw new Error(`TMDB request failed (${res.status}).`);
    }
    return res.json();
  },

  async testAndLoadGenres(credential) {
    const data = await this.request("/genre/movie/list", { language: "en-US" }, credential);
    if (Array.isArray(data.genres)) {
      const nextMap = {};
      for (const g of data.genres) {
        nextMap[g.id] = g.name === "Science Fiction" ? "Sci-Fi" : g.name;
      }
      this.genreMap = nextMap;
    }
    this.initReverseMap();
    return Object.values(this.genreMap);
  },

  normalizeMovie(raw) {
    const genres = Array.isArray(raw.genres)
      ? raw.genres.map((g) => (g.name === "Science Fiction" ? "Sci-Fi" : g.name))
      : (raw.genre_ids || []).map((id) => this.genreMap[id]).filter(Boolean);

    const year = raw.release_date ? Number(raw.release_date.slice(0, 4)) : 0;

    return {
      id: raw.id,
      title: raw.title || raw.original_title || "Untitled",
      year: year || "N/A",
      rating: typeof raw.vote_average === "number" ? Number(raw.vote_average.toFixed(1)) : 0,
      runtime: raw.runtime ? `${raw.runtime} min` : "Feature",
      director: raw.director || "TMDB Catalog",
      cast: raw.cast || [],
      genres: genres.length ? genres.slice(0, 3) : ["Movie"],
      moods: [],
      tags: [],
      overview: raw.overview || "No overview available for this movie yet.",
      posterUrl: raw.poster_path ? `${TMDB_IMG_W500}${raw.poster_path}` : null,
      backdropUrl: raw.backdrop_path ? `${TMDB_IMG_W1280}${raw.backdrop_path}` : null,
      palette: this.getPalette(raw.id),
      source: "tmdb"
    };
  },

  async fetchMovies({ credential, page = 1, query = "", genre = "All", mood = "All", sort = "popular" }) {
    this.initReverseMap();
    const trimmedQuery = query.trim();

    if (trimmedQuery) {
      const data = await this.request(
        "/search/movie",
        {
          query: trimmedQuery,
          page,
          include_adult: "false",
          language: "en-US"
        },
        credential
      );
      return {
        movies: (data.results || []).map((m) => this.normalizeMovie(m)),
        page: data.page || 1,
        totalPages: Math.min(data.total_pages || 1, 500),
        totalResults: data.total_results || 0
      };
    }

    const sortMap = {
      popular: "popularity.desc",
      rating: "vote_average.desc",
      year: "primary_release_date.desc",
      title: "original_title.asc"
    };

    const params = {
      page,
      include_adult: "false",
      language: "en-US",
      sort_by: sortMap[sort] || "popularity.desc"
    };

    if (sort === "rating") {
      params["vote_count.gte"] = 300;
    } else if (sort === "year") {
      params["vote_count.gte"] = 40;
      params["primary_release_date.lte"] = new Date().toISOString().slice(0, 10);
    }

    const genreIds = [];
    if (genre !== "All") {
      const gid = this.reverseGenreMap[genre.toLowerCase()];
      if (gid) genreIds.push(gid);
    }

    if (genreIds.length > 0) {
      params.with_genres = genreIds.join(",");
    } else if (mood !== "All" && MOOD_TO_TMDB_GENRES[mood]) {
      params.with_genres = MOOD_TO_TMDB_GENRES[mood].join("|");
    }

    const data = await this.request("/discover/movie", params, credential);
    return {
      movies: (data.results || []).map((m) => this.normalizeMovie(m)),
      page: data.page || 1,
      totalPages: Math.min(data.total_pages || 1, 500),
      totalResults: data.total_results || 0
    };
  },

  async fetchMovieDetails(movieId, credential) {
    const raw = await this.request(
      `/movie/${movieId}`,
      {
        append_to_response: "credits,recommendations,similar,videos",
        language: "en-US"
      },
      credential
    );

    const directorObj = (raw.credits?.crew || []).find((c) => c.job === "Director");
    const castList = (raw.credits?.cast || []).slice(0, 5).map((c) => c.name);
    const trailer = (raw.videos?.results || []).find(
      (v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser")
    );

    const normalized = this.normalizeMovie({
      ...raw,
      director: directorObj ? directorObj.name : "Unknown",
      cast: castList
    });

    const recRaw =
      (raw.recommendations?.results?.length ? raw.recommendations.results : raw.similar?.results) ||
      [];

    const similar = recRaw.slice(0, 4).map((item) => {
      const simMovie = this.normalizeMovie(item);
      return {
        movie: simMovie,
        matchPercent: Math.min(98, Math.max(72, Math.round((simMovie.rating || 7.2) * 10))),
        reasonText: simMovie.genres.slice(0, 2).join(", ") || "TMDB Recommended"
      };
    });

    return {
      movie: normalized,
      trailerUrl: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
      similar
    };
  },

  async fetchPersonalizedFromLikes(likedMovies, credential, limit = 4) {
    const seeds = likedMovies.slice(-3).reverse();
    if (seeds.length === 0) return [];

    const likedSet = new Set(likedMovies.map((m) => m.id));
    const responses = await Promise.allSettled(
      seeds.map((seed) =>
        this.request(`/movie/${seed.id}/recommendations`, { language: "en-US", page: 1 }, credential)
      )
    );

    const picked = [];
    const seen = new Set();

    responses.forEach((res, idx) => {
      if (res.status !== "fulfilled") return;
      const seed = seeds[idx];
      for (const raw of res.value.results || []) {
        if (likedSet.has(raw.id) || seen.has(raw.id)) continue;
        seen.add(raw.id);
        const movie = this.normalizeMovie(raw);
        picked.push({
          movie,
          matchPercent: Math.min(98, Math.max(74, Math.round((movie.rating || 7.4) * 10))),
          reasonText: `Because you liked ${seed.title}`
        });
      }
    });

    return picked.slice(0, limit);
  }
};

TmdbClient.initReverseMap();

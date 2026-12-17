// Storage Keys
const STORAGE_KEYS = {
  tmdbKey: "cinematch_tmdb_credential",
  offlineLiked: "cinematch_liked_ids",
  offlineWatchlist: "cinematch_watchlist_ids",
  tmdbLiked: "cinematch_tmdb_liked_movies",
  tmdbWatchlist: "cinematch_tmdb_watchlist_movies"
};

const OFFLINE_PAGE_SIZE = 24;

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Application State
const state = {
  tmdbCredential: localStorage.getItem(STORAGE_KEYS.tmdbKey) || "",
  search: "",
  genre: "All",
  mood: "All",
  sort: "popular",
  showWatchlistOnly: false,

  // Offline mode collections
  offlineVisibleCount: OFFLINE_PAGE_SIZE,
  offlineLikedIds: loadJson(STORAGE_KEYS.offlineLiked, []),
  offlineWatchlistIds: loadJson(STORAGE_KEYS.offlineWatchlist, []),

  // Live TMDB mode collections
  tmdbMovies: [],
  tmdbPage: 1,
  tmdbTotalPages: 1,
  tmdbTotalResults: 0,
  tmdbGenres: [],
  tmdbLoading: false,
  tmdbError: "",
  tmdbLikedMovies: loadJson(STORAGE_KEYS.tmdbLiked, []),
  tmdbWatchlistMovies: loadJson(STORAGE_KEYS.tmdbWatchlist, []),
  tmdbMovieCache: new Map()
};

const isLiveMode = () => Boolean(state.tmdbCredential);

// DOM References
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
const moodFiltersEl = document.getElementById("moodFilters");
const genreFiltersEl = document.getElementById("genreFilters");
const statusBanner = document.getElementById("statusBanner");
const recommendedSection = document.getElementById("recommendedSection");
const recommendedTitle = document.getElementById("recommendedTitle");
const recommendedSubtitle = document.getElementById("recommendedSubtitle");
const recommendedGrid = document.getElementById("recommendedGrid");
const clearLikesBtn = document.getElementById("clearLikesBtn");
const catalogTitle = document.getElementById("catalogTitle");
const resultsCount = document.getElementById("resultsCount");
const resetFiltersBtn = document.getElementById("resetFiltersBtn");
const movieGrid = document.getElementById("movieGrid");
const loadMoreWrap = document.getElementById("loadMoreWrap");
const loadMoreBtn = document.getElementById("loadMoreBtn");
const watchlistToggleBtn = document.getElementById("watchlistToggleBtn");
const watchlistCountEl = document.getElementById("watchlistCount");
const surpriseBtn = document.getElementById("surpriseBtn");
const logoBtn = document.getElementById("logoBtn");
const catalogModeSub = document.getElementById("catalogModeSub");

// Movie Modal DOM
const movieModal = document.getElementById("movieModal");
const modalBackdrop = document.getElementById("modalBackdrop");
const closeModalBtn = document.getElementById("closeModalBtn");
const modalBody = document.getElementById("modalBody");

// API Setup Modal DOM
const apiConfigBtn = document.getElementById("apiConfigBtn");
const apiDot = document.getElementById("apiDot");
const apiBtnLabel = document.getElementById("apiBtnLabel");
const apiModal = document.getElementById("apiModal");
const apiModalBackdrop = document.getElementById("apiModalBackdrop");
const closeApiModalBtn = document.getElementById("closeApiModalBtn");
const apiForm = document.getElementById("apiForm");
const apiKeyInput = document.getElementById("apiKeyInput");
const apiFormError = document.getElementById("apiFormError");
const saveApiBtn = document.getElementById("saveApiBtn");
const disconnectApiBtn = document.getElementById("disconnectApiBtn");

const OFFLINE_MOODS = ["All", ...new Set(MOVIES.flatMap((m) => m.moods))];
const OFFLINE_GENRES = ["All", ...new Set(MOVIES.flatMap((m) => m.genres))];

function getInitials(title) {
  return title
    .split(" ")
    .filter((w) => !["The", "A", "An"].includes(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");
}

function isMovieLiked(id) {
  if (isLiveMode()) {
    return state.tmdbLikedMovies.some((m) => m.id === id);
  }
  return state.offlineLikedIds.includes(id);
}

function isMovieSaved(id) {
  if (isLiveMode()) {
    return state.tmdbWatchlistMovies.some((m) => m.id === id);
  }
  return state.offlineWatchlistIds.includes(id);
}

function findMovieById(id) {
  if (isLiveMode()) {
    return (
      state.tmdbMovieCache.get(id) ||
      state.tmdbMovies.find((m) => m.id === id) ||
      state.tmdbLikedMovies.find((m) => m.id === id) ||
      state.tmdbWatchlistMovies.find((m) => m.id === id)
    );
  }
  return MOVIES.find((m) => m.id === id);
}

function cacheMovies(list) {
  list.forEach((m) => state.tmdbMovieCache.set(m.id, m));
}

function updateModeHeader() {
  if (isLiveMode()) {
    apiDot.classList.add("live");
    apiBtnLabel.textContent = "TMDB Live: Connected";
    catalogModeSub.textContent = "Live TMDB Catalog • All Movies Worldwide";
    disconnectApiBtn.classList.remove("hidden");
  } else {
    apiDot.classList.remove("live");
    apiBtnLabel.textContent = "Connect All Movies (API)";
    catalogModeSub.textContent = `${MOVIES.length} Built-In Movies • Content-Based Recommender`;
    disconnectApiBtn.classList.add("hidden");
  }
}

function renderStatusBanner() {
  if (state.tmdbError) {
    statusBanner.className = "status-banner error";
    statusBanner.innerHTML = `
      <span>⚠️ ${escapeHtml(state.tmdbError)}</span>
      <button id="bannerApiBtn" class="btn-link" type="button">Check API Key</button>
    `;
    document.getElementById("bannerApiBtn")?.addEventListener("click", openApiModal);
    return;
  }

  if (!isLiveMode()) {
    statusBanner.className = "status-banner info";
    statusBanner.innerHTML = `
      <span>Showing <strong>${MOVIES.length} built-in movies</strong>. Want posters, trailers &amp; the full global movie catalog?</span>
      <button id="bannerApiBtn" class="btn-link" type="button">Connect Free TMDB API →</button>
    `;
    document.getElementById("bannerApiBtn")?.addEventListener("click", openApiModal);
    return;
  }

  statusBanner.className = "status-banner hidden";
  statusBanner.innerHTML = "";
}

function renderFilterChips() {
  const genres =
    isLiveMode() && state.tmdbGenres.length
      ? ["All", ...state.tmdbGenres]
      : OFFLINE_GENRES;

  moodFiltersEl.innerHTML = OFFLINE_MOODS.map(
    (mood) =>
      `<button class="chip ${state.mood === mood ? "active" : ""}" data-mood="${escapeHtml(
        mood
      )}" type="button">${escapeHtml(mood)}</button>`
  ).join("");

  genreFiltersEl.innerHTML = genres
    .map(
      (genre) =>
        `<button class="chip ${state.genre === genre ? "active" : ""}" data-genre="${escapeHtml(
          genre
        )}" type="button">${escapeHtml(genre)}</button>`
    )
    .join("");
}

function createMovieCard(movie, extra = {}) {
  const isLiked = isMovieLiked(movie.id);
  const isSaved = isMovieSaved(movie.id);
  const [c1, c2] = movie.palette || ["#1e3a8a", "#0f172a"];
  const hasPoster = Boolean(movie.posterUrl);

  const card = document.createElement("article");
  card.className = "movie-card";
  card.innerHTML = `
    <div class="poster ${hasPoster ? "poster-has-img" : ""}" data-open-id="${movie.id}" style="background: linear-gradient(135deg, ${c1}, ${c2});">
      ${
        hasPoster
          ? `<img class="poster-img" src="${escapeHtml(movie.posterUrl)}" alt="${escapeHtml(
              movie.title
            )} poster" loading="lazy" /><div class="poster-overlay"></div>`
          : `<div class="poster-watermark">${escapeHtml(getInitials(movie.title))}</div>`
      }
      <div class="poster-top">
        <span class="rating-pill">★ ${Number(movie.rating || 0).toFixed(1)}</span>
        ${
          extra.matchPercent
            ? `<span class="match-pill">${extra.matchPercent}% match</span>`
            : ""
        }
      </div>
      <div class="poster-title-block">
        <h3 class="poster-title">${escapeHtml(movie.title)}</h3>
        <div class="poster-meta">${escapeHtml(movie.year)}${
          movie.runtime && movie.runtime !== "Feature" ? ` • ${escapeHtml(movie.runtime)}` : ""
        }</div>
      </div>
    </div>
    <div class="card-body">
      ${extra.reasonText ? `<div class="reason-text">${escapeHtml(extra.reasonText)}</div>` : ""}
      <div class="tag-row">
        ${(movie.genres || [])
          .map((g) => `<span class="tag">${escapeHtml(g)}</span>`)
          .join("")}
      </div>
      <p class="card-overview">${escapeHtml(movie.overview)}</p>
      <div class="card-actions">
        <button class="icon-btn ${isLiked ? "liked" : ""}" data-like-id="${movie.id}" type="button" title="Like to personalize recommendations">
          ${isLiked ? "♥ Liked" : "♡ Like"}
        </button>
        <button class="icon-btn ${isSaved ? "saved" : ""}" data-save-id="${movie.id}" type="button" title="Save to Watchlist">
          ${isSaved ? "✓ Saved" : "+ Watchlist"}
        </button>
        <button class="details-btn" data-open-id="${movie.id}" type="button">
          Similar →
        </button>
      </div>
    </div>
  `;
  return card;
}

async function renderRecommendations() {
  if (state.showWatchlistOnly) {
    recommendedSection.classList.add("hidden");
    return;
  }
  recommendedSection.classList.remove("hidden");

  const likedCount = isLiveMode()
    ? state.tmdbLikedMovies.length
    : state.offlineLikedIds.length;

  if (likedCount === 0) {
    clearLikesBtn.classList.add("hidden");
    recommendedTitle.textContent = "✨ Personalized Recommendations";
    recommendedSubtitle.textContent =
      "Like any movie (♡ Like) and CineMatch will recommend similar titles for you.";
    recommendedGrid.innerHTML = `
      <div class="rec-empty">
        <div>
          <strong>No likes yet — pick a movie you enjoy!</strong>
          <p>Click <em>♡ Like</em> on any movie below, or let us pick a starter movie for you.</p>
        </div>
        <button id="seedStarterBtn" class="btn btn-primary" type="button">Pick a Starter Movie</button>
      </div>
    `;
    document.getElementById("seedStarterBtn")?.addEventListener("click", () => {
      if (isLiveMode()) {
        if (state.tmdbMovies.length > 0) toggleLike(state.tmdbMovies[0].id);
      } else {
        toggleLike(1);
      }
    });
    return;
  }

  clearLikesBtn.classList.remove("hidden");
  recommendedTitle.textContent = "✨ Recommended For You";

  if (isLiveMode()) {
    recommendedSubtitle.textContent = `Live TMDB recommendations based on ${likedCount} liked movie${
      likedCount > 1 ? "s" : ""
    }.`;
    recommendedGrid.innerHTML = `<div class="empty-state" style="grid-column: 1/-1; padding: 24px;">Finding recommendations...</div>`;
    try {
      const recs = await TmdbClient.fetchPersonalizedFromLikes(
        state.tmdbLikedMovies,
        state.tmdbCredential,
        4
      );
      cacheMovies(recs.map((r) => r.movie));
      recommendedGrid.innerHTML = "";
      if (recs.length === 0) {
        recommendedGrid.innerHTML = `<div class="empty-state" style="grid-column: 1/-1; padding: 24px;">Like one more movie to get broader recommendations.</div>`;
        return;
      }
      recs.forEach(({ movie, matchPercent, reasonText }) => {
        recommendedGrid.appendChild(createMovieCard(movie, { matchPercent, reasonText }));
      });
    } catch {
      recommendedGrid.innerHTML = `<div class="empty-state" style="grid-column: 1/-1; padding: 24px;">Could not load live recommendations right now.</div>`;
    }
    return;
  }

  recommendedSubtitle.textContent = `Personalized from ${likedCount} liked movie${
    likedCount > 1 ? "s" : ""
  } using content-based similarity.`;
  const recs = getPersonalizedRecommendations(state.offlineLikedIds, MOVIES, 4);
  recommendedGrid.innerHTML = "";
  recs.forEach(({ movie, matchPercent, reasonText }) => {
    recommendedGrid.appendChild(createMovieCard(movie, { matchPercent, reasonText }));
  });
}

function getFilteredOfflineMovies() {
  const query = state.search.trim().toLowerCase();

  const filtered = MOVIES.filter((movie) => {
    if (state.showWatchlistOnly && !state.offlineWatchlistIds.includes(movie.id)) {
      return false;
    }
    if (state.genre !== "All" && !movie.genres.includes(state.genre)) {
      return false;
    }
    if (state.mood !== "All" && !movie.moods.includes(state.mood)) {
      return false;
    }
    if (query) {
      const searchable = [
        movie.title,
        movie.director,
        ...movie.cast,
        ...movie.genres,
        ...movie.moods,
        ...movie.tags,
        movie.overview
      ]
        .join(" ")
        .toLowerCase();
      if (!searchable.includes(query)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (state.sort === "year") return b.year - a.year;
    if (state.sort === "title") return a.title.localeCompare(b.title);
    if (state.sort === "rating") return b.rating - a.rating;
    // "popular" keeps curated popularity + rating order
    return b.rating - a.rating || a.id - b.id;
  });

  return filtered;
}

function renderCatalog() {
  const hasFilters =
    state.search.trim() !== "" || state.genre !== "All" || state.mood !== "All";
  resetFiltersBtn.classList.toggle("hidden", !hasFilters);

  if (isLiveMode()) {
    if (state.showWatchlistOnly) {
      const saved = state.tmdbWatchlistMovies;
      catalogTitle.textContent = "🔖 My Watchlist";
      resultsCount.textContent = `Saved ${saved.length} movie${saved.length === 1 ? "" : "s"}`;
      loadMoreWrap.classList.add("hidden");
      movieGrid.innerHTML = "";
      if (saved.length === 0) {
        movieGrid.innerHTML = `<div class="empty-state"><p>Your watchlist is empty. Click '+ Watchlist' on any movie to save it here.</p></div>`;
        return;
      }
      saved.forEach((m) => movieGrid.appendChild(createMovieCard(m)));
      return;
    }

    catalogTitle.textContent = state.search.trim()
      ? `Search Results for "${state.search.trim()}"`
      : "Explore All Movies (TMDB)";

    if (state.tmdbLoading && state.tmdbMovies.length === 0) {
      resultsCount.textContent = "Loading movies from TMDB...";
      movieGrid.innerHTML = `<div class="empty-state"><p>Loading live movie catalog...</p></div>`;
      loadMoreWrap.classList.add("hidden");
      return;
    }

    resultsCount.textContent = `Showing ${state.tmdbMovies.length} of ${state.tmdbTotalResults.toLocaleString()} movies`;
    movieGrid.innerHTML = "";

    if (state.tmdbMovies.length === 0) {
      movieGrid.innerHTML = `<div class="empty-state"><p>No movies matched your search or filters.</p></div>`;
      loadMoreWrap.classList.add("hidden");
      return;
    }

    state.tmdbMovies.forEach((movie) => {
      movieGrid.appendChild(createMovieCard(movie));
    });

    const hasMore = state.tmdbPage < state.tmdbTotalPages;
    loadMoreWrap.classList.toggle("hidden", !hasMore);
    loadMoreBtn.disabled = state.tmdbLoading;
    loadMoreBtn.textContent = state.tmdbLoading
      ? "Loading..."
      : `Load More Movies (Page ${state.tmdbPage} of ${state.tmdbTotalPages})`;
    return;
  }

  // Offline Mode
  const allMatches = getFilteredOfflineMovies();
  const visible = state.showWatchlistOnly
    ? allMatches
    : allMatches.slice(0, state.offlineVisibleCount);

  catalogTitle.textContent = state.showWatchlistOnly ? "🔖 My Watchlist" : "Explore Movies";
  resultsCount.textContent = `Showing ${visible.length} of ${allMatches.length} movie${
    allMatches.length === 1 ? "" : "s"
  }`;

  movieGrid.innerHTML = "";
  if (visible.length === 0) {
    movieGrid.innerHTML = `
      <div class="empty-state">
        <p>${
          state.showWatchlistOnly
            ? "Your watchlist is empty. Click '+ Watchlist' on any movie to save it here."
            : "No movies matched your search or filters."
        }</p>
      </div>
    `;
    loadMoreWrap.classList.add("hidden");
    return;
  }

  visible.forEach((movie) => {
    movieGrid.appendChild(createMovieCard(movie));
  });

  const remaining = allMatches.length - visible.length;
  loadMoreWrap.classList.toggle("hidden", state.showWatchlistOnly || remaining <= 0);
  loadMoreBtn.disabled = false;
  loadMoreBtn.textContent = `Load More Movies (${remaining} remaining)`;
}

async function loadTmdbMovies(reset = true) {
  if (!isLiveMode()) return;

  if (reset) {
    state.tmdbPage = 1;
    state.tmdbMovies = [];
  }

  state.tmdbLoading = true;
  state.tmdbError = "";
  renderStatusBanner();
  renderCatalog();

  try {
    const result = await TmdbClient.fetchMovies({
      credential: state.tmdbCredential,
      page: state.tmdbPage,
      query: state.search,
      genre: state.genre,
      mood: state.mood,
      sort: state.sort
    });

    cacheMovies(result.movies);
    state.tmdbMovies = reset ? result.movies : [...state.tmdbMovies, ...result.movies];
    state.tmdbTotalPages = result.totalPages;
    state.tmdbTotalResults = result.totalResults;
  } catch (err) {
    state.tmdbError = err.message || "Failed to fetch movies from TMDB.";
  } finally {
    state.tmdbLoading = false;
    renderStatusBanner();
    renderCatalog();
  }
}

function updateWatchlistUI() {
  const count = isLiveMode()
    ? state.tmdbWatchlistMovies.length
    : state.offlineWatchlistIds.length;
  watchlistCountEl.textContent = count;
  watchlistToggleBtn.classList.toggle("active", state.showWatchlistOnly);
}

function toggleLike(movieId) {
  if (isLiveMode()) {
    const exists = state.tmdbLikedMovies.some((m) => m.id === movieId);
    if (exists) {
      state.tmdbLikedMovies = state.tmdbLikedMovies.filter((m) => m.id !== movieId);
    } else {
      const movie = findMovieById(movieId);
      if (movie) state.tmdbLikedMovies = [...state.tmdbLikedMovies, movie];
    }
    saveJson(STORAGE_KEYS.tmdbLiked, state.tmdbLikedMovies);
  } else {
    if (state.offlineLikedIds.includes(movieId)) {
      state.offlineLikedIds = state.offlineLikedIds.filter((id) => id !== movieId);
    } else {
      state.offlineLikedIds = [...state.offlineLikedIds, movieId];
    }
    saveJson(STORAGE_KEYS.offlineLiked, state.offlineLikedIds);
  }

  renderRecommendations();
  renderCatalog();
}

function toggleWatchlist(movieId) {
  if (isLiveMode()) {
    const exists = state.tmdbWatchlistMovies.some((m) => m.id === movieId);
    if (exists) {
      state.tmdbWatchlistMovies = state.tmdbWatchlistMovies.filter((m) => m.id !== movieId);
    } else {
      const movie = findMovieById(movieId);
      if (movie) state.tmdbWatchlistMovies = [...state.tmdbWatchlistMovies, movie];
    }
    saveJson(STORAGE_KEYS.tmdbWatchlist, state.tmdbWatchlistMovies);
  } else {
    if (state.offlineWatchlistIds.includes(movieId)) {
      state.offlineWatchlistIds = state.offlineWatchlistIds.filter((id) => id !== movieId);
    } else {
      state.offlineWatchlistIds = [...state.offlineWatchlistIds, movieId];
    }
    saveJson(STORAGE_KEYS.offlineWatchlist, state.offlineWatchlistIds);
  }

  updateWatchlistUI();
  renderCatalog();
}

function renderModalContents(movie, similar, trailerUrl = null, loadingDetails = false) {
  const isLiked = isMovieLiked(movie.id);
  const isSaved = isMovieSaved(movie.id);
  const [c1, c2] = movie.palette || ["#1e3a8a", "#0f172a"];
  const bgStyle = movie.backdropUrl
    ? `background-image: url('${movie.backdropUrl}');`
    : `background: linear-gradient(135deg, ${c1}, ${c2});`;

  modalBody.innerHTML = `
    <div class="modal-hero" style="${bgStyle}">
      ${movie.backdropUrl ? `<div class="modal-hero-overlay"></div>` : ""}
      <span class="rating-pill">★ ${Number(movie.rating || 0).toFixed(1)}</span>
      <h2 id="modalTitle" style="margin-top: 12px;">${escapeHtml(movie.title)}</h2>
      <div class="modal-meta">${escapeHtml(movie.year)} • ${escapeHtml(
        movie.runtime
      )} • Directed by ${escapeHtml(movie.director)}</div>
    </div>
    <div class="modal-section">
      <div class="tag-row">
        ${(movie.genres || []).map((g) => `<span class="tag">${escapeHtml(g)}</span>`).join("")}
        ${(movie.moods || []).map((m) => `<span class="tag">Mood: ${escapeHtml(m)}</span>`).join("")}
      </div>
      <p>${escapeHtml(movie.overview)}</p>
      <div class="modal-info-grid">
        <div><strong>Cast</strong>${
          movie.cast && movie.cast.length ? escapeHtml(movie.cast.join(", ")) : loadingDetails ? "Loading cast..." : "N/A"
        }</div>
        ${
          movie.tags && movie.tags.length
            ? `<div><strong>Story Themes</strong>${movie.tags
                .map((t) => `#${escapeHtml(t)}`)
                .join(" ")}</div>`
            : ""
        }
      </div>
      <div style="display: flex; gap: 10px; flex-wrap: wrap;">
        <button class="btn ${isLiked ? "btn-primary" : "btn-secondary"}" id="modalLikeBtn" type="button">
          ${isLiked ? "♥ Liked" : "♡ Like this Movie"}
        </button>
        <button class="btn ${isSaved ? "btn-primary" : "btn-outline"}" id="modalSaveBtn" type="button">
          ${isSaved ? "✓ In Watchlist" : "+ Add to Watchlist"}
        </button>
        ${
          trailerUrl
            ? `<a class="btn btn-secondary" href="${escapeHtml(
                trailerUrl
              )}" target="_blank" rel="noopener noreferrer">▶ Watch Trailer</a>`
            : ""
        }
      </div>
      <div>
        <h3 style="margin-bottom: 10px; font-size: 1.05rem;">Because you viewed ${escapeHtml(
          movie.title
        )}</h3>
        ${
          loadingDetails
            ? `<p class="section-subtitle">Loading similar movies from TMDB...</p>`
            : `<div class="similar-grid">
                ${
                  similar.length
                    ? similar
                        .map(
                          (item) => `
                        <div class="similar-card" data-similar-id="${item.movie.id}">
                          <span class="match-pill">${item.matchPercent}% match</span>
                          <h4>${escapeHtml(item.movie.title)}</h4>
                          <p>${escapeHtml(item.movie.year)} • ★ ${Number(
                            item.movie.rating || 0
                          ).toFixed(1)}</p>
                          <p style="margin-top: 4px; color: #6ee7b7;">${escapeHtml(
                            item.reasonText
                          )}</p>
                        </div>
                      `
                        )
                        .join("")
                    : `<p class="section-subtitle">No similar movies found.</p>`
                }
              </div>`
        }
      </div>
    </div>
  `;

  document.getElementById("modalLikeBtn")?.addEventListener("click", () => {
    toggleLike(movie.id);
    renderModalContents(movie, similar, trailerUrl, loadingDetails);
  });

  document.getElementById("modalSaveBtn")?.addEventListener("click", () => {
    toggleWatchlist(movie.id);
    renderModalContents(movie, similar, trailerUrl, loadingDetails);
  });

  modalBody.querySelectorAll("[data-similar-id]").forEach((el) => {
    el.addEventListener("click", () => {
      openMovieModal(Number(el.dataset.similarId));
    });
  });
}

async function openMovieModal(movieId) {
  const movie = findMovieById(movieId);
  if (!movie) return;

  movieModal.classList.remove("hidden");

  if (!isLiveMode()) {
    const similar = getSimilarMovies(movie, MOVIES, 4);
    renderModalContents(movie, similar, null, false);
    return;
  }

  renderModalContents(movie, [], null, true);

  try {
    const details = await TmdbClient.fetchMovieDetails(movieId, state.tmdbCredential);
    cacheMovies([details.movie, ...details.similar.map((s) => s.movie)]);
    renderModalContents(details.movie, details.similar, details.trailerUrl, false);
  } catch {
    renderModalContents(movie, [], null, false);
  }
}

function closeModal() {
  movieModal.classList.add("hidden");
}

function openApiModal() {
  apiKeyInput.value = state.tmdbCredential;
  apiFormError.classList.add("hidden");
  apiModal.classList.remove("hidden");
}

function closeApiModal() {
  apiModal.classList.add("hidden");
}

function renderAll() {
  updateModeHeader();
  renderStatusBanner();
  renderFilterChips();
  updateWatchlistUI();
  renderRecommendations();
  renderCatalog();
}

// Debounced search for live API mode
let searchTimer = null;
searchInput.addEventListener("input", (e) => {
  state.search = e.target.value;
  state.offlineVisibleCount = OFFLINE_PAGE_SIZE;

  if (isLiveMode()) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      loadTmdbMovies(true);
    }, 350);
  } else {
    renderCatalog();
  }
});

sortSelect.addEventListener("change", (e) => {
  state.sort = e.target.value;
  if (isLiveMode()) {
    loadTmdbMovies(true);
  } else {
    renderCatalog();
  }
});

moodFiltersEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-mood]");
  if (!btn) return;
  state.mood = btn.dataset.mood;
  state.offlineVisibleCount = OFFLINE_PAGE_SIZE;
  renderFilterChips();
  if (isLiveMode()) {
    loadTmdbMovies(true);
  } else {
    renderCatalog();
  }
});

genreFiltersEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-genre]");
  if (!btn) return;
  state.genre = btn.dataset.genre;
  state.offlineVisibleCount = OFFLINE_PAGE_SIZE;
  renderFilterChips();
  if (isLiveMode()) {
    loadTmdbMovies(true);
  } else {
    renderCatalog();
  }
});

loadMoreBtn.addEventListener("click", () => {
  if (isLiveMode()) {
    if (state.tmdbPage < state.tmdbTotalPages && !state.tmdbLoading) {
      state.tmdbPage += 1;
      loadTmdbMovies(false);
    }
  } else {
    state.offlineVisibleCount += OFFLINE_PAGE_SIZE;
    renderCatalog();
  }
});

document.addEventListener("click", (e) => {
  const likeBtn = e.target.closest("[data-like-id]");
  if (likeBtn) {
    toggleLike(Number(likeBtn.dataset.likeId));
    return;
  }

  const saveBtn = e.target.closest("[data-save-id]");
  if (saveBtn) {
    toggleWatchlist(Number(saveBtn.dataset.saveId));
    return;
  }

  const openEl = e.target.closest("[data-open-id]");
  if (openEl) {
    openMovieModal(Number(openEl.dataset.openId));
  }
});

watchlistToggleBtn.addEventListener("click", () => {
  state.showWatchlistOnly = !state.showWatchlistOnly;
  renderRecommendations();
  updateWatchlistUI();
  renderCatalog();
});

surpriseBtn.addEventListener("click", () => {
  const pool = isLiveMode()
    ? state.tmdbMovies
    : getFilteredOfflineMovies();
  const candidates = pool.length ? pool : MOVIES;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  if (pick) openMovieModal(pick.id);
});

clearLikesBtn.addEventListener("click", () => {
  if (isLiveMode()) {
    state.tmdbLikedMovies = [];
    saveJson(STORAGE_KEYS.tmdbLiked, []);
  } else {
    state.offlineLikedIds = [];
    saveJson(STORAGE_KEYS.offlineLiked, []);
  }
  renderRecommendations();
  renderCatalog();
});

function resetFilters() {
  state.search = "";
  state.genre = "All";
  state.mood = "All";
  state.offlineVisibleCount = OFFLINE_PAGE_SIZE;
  searchInput.value = "";
  renderFilterChips();
  if (isLiveMode()) {
    loadTmdbMovies(true);
  } else {
    renderCatalog();
  }
}

resetFiltersBtn.addEventListener("click", resetFilters);

logoBtn.addEventListener("click", () => {
  state.showWatchlistOnly = false;
  resetFilters();
  renderRecommendations();
  updateWatchlistUI();
});

// Modal Close Handlers
closeModalBtn.addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", closeModal);
apiConfigBtn.addEventListener("click", openApiModal);
closeApiModalBtn.addEventListener("click", closeApiModal);
apiModalBackdrop.addEventListener("click", closeApiModal);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!movieModal.classList.contains("hidden")) closeModal();
    if (!apiModal.classList.contains("hidden")) closeApiModal();
  }
});

// TMDB API Form Submit
apiForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const cred = apiKeyInput.value.trim();
  if (!cred) {
    apiFormError.textContent = "Please paste your TMDB API Key or Read Access Token.";
    apiFormError.classList.remove("hidden");
    return;
  }

  saveApiBtn.disabled = true;
  saveApiBtn.textContent = "Connecting...";
  apiFormError.classList.add("hidden");

  try {
    const genres = await TmdbClient.testAndLoadGenres(cred);
    state.tmdbCredential = cred;
    state.tmdbGenres = genres;
    state.genre = "All";
    state.mood = "All";
    state.showWatchlistOnly = false;
    localStorage.setItem(STORAGE_KEYS.tmdbKey, cred);
    closeApiModal();
    renderAll();
    await loadTmdbMovies(true);
  } catch (err) {
    apiFormError.textContent = err.message || "Could not connect to TMDB.";
    apiFormError.classList.remove("hidden");
  } finally {
    saveApiBtn.disabled = false;
    saveApiBtn.textContent = "Save & Load All Movies";
  }
});

disconnectApiBtn.addEventListener("click", () => {
  state.tmdbCredential = "";
  state.tmdbError = "";
  state.genre = "All";
  state.mood = "All";
  state.showWatchlistOnly = false;
  localStorage.removeItem(STORAGE_KEYS.tmdbKey);
  closeApiModal();
  renderAll();
});

// Initial Boot
(async function init() {
  renderAll();
  if (isLiveMode()) {
    try {
      state.tmdbGenres = await TmdbClient.testAndLoadGenres(state.tmdbCredential);
      renderFilterChips();
    } catch {
      // Keep default genre map if genre list fails temporarily
    }
    await loadTmdbMovies(true);
  }
})();

CineMatch — Movie Recommendation Mini Project

A lightweight, beginner-friendly movie recommendation website built with HTML, CSS, and Vanilla JavaScript.

It works in two modes:

Offline Built-In Mode (75 Movies) — Works out-of-the-box with zero setup using a curated catalog across Hollywood, Bollywood, Korean, and Anime hits.
Live TMDB API Mode (All Movies Worldwide) — Paste a free TMDB API key in the app (Connect All Movies (API)) to browse, search, and get recommendations across thousands of real movies with posters, cast, backdrops, and YouTube trailers.
Features
Content-Based Recommendation Engine (recommender.js):
Uses weighted Jaccard Similarity across genres (45%), moods (30%), story tags (20%), and director/era context (5%) in offline mode.
Uses live TMDB /movie/{id}/recommendations in API mode.
Search & Multi-Filter: Search by title, actor, director, or keyword; filter by mood or genre; sort by popularity, rating, release date, or title.
Pagination ("Load More Movies"): Browse smoothly through all built-in or TMDB catalog pages.
Watchlist & Likes Persistence: Saved in browser localStorage.
Project Structure
index.html — Layout, movie modal, and TMDB API setup modal
styles.css — Responsive dark cinema UI
movies.js — Curated offline dataset of 75 movies
recommender.js — Content-based similarity engine
tmdb.js — TMDB v3/v4 API client (supports both API Key & Bearer Read Access Token)
app.js — UI rendering, filtering, pagination, and state management
How to Run
Open index.html directly in any browser, or serve locally:
powershell
python -m http.server 8000
and open http://localhost:8000.
(Optional) To unlock the full global movie catalog:
Sign up free at themoviedb.org
Go to Settings → API → Create (Developer)
Click Connect All Movies (API) in the top bar and paste your API Key (v3) or Read Access Token.
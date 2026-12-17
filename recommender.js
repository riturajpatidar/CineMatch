/**
 * Content-Based Movie Recommendation Engine
 *
 * How it works:
 * 1. Computes Jaccard similarity (|A ∩ B| / |A ∪ B|) across genres, moods, and story tags.
 * 2. Combines those signals using weighted scoring:
 *    - Genres: 45%
 *    - Moods:  30%
 *    - Tags:   20%
 *    - Director / Era bonus: 5%
 * 3. Returns ranked recommendations along with human-readable match reasons.
 */

function jaccardSimilarity(listA = [], listB = []) {
  const setA = new Set(listA);
  const setB = new Set(listB);
  if (setA.size === 0 && setB.size === 0) return 0;

  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function getSharedItems(listA = [], listB = []) {
  const setB = new Set(listB);
  return listA.filter((item) => setB.has(item));
}

function calculateSimilarity(movieA, movieB) {
  const genreScore = jaccardSimilarity(movieA.genres, movieB.genres);
  const moodScore = jaccardSimilarity(movieA.moods, movieB.moods);
  const tagScore = jaccardSimilarity(movieA.tags, movieB.tags);

  let contextBonus = 0;
  if (movieA.director === movieB.director) {
    contextBonus += 0.6;
  }
  if (Math.abs(movieA.year - movieB.year) <= 6) {
    contextBonus += 0.4;
  }

  const rawScore =
    genreScore * 0.45 +
    moodScore * 0.30 +
    tagScore * 0.20 +
    contextBonus * 0.05;

  // Small quality tie-breaker so highly rated movies rank slightly higher on ties
  const ratingBoost = (movieB.rating / 10) * 0.04;
  const percentage = Math.min(99, Math.round((rawScore + ratingBoost) * 100));

  const sharedGenres = getSharedItems(movieA.genres, movieB.genres);
  const sharedMoods = getSharedItems(movieA.moods, movieB.moods);
  const sharedTags = getSharedItems(movieA.tags, movieB.tags);

  const reasons = [];
  if (sharedGenres.length) reasons.push(sharedGenres.slice(0, 2).join(", "));
  if (sharedMoods.length) reasons.push(sharedMoods[0]);
  if (!reasons.length && sharedTags.length) reasons.push(`#${sharedTags[0]}`);
  if (movieA.director === movieB.director) reasons.push(`Same director`);

  return {
    score: rawScore + ratingBoost,
    matchPercent: percentage,
    reasons
  };
}

function getSimilarMovies(targetMovie, allMovies, limit = 4) {
  return allMovies
    .filter((movie) => movie.id !== targetMovie.id)
    .map((movie) => {
      const sim = calculateSimilarity(targetMovie, movie);
      return {
        movie,
        matchPercent: sim.matchPercent,
        score: sim.score,
        reasonText: sim.reasons.join(" • ") || "Popular pick"
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function getPersonalizedRecommendations(likedIds, allMovies, limit = 6) {
  const likedSet = new Set(likedIds);
  const likedMovies = allMovies.filter((m) => likedSet.has(m.id));

  if (likedMovies.length === 0) return [];

  const candidates = allMovies.filter((m) => !likedSet.has(m.id));

  return candidates
    .map((candidate) => {
      let bestMatch = null;
      let totalScore = 0;

      for (const seed of likedMovies) {
        const sim = calculateSimilarity(seed, candidate);
        totalScore += sim.score;
        if (!bestMatch || sim.score > bestMatch.score) {
          bestMatch = { ...sim, seedTitle: seed.title };
        }
      }

      const avgScore = totalScore / likedMovies.length;
      return {
        movie: candidate,
        score: bestMatch.score * 0.7 + avgScore * 0.3,
        matchPercent: bestMatch.matchPercent,
        reasonText: `Because you liked ${bestMatch.seedTitle}${
          bestMatch.reasons.length ? " • " + bestMatch.reasons[0] : ""
        }`
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

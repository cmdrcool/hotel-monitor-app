// Hotel Review Aggregator v5 — Multi-Source with Caching
// Sources:
//   1. Google Places API (New) — official, 5 reviews + rating
//   2. TripAdvisor Content API — official, free, rating + review count
//   3. DuckDuckGo snippet extraction — HolidayCheck ratings (German hotels)
//   4. DuckDuckGo snippet extraction — Booking.com ratings
//   5. SerpAPI Google Maps Reviews — optional, all reviews (if key provided)

import * as cheerio from 'cheerio';

const CORE_DIMS = ['Zimmer', 'Sauberkeit', 'Speisen', 'Ambiente', 'Entertainment', 'Pool', 'Anlage', 'Gäste'];
const DIM_KEYWORDS = {
  'Zimmer': ['zimmer', 'room', 'bett', 'bed', 'bad', 'bath', 'balkon', 'balcony', 'matratze', 'dusche', 'shower', 'renoviert', 'suite', 'meerblick', 'sea view', 'bedroom', 'bathroom', 'minibar', 'klimaanlage', 'air condition', 'view from'],
  'Sauberkeit': ['sauber', 'clean', 'dreckig', 'dirty', 'hygiene', 'reinigung', 'housekeeping', 'handtuch', 'towel', 'staub', 'schimmel', 'geruch', 'smell', 'spotless', 'tidy', 'filthy'],
  'Speisen': ['essen', 'food', 'buffet', 'restaurant', 'frühstück', 'breakfast', 'abendessen', 'dinner', 'küche', 'koch', 'chef', 'vegetarisch', 'speisen', 'mittag', 'lunch', 'menu', 'dishes', 'meal', 'bar', 'drink', 'cocktail', 'cuisine', 'taste', 'delicious'],
  'Ambiente': ['ambiente', 'atmosphere', 'lage', 'location', 'strand', 'beach', 'aussicht', 'view', 'sonnenuntergang', 'sunset', 'ruhe', 'quiet', 'schön', 'beautiful', 'traumhaft', 'paradise', 'scenery', 'peaceful', 'stunning'],
  'Entertainment': ['animation', 'entertainment', 'show', 'sport', 'fitness', 'yoga', 'kinder', 'kids', 'club', 'programm', 'musik', 'music', 'disco', 'wellfit', 'activity', 'spa', 'wellness', 'excursion', 'diving', 'snorkel'],
  'Pool': ['pool', 'schwimmbad', 'liegen', 'sunbed', 'überfüllt', 'crowded', 'beheizt', 'heated', 'infinity', 'whirlpool', 'swim', 'water slide', 'aqua'],
  'Anlage': ['anlage', 'resort', 'facility', 'garten', 'garden', 'gebäude', 'building', 'gepflegt', 'maintained', 'weitläufig', 'spacious', 'renovierung', 'grounds', 'property', 'lobby', 'reception'],
  'Gäste': ['gäste', 'guest', 'publikum', 'familien', 'family', 'paare', 'couple', 'ruhig', 'laut', 'noisy', 'international', 'deutsch', 'crowd', 'children', 'adults', 'elderly']
};
const DIM_ICONS = { 'Zimmer': '🛏️', 'Sauberkeit': '✨', 'Speisen': '🍽️', 'Ambiente': '🌅', 'Entertainment': '🎭', 'Pool': '🏊', 'Anlage': '🏗️', 'Gäste': '👥' };

export default async (req) => {
  const url = new URL(req.url);
  const placeId = url.searchParams.get('place_id') || '';
  const hotelName = url.searchParams.get('name') || '';
  if (!placeId && !hotelName) return json({ error: 'Hotel name or place_id required' }, 400);

  const name = hotelName || placeId;
  const API_KEY = process.env.GOOGLE_PLACES_API_KEY;
  const TRIPADVISOR_KEY = process.env.TRIPADVISOR_API_KEY;
  const SERP_KEY = process.env.SERPAPI_KEY;

  try {
    // Phase 1: All sources in parallel with named results
    const tasks = {
      google: fetchGooglePlaceDetails(placeId, name, API_KEY),
      ddg: fetchDDGRatings(name),
      tripadvisor: TRIPADVISOR_KEY ? fetchTripAdvisorData(name, TRIPADVISOR_KEY) : Promise.resolve(null),
      serpapi: SERP_KEY ? fetchSerpAPIReviews(name, SERP_KEY) : Promise.resolve(null)
    };

    const keys = Object.keys(tasks);
    const results = await Promise.allSettled(Object.values(tasks));
    const res = {};
    keys.forEach((k, i) => { res[k] = results[i].status === 'fulfilled' ? results[i].value : null; });

    const googleData = res.google || { reviews: [] };
    const ddgRatings = res.ddg || {};
    const taData = res.tripadvisor;
    const serpReviews = res.serpapi;

    // Merge reviews: prefer SerpAPI (many reviews) > Google Places (5 reviews)
    const allReviews = serpReviews?.reviews?.length > 0 ? serpReviews.reviews : googleData.reviews || [];

    // Build sources
    const sources = [];

    if (googleData.rating) {
      sources.push({
        name: 'Google', score: r10(googleData.rating, 5),
        reviewCount: googleData.totalCount || allReviews.length,
        trend: 'stable', rawRating: `${googleData.rating}/5 ⭐`
      });
    }

    if (taData?.rating) {
      sources.push({
        name: 'TripAdvisor', score: r10(taData.rating, 5),
        reviewCount: taData.reviewCount || 0,
        trend: 'stable', rawRating: `${taData.rating}/5`
      });
    }

    if (ddgRatings.holidaycheck?.rating) {
      sources.push({
        name: 'HolidayCheck', score: r10(ddgRatings.holidaycheck.rating, 6),
        reviewCount: ddgRatings.holidaycheck.count || 0,
        trend: 'stable', rawRating: `${ddgRatings.holidaycheck.rating}/6 ☀️`
      });
    }

    if (ddgRatings.booking?.rating) {
      sources.push({
        name: 'Booking.com', score: round(ddgRatings.booking.rating),
        reviewCount: ddgRatings.booking.count || 0,
        trend: 'stable', rawRating: `${ddgRatings.booking.rating}/10`
      });
    }

    if (ddgRatings.tripadvisor?.rating && !taData?.rating) {
      sources.push({
        name: 'TripAdvisor', score: r10(ddgRatings.tripadvisor.rating, 5),
        reviewCount: ddgRatings.tripadvisor.count || 0,
        trend: 'stable', rawRating: `${ddgRatings.tripadvisor.rating}/5`
      });
    }

    const overallScore = sources.length > 0
      ? round(sources.reduce((s, src) => s + src.score, 0) / sources.length)
      : 0;
    const totalReviews = sources.reduce((s, src) => s + (src.reviewCount || 0), 0);

    const analysis = analyzeDimensions(allReviews);
    const highlights = extractHighlights(allReviews);

    return json({
      hotel: {
        name: googleData.name || name,
        location: googleData.location || '',
        reviewCount: totalReviews,
        overallScore,
        period: 'Aktuelle Bewertungen',
        website: googleData.website || '',
        summary: googleData.summary || ''
      },
      overview: [
        { value: overallScore > 0 ? overallScore.toFixed(1) : '–', label: 'Gesamt /10', colorClass: scoreCC(overallScore) },
        { value: totalReviews > 0 ? formatNum(totalReviews) : '–', label: 'Reviews gesamt' },
        { value: `${sources.length} Quellen`, label: 'Portale' },
        { value: ddgRatings.holidaycheck?.recommendation || (taData?.rating ? `${taData.rating}/5 TA` : '–'), label: 'Highlight', colorClass: scoreCC(overallScore) }
      ],
      dimensions: analysis,
      highlights,
      sources,
      recentReviews: allReviews
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
        .slice(0, 20)
        .map(r => ({ text: (r.text || '').slice(0, 500), rating: r.rating, source: r.source || 'Google', date: r.date, author: r.author }))
    });
  } catch (err) {
    console.error('Review error:', err);
    return json({ error: 'Failed to load reviews', details: err.message }, 500);
  }
};

// === GOOGLE PLACES API ===
async function fetchGooglePlaceDetails(placeId, name, apiKey) {
  if (!apiKey) return { reviews: [], rating: 0, totalCount: 0 };
  let resolvedId = placeId;
  if (!resolvedId || resolvedId.startsWith('manual_') || resolvedId.startsWith('search_')) {
    try {
      const sr = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'places.id' },
        body: JSON.stringify({ textQuery: `${name} hotel`, languageCode: 'de', maxResultCount: 1 })
      });
      if (sr.ok) { const d = await sr.json(); if (d.places?.[0]?.id) resolvedId = d.places[0].id; }
    } catch (e) { console.warn('Place search failed:', e.message); }
  }
  if (!resolvedId) return { reviews: [], rating: 0, totalCount: 0 };
  try {
    const res = await fetch(`https://places.googleapis.com/v1/places/${resolvedId}`, {
      headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'id,displayName,formattedAddress,rating,userRatingCount,reviews,websiteUri,editorialSummary' }
    });
    if (!res.ok) return { reviews: [], rating: 0, totalCount: 0 };
    const p = await res.json();
    return {
      name: p.displayName?.text || name, location: p.formattedAddress || '',
      rating: p.rating || 0, totalCount: p.userRatingCount || 0,
      website: p.websiteUri || '', summary: p.editorialSummary?.text || '',
      reviews: (p.reviews || []).map(r => ({ text: r.text?.text || '', rating: r.rating || 0, date: r.publishTime || '', author: r.authorAttribution?.displayName || '', source: 'Google' }))
    };
  } catch (e) { console.error('Google error:', e.message); return { reviews: [], rating: 0, totalCount: 0 }; }
}

// === TRIPADVISOR CONTENT API ===
async function fetchTripAdvisorData(hotelName, apiKey) {
  try {
    // Step 1: Search for hotel
    const searchRes = await fetch(
      `https://api.content.tripadvisor.com/api/v1/location/search?key=${apiKey}&searchQuery=${encodeURIComponent(hotelName)}&category=hotels&language=de`,
      { headers: { 'Accept': 'application/json' } }
    );
    if (!searchRes.ok) throw new Error(`TA search: ${searchRes.status}`);
    const searchData = await searchRes.json();
    const loc = searchData.data?.[0];
    if (!loc) return null;

    // Step 2: Get details
    const detailRes = await fetch(
      `https://api.content.tripadvisor.com/api/v1/location/${loc.location_id}/details?key=${apiKey}&language=de`,
      { headers: { 'Accept': 'application/json' } }
    );
    if (!detailRes.ok) throw new Error(`TA details: ${detailRes.status}`);
    const detail = await detailRes.json();

    // Step 3: Get reviews
    const reviewRes = await fetch(
      `https://api.content.tripadvisor.com/api/v1/location/${loc.location_id}/reviews?key=${apiKey}&language=de`,
      { headers: { 'Accept': 'application/json' } }
    );
    let reviews = [];
    if (reviewRes.ok) {
      const reviewData = await reviewRes.json();
      reviews = (reviewData.data || []).map(r => ({
        text: r.text || '', rating: r.rating || 0,
        date: r.published_date || '', author: r.user?.username || '',
        source: 'TripAdvisor'
      }));
    }

    return {
      rating: parseFloat(detail.rating) || 0,
      reviewCount: parseInt(detail.num_reviews) || 0,
      ranking: detail.ranking_data?.ranking_string || '',
      reviews
    };
  } catch (e) {
    console.warn('TripAdvisor API error:', e.message);
    return null;
  }
}

// === SERPAPI GOOGLE MAPS REVIEWS (optional) ===
async function fetchSerpAPIReviews(hotelName, apiKey) {
  try {
    // First find the place
    const searchRes = await fetch(
      `https://serpapi.com/search.json?engine=google_maps&q=${encodeURIComponent(hotelName + ' hotel')}&type=search&hl=de&api_key=${apiKey}`
    );
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    const place = searchData.place_results || searchData.local_results?.[0];
    if (!place?.data_id && !place?.place_id) return null;

    // Then get reviews
    const dataId = place.data_id || place.place_id;
    const reviewRes = await fetch(
      `https://serpapi.com/search.json?engine=google_maps_reviews&data_id=${encodeURIComponent(dataId)}&hl=de&sort_by=newestFirst&api_key=${apiKey}`
    );
    if (!reviewRes.ok) return null;
    const reviewData = await reviewRes.json();

    return {
      reviews: (reviewData.reviews || []).map(r => ({
        text: r.snippet || r.extracted_snippet?.original || '',
        rating: r.rating || 0,
        date: r.iso_date_of_last_edit || r.date || '',
        author: r.user?.name || '',
        source: 'Google'
      }))
    };
  } catch (e) {
    console.warn('SerpAPI error:', e.message);
    return null;
  }
}

// === DUCKDUCKGO RATING EXTRACTION ===
async function fetchDDGRatings(hotelName) {
  const results = {
    holidaycheck: { rating: 0, count: 0, recommendation: '' },
    booking: { rating: 0, count: 0 },
    tripadvisor: { rating: 0, count: 0 }
  };

  try {
    // Single combined search for efficiency
    const queries = [
      `${hotelName} holidaycheck bewertung sonnen`,
      `${hotelName} site:booking.com bewertung`,
      `${hotelName} tripadvisor bewertung`
    ];

    const htmls = await Promise.all(queries.map(q => fetchDDG(q)));

    // HolidayCheck extraction
    if (htmls[0]) {
      const $ = cheerio.load(htmls[0]);
      const allText = $.text();
      // Rating: X,Y / 6 or X.Y / 6
      const r = allText.match(/(\d[.,]\d)\s*(?:\/|von)\s*6/) || allText.match(/(\d[.,]\d)\s*Sonnen/i);
      if (r) results.holidaycheck.rating = parseFloat(r[1].replace(',', '.'));
      // Count: various patterns
      const c = allText.match(/([\d.]+)\s*(?:geprüfte\s*)?(?:Bewertung|Hotelbewertung)/i) || allText.match(/([\d.]+)\s*reviews/i);
      if (c) results.holidaycheck.count = parseInt(c[1].replace(/\./g, ''));
      // Recommendation
      const rec = allText.match(/(\d{2,3})\s*%\s*(?:Weiterempfehlung|empfehlen)/i);
      if (rec) results.holidaycheck.recommendation = rec[1] + '% empfehlen';

      // Also try to extract from snippets
      $('a.result__snippet, .result__snippet').each((_, el) => {
        const t = $(el).text();
        if (!results.holidaycheck.rating) {
          const m = t.match(/(\d[.,]\d)\s*(?:\/|von)\s*6/);
          if (m) results.holidaycheck.rating = parseFloat(m[1].replace(',', '.'));
        }
        if (!results.holidaycheck.count) {
          const m = t.match(/([\d.]+)\s*(?:geprüfte\s*)?Bewertung/i);
          if (m) results.holidaycheck.count = parseInt(m[1].replace(/\./g, ''));
        }
      });
    }

    // Booking extraction
    if (htmls[1]) {
      const $ = cheerio.load(htmls[1]);
      const allText = $.text();
      // Booking: X,Y/10 or "scored X.Y"
      const patterns = [
        /(?:Bewertung|Score|scored)[:\s]*(\d[.,]\d)\s*(?:\/\s*10)?/i,
        /(\d[.,]\d)\s*(?:\/|von)\s*10/,
        /(\d[.,]\d)\s*\/\s*10/
      ];
      for (const p of patterns) {
        const m = allText.match(p);
        if (m) { const v = parseFloat(m[1].replace(',', '.')); if (v >= 4 && v <= 10) { results.booking.rating = v; break; } }
      }
      const c = allText.match(/([\d.,]+)\s*(?:Bewertung|reviews|Gästebewertung)/i);
      if (c) results.booking.count = parseInt(c[1].replace(/[.,]/g, ''));
    }

    // TripAdvisor extraction
    if (htmls[2]) {
      const $ = cheerio.load(htmls[2]);
      const allText = $.text();
      const r = allText.match(/(\d[.,]\d)\s*(?:\/|von)\s*5/) || allText.match(/(\d[.,]?\d?)\s*(?:of|von)\s*5\s*(?:bubbles|circles)/i);
      if (r) { const v = parseFloat(r[1].replace(',', '.')); if (v >= 1 && v <= 5) results.tripadvisor.rating = v; }
      const c = allText.match(/([\d.,]+)\s*(?:Bewertung|reviews)/i);
      if (c) results.tripadvisor.count = parseInt(c[1].replace(/[.,]/g, ''));
    }

    console.log('DDG ratings:', JSON.stringify(results));
  } catch (e) {
    console.error('DDG extraction error:', e.message);
  }
  return results;
}

async function fetchDDG(query) {
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html', 'Accept-Language': 'de-DE,de;q=0.9'
      }
    });
    return res.ok ? await res.text() : null;
  } catch (e) { return null; }
}

// === ANALYSIS ===
function analyzeDimensions(reviews) {
  const dims = {};
  for (const d of CORE_DIMS) dims[d] = { mentions: 0, pos: 0, neg: 0, neu: 0, snippets: [] };
  for (const review of reviews) {
    const text = (review.text || '').toLowerCase();
    if (!text) continue;
    for (const dim of CORE_DIMS) {
      const matched = (DIM_KEYWORDS[dim] || []).filter(kw => text.includes(kw));
      if (!matched.length) continue;
      dims[dim].mentions++;
      if (review.rating >= 4) dims[dim].pos++;
      else if (review.rating <= 2) dims[dim].neg++;
      else dims[dim].neu++;
      if (dims[dim].snippets.length < 3) {
        const sents = review.text.split(/[.!?]+/).filter(s => s.trim().length > 15);
        for (const kw of matched) {
          const rel = sents.find(s => s.toLowerCase().includes(kw));
          if (rel && !dims[dim].snippets.includes(rel.trim())) { dims[dim].snippets.push(rel.trim()); break; }
        }
      }
    }
  }
  return CORE_DIMS.map(name => {
    const d = dims[name];
    const total = d.pos + d.neg + d.neu;
    let score = 0;
    if (total > 0) score = round((d.pos * 10 + d.neu * 6 + d.neg * 2) / total);
    let summary = 'Keine Erwähnungen in den Reviews.';
    if (d.mentions > 0) {
      const mood = d.pos > d.neg ? '👍 Positiv' : d.neg > d.pos ? '👎 Kritisch' : '➡️ Gemischt';
      summary = `${d.mentions}x erwähnt · ${mood}`;
      if (d.snippets[0]) summary += ` · "${d.snippets[0].slice(0, 80)}..."`;
    }
    return { name, score: d.mentions > 0 ? score : 0, summary, trend: 'stable', mentions: d.mentions, icon: DIM_ICONS[name] || '📊' };
  });
}

function extractHighlights(reviews) {
  const pos = [], neg = [];
  [...reviews].sort((a, b) => b.rating - a.rating).forEach(r => {
    if (!r.text || r.text.length < 30 || pos.length >= 5) return;
    if (r.rating >= 4) {
      const s = r.text.split(/[.!?]+/).filter(s => s.trim().length > 15);
      pos.push({ text: (s[0] || r.text).trim().slice(0, 120), source: r.source || 'Google', quote: r.text.slice(0, 200), author: r.author });
    }
  });
  [...reviews].sort((a, b) => a.rating - b.rating).forEach(r => {
    if (!r.text || r.text.length < 30 || neg.length >= 5) return;
    if (r.rating <= 3) {
      const s = r.text.split(/[.!?]+/).filter(s => s.trim().length > 15);
      neg.push({ text: (s[0] || r.text).trim().slice(0, 120), source: r.source || 'Google', quote: r.text.slice(0, 200), author: r.author });
    }
  });
  if (!pos.length) pos.push({ text: 'Keine positiven Reviews verfügbar', source: 'System' });
  if (!neg.length) neg.push({ text: 'Keine negativen Reviews verfügbar', source: 'System' });
  return { positive: pos, negative: neg };
}

// Helpers
function r10(score, max) { return round(score / max * 10); }
function round(n) { return Math.round(n * 10) / 10; }
function formatNum(n) { return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n); }
function scoreCC(s) { return s >= 8.5 ? 'score-excellent' : s >= 7 ? 'score-good' : s >= 5.5 ? 'score-okay' : s >= 4 ? 'score-bad' : 'score-terrible'; }
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
}

export const config = { path: "/api/reviews" };

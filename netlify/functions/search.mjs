// Hotel Search — Google Places API (New)

export default async (req) => {
  const url = new URL(req.url);
  const query = url.searchParams.get('q');

  if (!query) {
    return json({ error: 'Query parameter required' }, 400);
  }

  const API_KEY = process.env.GOOGLE_PLACES_API_KEY;

  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': API_KEY,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.types,places.photos'
      },
      body: JSON.stringify({
        textQuery: query,
        languageCode: 'de',
        maxResultCount: 10,
        includedType: 'hotel'
      })
    });

    if (!res.ok) {
      // Try without type filter
      const res2 = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': API_KEY,
          'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.types'
        },
        body: JSON.stringify({
          textQuery: `${query} hotel`,
          languageCode: 'de',
          maxResultCount: 10
        })
      });

      if (!res2.ok) throw new Error(`Google Places: ${res2.status}`);
      const data2 = await res2.json();
      return json({ results: mapPlaces(data2.places || []) });
    }

    const data = await res.json();
    return json({ results: mapPlaces(data.places || []) });
  } catch (err) {
    console.error('Search error:', err);
    // Fallback: return the query as manual entry
    return json({
      results: [{
        place_id: `manual_${Buffer.from(query).toString('base64url').slice(0, 20)}`,
        name: query,
        address: 'Direkt nach Reviews suchen →',
        rating: null,
        reviewCount: null
      }]
    });
  }
};

function mapPlaces(places) {
  return places.map(p => ({
    place_id: p.id,
    name: p.displayName?.text || 'Unknown',
    address: p.formattedAddress || '',
    rating: p.rating || null,
    reviewCount: p.userRatingCount || null
  }));
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
  });
}

export const config = { path: "/api/search" };

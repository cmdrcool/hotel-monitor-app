// Hotel Autocomplete — Google Places Autocomplete (New) API
// Returns suggestions as user types (min 3 chars)

export default async (req) => {
  const url = new URL(req.url);
  const input = url.searchParams.get('q') || '';

  if (input.length < 2) {
    return json({ suggestions: [] });
  }

  const API_KEY = process.env.GOOGLE_PLACES_API_KEY;

  try {
    const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': API_KEY,
      },
      body: JSON.stringify({
        input: input,
        includedPrimaryTypes: ['hotel', 'resort_hotel', 'lodging'],
        languageCode: 'de',
      })
    });

    if (!res.ok) {
      // Fallback: try text search instead
      const res2 = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': API_KEY,
          'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount'
        },
        body: JSON.stringify({
          textQuery: `${input} hotel`,
          languageCode: 'de',
          maxResultCount: 5,
          includedType: 'hotel'
        })
      });
      if (!res2.ok) return json({ suggestions: [] });
      const data2 = await res2.json();
      return json({
        suggestions: (data2.places || []).map(p => ({
          place_id: p.id,
          name: p.displayName?.text || input,
          address: p.formattedAddress || '',
          rating: p.rating || null,
          reviewCount: p.userRatingCount || null
        }))
      });
    }

    const data = await res.json();
    const suggestions = (data.suggestions || [])
      .filter(s => s.placePrediction)
      .slice(0, 6)
      .map(s => ({
        place_id: s.placePrediction.placeId,
        name: s.placePrediction.structuredFormat?.mainText?.text || s.placePrediction.text?.text || input,
        address: s.placePrediction.structuredFormat?.secondaryText?.text || '',
        // Highlight matched parts
        matched: s.placePrediction.structuredFormat?.mainText?.matches || []
      }));

    return json({ suggestions });
  } catch (err) {
    console.error('Autocomplete error:', err);
    return json({ suggestions: [] });
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300' // 5 min cache
    }
  });
}

export const config = { path: "/api/autocomplete" };

// Hotel Detail Page — loads reviews from multiple sources

(async function() {
  const params = new URLSearchParams(window.location.search);
  const placeId = params.get('id');
  const hotelName = params.get('name');

  if (!placeId && !hotelName) {
    showError('Kein Hotel ausgewählt', 'Bitte wähle ein Hotel über die Suche aus.');
    return;
  }

  document.title = `${hotelName || 'Hotel'} — Hotel Monitor`;

  // Show loading with progressive source indicators
  const sources = ['google', 'booking', 'tripadvisor', 'holidaycheck'];

  try {
    // Fetch all reviews
    updateProgress('google', 'loading');
    document.getElementById('loadingText').textContent = `Reviews für ${hotelName} werden gesammelt...`;

    const res = await fetch(`/api/reviews?place_id=${encodeURIComponent(placeId)}&name=${encodeURIComponent(hotelName || '')}`);

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();

    if (data.error) {
      showError('Fehler', data.error);
      return;
    }

    // Mark all sources as done
    sources.forEach(s => updateProgress(s, data.sources?.[s] ? 'done' : 'empty'));

    // Render
    document.getElementById('loading').style.display = 'none';
    document.getElementById('results').style.display = 'block';
    renderResults(data);

  } catch (err) {
    console.error(err);
    showError('Fehler beim Laden der Reviews', err.message);
  }
})();

function updateProgress(source, state) {
  const el = document.getElementById(`prog-${source}`);
  if (!el) return;
  el.className = `progress-source ${state}`;
}

function showError(title, text) {
  document.getElementById('loading').style.display = 'none';
  document.getElementById('errorTitle').textContent = title;
  document.getElementById('errorText').textContent = text;
  document.getElementById('error').style.display = 'block';
}

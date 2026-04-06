// Hotel Monitor — Render Functions

var dimensionIcons = {
  'Zimmer': '🛏️', 'Sauberkeit': '✨', 'Speisen': '🍽️', 'Ambiente': '🌅',
  'Entertainment': '🎭', 'Pool': '🏊', 'Anlage': '🏗️', 'Gäste': '👥',
  'Service': '🛎️', 'Strand': '🏖️', 'Lage': '📍', 'Preis-Leistung': '💰'
};

function scoreClass(score, max) {
  max = max || 10;
  var pct = score / max;
  if (pct >= 0.85) return 'score-excellent';
  if (pct >= 0.7) return 'score-good';
  if (pct >= 0.55) return 'score-okay';
  if (pct >= 0.4) return 'score-bad';
  return 'score-terrible';
}

function barColor(score, max) {
  max = max || 10;
  var pct = score / max;
  if (pct >= 0.85) return 'var(--green)';
  if (pct >= 0.7) return 'var(--blue)';
  if (pct >= 0.55) return 'var(--yellow)';
  if (pct >= 0.4) return 'var(--orange)';
  return 'var(--red)';
}

function trendIcon(trend) {
  if (trend === 'up') return '<span class="trend-up">↗ besser</span>';
  if (trend === 'down') return '<span class="trend-down">↘ schlechter</span>';
  return '<span class="trend-stable">→ stabil</span>';
}

function renderResults(data) {
  // Hotel Header
  document.getElementById('hotelHeader').innerHTML =
    '<div class="hotel-header-inner">' +
      '<div class="hotel-header-left">' +
        '<h2>' + data.hotel.name + '</h2>' +
        '<div class="meta">' + data.hotel.location + ' · ' + data.hotel.reviewCount + ' Reviews · ' + data.hotel.period + '</div>' +
        (data.hotel.summary ? '<div class="meta" style="margin-top:0.3rem">' + data.hotel.summary + '</div>' : '') +
      '</div>' +
      '<div class="hotel-header-right">' +
        '<div class="overall-score ' + scoreClass(data.hotel.overallScore) + '">' + (data.hotel.overallScore > 0 ? data.hotel.overallScore.toFixed(1) : '–') + '</div>' +
        '<div class="score-label">Gesamtbewertung / 10</div>' +
      '</div>' +
    '</div>';

  // Overview Cards
  var cards = data.overview || [];
  document.getElementById('overviewCards').innerHTML = cards.map(function(c) {
    return '<div class="overview-card">' +
      '<div class="card-value ' + (c.colorClass || '') + '">' + c.value + '</div>' +
      '<div class="card-label">' + c.label + '</div>' +
    '</div>';
  }).join('');

  // Dimensions
  document.getElementById('dimensionsGrid').innerHTML = data.dimensions.map(function(d) {
    var icon = d.icon || dimensionIcons[d.name] || '📊';
    return '<div class="dimension-card">' +
      '<div class="dimension-header">' +
        '<span class="dimension-name">' + icon + ' ' + d.name + '</span>' +
        '<span class="dimension-score ' + scoreClass(d.score) + '">' + (d.score > 0 ? d.score.toFixed(1) : '–') + '</span>' +
      '</div>' +
      '<div class="dimension-bar">' +
        '<div class="dimension-bar-fill" style="width:' + (d.score * 10) + '%;background:' + barColor(d.score) + '"></div>' +
      '</div>' +
      '<div class="dimension-summary">' + d.summary + '</div>' +
    '</div>';
  }).join('');

  // Review Highlights
  var pos = (data.highlights && data.highlights.positive) || [];
  var neg = (data.highlights && data.highlights.negative) || [];
  document.getElementById('reviewHighlights').innerHTML =
    '<h3>💬 Review-Highlights</h3>' +
    '<div class="highlight-columns">' +
      '<div class="highlight-col positive">' +
        '<h4>👍 Häufig gelobt</h4>' +
        pos.map(function(h) {
          return '<div class="highlight-item">' +
            h.text +
            '<span class="source-tag">' + h.source + '</span>' +
            (h.quote ? '<div class="quote">"' + h.quote + '"</div>' : '') +
          '</div>';
        }).join('') +
      '</div>' +
      '<div class="highlight-col negative">' +
        '<h4>👎 Häufig kritisiert</h4>' +
        neg.map(function(h) {
          return '<div class="highlight-item">' +
            h.text +
            '<span class="source-tag">' + h.source + '</span>' +
            (h.quote ? '<div class="quote">"' + h.quote + '"</div>' : '') +
          '</div>';
        }).join('') +
      '</div>' +
    '</div>';

  // Source Breakdown
  var sources = data.sources || [];
  document.getElementById('sourceBreakdown').innerHTML =
    '<h3>📊 Bewertung nach Quelle</h3>' +
    '<table class="source-table">' +
      '<thead><tr><th>Quelle</th><th>Score</th><th>Reviews</th><th>Trend</th></tr></thead>' +
      '<tbody>' +
        sources.map(function(s) {
          return '<tr>' +
            '<td>' + s.name + '</td>' +
            '<td class="' + scoreClass(s.score) + '">' + (s.score > 0 ? s.score.toFixed(1) : '–') + '</td>' +
            '<td>' + s.reviewCount + '</td>' +
            '<td>' + trendIcon(s.trend) + '</td>' +
          '</tr>';
        }).join('') +
      '</tbody>' +
    '</table>';

  // Recent Reviews
  var reviews = data.recentReviews || [];
  var el = document.getElementById('recentReviews');
  if (el && reviews.length > 0) {
    el.innerHTML =
      '<h3>📝 Aktuelle Reviews</h3>' +
      reviews.map(function(r) {
        return '<div class="review-item">' +
          '<div class="review-meta">' +
            (r.rating ? '<span class="review-rating ' + scoreClass(r.rating, 5) + '">' + r.rating + '/5</span>' : '') +
            '<span>' + r.source + '</span>' +
            (r.date ? '<span>' + new Date(r.date).toLocaleDateString('de-DE') + '</span>' : '') +
            (r.author ? '<span>' + r.author + '</span>' : '') +
          '</div>' +
          '<div class="review-text">' + r.text + '</div>' +
        '</div>';
      }).join('');
  }

  document.getElementById('results').style.display = 'block';
}

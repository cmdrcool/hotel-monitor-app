// Search Page Logic with Live Autocomplete

const searchInput = document.getElementById('hotelSearch');
const searchBtn = document.getElementById('searchBtn');
let debounceTimer = null;
let currentSuggestions = [];
let selectedIndex = -1;
let dropdownEl = null;

// Create dropdown element
function createDropdown() {
  dropdownEl = document.createElement('div');
  dropdownEl.className = 'autocomplete-dropdown';
  dropdownEl.style.display = 'none';
  searchInput.parentElement.style.position = 'relative';
  searchInput.parentElement.appendChild(dropdownEl);
}
createDropdown();

// Debounced autocomplete on input
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim();
  selectedIndex = -1;

  if (q.length < 3) {
    hideDropdown();
    return;
  }

  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => fetchSuggestions(q), 250);
});

// Keyboard navigation
searchInput.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (currentSuggestions.length > 0) {
      selectedIndex = Math.min(selectedIndex + 1, currentSuggestions.length - 1);
      highlightItem(selectedIndex);
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (currentSuggestions.length > 0) {
      selectedIndex = Math.max(selectedIndex - 1, 0);
      highlightItem(selectedIndex);
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (selectedIndex >= 0 && currentSuggestions[selectedIndex]) {
      selectSuggestion(currentSuggestions[selectedIndex]);
    } else {
      doSearch();
    }
  } else if (e.key === 'Escape') {
    hideDropdown();
  }
});

// Close dropdown on outside click
document.addEventListener('click', e => {
  if (!e.target.closest('.search-box')) {
    hideDropdown();
  }
});

async function fetchSuggestions(query) {
  try {
    const res = await fetch(`/api/autocomplete?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    currentSuggestions = data.suggestions || [];

    if (currentSuggestions.length === 0) {
      hideDropdown();
      return;
    }

    renderDropdown(currentSuggestions, query);
  } catch (err) {
    console.error('Autocomplete error:', err);
    hideDropdown();
  }
}

function renderDropdown(suggestions, query) {
  dropdownEl.innerHTML = suggestions.map((s, i) => {
    const name = highlightMatch(s.name, query);
    const rating = s.rating ? `<span class="ac-rating ${ratingClass(s.rating)}">★ ${s.rating}</span>` : '';
    const reviews = s.reviewCount ? `<span class="ac-reviews">${formatNum(s.reviewCount)}</span>` : '';
    return `
      <div class="ac-item ${i === selectedIndex ? 'ac-active' : ''}" data-index="${i}">
        <div class="ac-main">
          <span class="ac-name">${name}</span>
          <span class="ac-address">${s.address || ''}</span>
        </div>
        <div class="ac-meta">${rating}${reviews}</div>
      </div>
    `;
  }).join('');

  // Add click handlers
  dropdownEl.querySelectorAll('.ac-item').forEach(item => {
    item.addEventListener('mousedown', e => {
      e.preventDefault();
      const idx = parseInt(item.dataset.index);
      selectSuggestion(suggestions[idx]);
    });
    item.addEventListener('mouseenter', () => {
      selectedIndex = parseInt(item.dataset.index);
      highlightItem(selectedIndex);
    });
  });

  dropdownEl.style.display = 'block';
}

function highlightMatch(text, query) {
  const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return text.replace(regex, '<strong>$1</strong>');
}

function highlightItem(index) {
  dropdownEl.querySelectorAll('.ac-item').forEach((el, i) => {
    el.classList.toggle('ac-active', i === index);
  });
}

function selectSuggestion(suggestion) {
  hideDropdown();
  // Navigate directly to hotel detail page
  window.location.href = `/hotel.html?id=${encodeURIComponent(suggestion.place_id)}&name=${encodeURIComponent(suggestion.name)}`;
}

function hideDropdown() {
  if (dropdownEl) {
    dropdownEl.style.display = 'none';
  }
  currentSuggestions = [];
  selectedIndex = -1;
}

// Full search (Enter without selection or button click)
async function doSearch() {
  const query = searchInput.value.trim();
  if (!query) return;

  hideDropdown();
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('searchResults').style.display = 'none';
  document.getElementById('loading').style.display = 'block';
  document.getElementById('loadingText').textContent = 'Hotels werden gesucht...';

  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    renderSearchResults(data, query);
  } catch (err) {
    console.error(err);
    document.getElementById('searchResults').innerHTML = `
      <div class="search-error">
        <p>⚠️ Fehler bei der Suche. Bitte erneut versuchen.</p>
      </div>
    `;
    document.getElementById('searchResults').style.display = 'block';
  } finally {
    document.getElementById('loading').style.display = 'none';
  }
}

function renderSearchResults(data, query) {
  const container = document.getElementById('searchResults');

  if (!data.results || data.results.length === 0) {
    container.innerHTML = `
      <div class="no-results">
        <h3>Keine Hotels gefunden für "${query}"</h3>
        <p>Versuche einen anderen Suchbegriff oder den vollständigen Hotelnamen.</p>
      </div>
    `;
    container.style.display = 'block';
    return;
  }

  container.innerHTML = `
    <h3 class="results-title">${data.results.length} Hotel${data.results.length > 1 ? 's' : ''} gefunden</h3>
    <div class="hotel-cards">
      ${data.results.map(h => `
        <a href="/hotel.html?id=${encodeURIComponent(h.place_id)}&name=${encodeURIComponent(h.name)}" class="hotel-card">
          <div class="hotel-card-main">
            <h3>${h.name}</h3>
            <p class="hotel-card-address">${h.address || ''}</p>
          </div>
          <div class="hotel-card-meta">
            ${h.rating ? `<span class="hotel-card-rating ${ratingClass(h.rating)}">${h.rating}</span>` : ''}
            ${h.reviewCount ? `<span class="hotel-card-reviews">${h.reviewCount} Reviews</span>` : ''}
          </div>
          <div class="hotel-card-arrow">→</div>
        </a>
      `).join('')}
    </div>
  `;
  container.style.display = 'block';
}

function ratingClass(r) {
  if (r >= 4.5) return 'score-excellent';
  if (r >= 4.0) return 'score-good';
  if (r >= 3.5) return 'score-okay';
  if (r >= 3.0) return 'score-bad';
  return 'score-terrible';
}

function formatNum(n) {
  return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n);
}

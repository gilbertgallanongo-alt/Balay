import { photoMarkup } from './photos.js';
const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const peso = value => new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP', maximumFractionDigits: 2,
}).format(value);

export const CATALOG_PAGE_SIZE = 9;

export function paginate(rows, page = 1, pageSize = CATALOG_PAGE_SIZE) {
 const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
 const currentPage = Math.min(Math.max(1, page), pageCount);
 return {
   rows: rows.slice((currentPage - 1) * pageSize, currentPage * pageSize),
   currentPage,
   pageCount
 };
}

function cards(rows) {
  return `<div class="grid">${rows.map(row => `
    <article class="card listing-card">
      <div class="property-heading">${photoMarkup(row)}
        <span class="availability">${Number(row.available) ? `${escape(row.available)} ${Number(row.available) === 1 ? 'room' : 'rooms'} available` : 'Fully occupied'}</span></div>
      <div class="card-body"><h3>${escape(row.name)}</h3><p class="muted address">${escape(row.address)}</p>
        <div class="amenities">${String(row.amenities).split(',').filter(Boolean).map(item => `<span>${escape(item.trim())}</span>`).join('')}</div>
        <div class="card-bottom"><p class="price">${peso(row.price)}<small> / month</small></p>
        <a class="detail-link" href="#listing/${encodeURIComponent(row.id)}">View details <span aria-hidden="true">↗</span></a></div>
      </div>
    </article>`).join('')}</div>`;
}

const savedFilters = {};
export async function renderCatalog({ main, api, isCurrent, browse }) {
  main.innerHTML = `${browse ? '' : `
    <section class="hero">
      <div class="hero-copy"><p class="eyebrow">A NEW CHAPTER STARTS HERE</p>
        <h1>Your next home,<br><em>a little closer.</em></h1>
        <p class="hero-description">Find a boarding house that fits your life and your budget. Compare places, explore amenities, and make yourself at home.</p>
        <a class="button" href="#catalog">Explore boarding houses <span aria-hidden="true">→</span></a>
        <div class="hero-notes"><span>Browse freely</span><span>Compare monthly rent</span><span>Explore locations</span></div>
      </div>
      <div class="hero-art"><img src="assets/balay-logo.png" alt="Balay: a home, location pin and rent calendar" width="600" height="400"><p>Find your place. Feel at home.</p></div>
    </section>`}
    <section class="catalog-section" aria-labelledby="catalog">
      <div class="section-heading"><div><p class="eyebrow">EXPLORE YOUR OPTIONS</p><h2 id="catalog" tabindex="-1">Find a place for you</h2></div><p class="muted">Your space. Your budget. Your choice.</p></div>
      <form id="search" class="search-bar" role="search">
        <label>Where are you looking?<input name="search" type="search" maxlength="100" placeholder="House name or location"></label>
        <label>Monthly budget<input name="max" type="number" min="0.01" max="99999999.99" step="0.01" placeholder="Maximum rent (PHP)"></label>
        <label>Must-have amenity<input name="amenity" maxlength="100" placeholder="e.g. Wi-Fi, water"></label>
        <button type="submit">Search places</button>
      </form>
      <div class="results-heading"><p id="resultCount" role="status" aria-live="polite">Loading boarding houses…</p><button id="clearFilters" class="text-button" type="button">Clear filters</button></div>
      <section id="results" aria-label="Boarding house results" aria-live="polite" aria-busy="true"><div class="empty-state"><p>Finding places for you…</p></div></section>
    </section>
    <section class="how-it-works" aria-labelledby="howTitle"><div><p class="eyebrow">MAKE YOURSELF AT HOME</p><h2 id="howTitle">A simpler way to find your place.</h2></div><article><span>01</span><h3>Explore</h3><p>Search by location, monthly budget and the amenities you need.</p></article><article><span>02</span><h3>Compare</h3><p>Check room availability, property details and location before deciding.</p></article><article><span>03</span><h3>Connect</h3><p>Sign in to send an inquiry to the landlord when you find a place you like.</p></article></section>`;

  const form = main.querySelector('#search');
  for(const [key,value] of Object.entries(savedFilters))if(form.elements[key])form.elements[key].value=value;
  const results = main.querySelector('#results');
  const count = main.querySelector('#resultCount');
  let catalogRows = [];
  let currentPage = 1;
  let requestVersion = 0;
  function renderPage({ scroll = false } = {}) {
    const page = paginate(catalogRows, currentPage);
    currentPage = page.currentPage;
    results.innerHTML = page.rows.length
      ? `${cards(page.rows)}${pagination(page)}`
      : '<div class="empty-state"><span aria-hidden="true">⌂</span><h3>No places found yet</h3><p>Try another location, a higher budget, or fewer filters.</p></div>';
    results.querySelectorAll('[data-page]').forEach(button => {
      button.onclick = () => {
        currentPage = Number(button.dataset.page);
        renderPage({ scroll: true });
      };
    });
    if (scroll) {
      results.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    }
  }
  function pagination({ currentPage, pageCount }) {
    if (pageCount <= 1) return '';
    const buttons = Array.from({ length: pageCount }, (_, index) => {
      const page = index + 1;
      return `<button type="button" data-page="${page}" ${page === currentPage ? 'aria-current="page"' : ''} aria-label="Page ${page}" ${page === currentPage ? 'disabled' : ''}>${page}</button>`;
    }).join('');
    return `<nav class="pagination" aria-label="Catalog pages">
      <button type="button" data-page="${Math.max(1, currentPage - 1)}" aria-label="Previous page" ${currentPage === 1 ? 'disabled' : ''}><span aria-hidden="true">←</span><span class="pagination-label">Previous</span></button>
      <div class="pagination-pages">${buttons}</div>
      <button type="button" data-page="${Math.min(pageCount, currentPage + 1)}" aria-label="Next page" ${currentPage === pageCount ? 'disabled' : ''}><span class="pagination-label">Next</span><span aria-hidden="true">→</span></button>
    </nav>`;
  }
  async function load() {
    const request = ++requestVersion;
    results.setAttribute('aria-busy', 'true');
    count.textContent = 'Loading boarding houses…';
    const params = new URLSearchParams(new FormData(form));Object.assign(savedFilters,Object.fromEntries(params));
    try {
      const rows = await api('/listings?' + params);
      if (!isCurrent() || request !== requestVersion) return;
      catalogRows = rows;
      currentPage = 1;
      count.textContent = `${rows.length} ${rows.length === 1 ? 'place' : 'places'} to explore`;
      renderPage();
    } catch {
      if (!isCurrent() || request !== requestVersion) return;
      count.textContent = 'Listings are currently unavailable';
      results.innerHTML = '<div class="empty-state"><span aria-hidden="true">⌂</span><h3>We couldn’t load the places right now.</h3><p>Please try again in a moment.</p><button id="retryCatalog" type="button" class="secondary">Try again</button></div>';
      results.querySelector('#retryCatalog').onclick = load;
    } finally {
      if (isCurrent() && request === requestVersion) results.setAttribute('aria-busy', 'false');
    }
  }
  form.addEventListener('submit', event => { event.preventDefault(); load(); });
  main.querySelector('#clearFilters').onclick = () => { form.reset(); load(); };
  main.querySelector('.hero .button')?.addEventListener('click', event => {
    event.preventDefault();
    const heading = main.querySelector('#catalog');
    heading.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    heading.focus({ preventScroll: true });
  });
  await load();
}

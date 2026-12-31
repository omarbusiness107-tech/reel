import {createRating} from "./rating.js";
import {instruments} from "./instruments.js";
import {symbols} from "./symbols.js";
import {optics} from "./optics.js";

const designers = {...instruments, ...symbols, ...optics};
const designs = [
  ["V01", "Signal Ring", "Circular score", "A traffic-light scale fills toward the score, with a progress ring as the focal point.", "signal"],
  ["V02", "Slate Ring", "Refined circle", "A quiet ring and a slate-toned scale put the rating description first.", "slate"],
  ["V03", "Spectrum Slider", "Drag to score", "Scrub a color track that snaps to whole numbers and keeps the score above your thumb.", "spectrum"],
  ["V04", "Index Dial", "Rotary input", "Sweep around the rim or tap one of ten indexed positions.", "dial"],
  ["V05", "Score Equalizer", "Rising bars", "Ten rising bars turn score selection into a stepped visual rhythm.", "equalizer"],
  ["V06", "The Verdict", "Editorial score", "An oversized numeral and a fine slider give the score the weight of a review headline.", "editorial"],
  ["V07", "Half Stars", "Five-star scale", "Five stars split into halves. Every half-star equals one point on Reel’s ten-point scale.", "half-stars"],
  ["V08", "Ten Stars", "Ten-star scale", "A star for every point, with the exact score set in large type.", "ten-stars"],
  ["V09", "Numeric Rail", "Direct selection", "One lightweight rail of numbers, with a marker that moves to the selected value.", "numeric"],
  ["V10", "Filmstrip", "Film frames", "Pick a numbered frame on a strip of film to develop a score.", "filmstrip"],
  ["V11", "Needle Gauge", "Semicircular scale", "Choose a point on the arc and watch a needle settle into position.", "gauge"],
  ["V12", "Magnetic Scale", "Hover to preview", "Numbers lift toward your pointer while the tap targets stay in place.", "magnetic"],
  ["V13", "Monochrome", "Black and white", "A stark numeral and a marked ruler make type and spacing carry the score.", "mono"],
  ["V14", "Frosted Glass", "Layered scale", "A translucent inset and a raised selection marker give a direct numeric scale depth.", "glass"],
  ["V15", "Aperture", "Optical iris", "Select an exposure step and watch a mechanical iris open with the score.", "aperture"],
].map(([id, name, kind, description, theme]) => ({id, name, kind, description, theme, build: designers[id]}));

const icons = {
  heart: '<path d="M20.8 8.8c0 4.1-8.8 9.4-8.8 9.4S3.2 12.9 3.2 8.8a4.4 4.4 0 0 1 8.8-.2 4.4 4.4 0 0 1 8.8.2Z"/>',
  compare: '<rect x="3" y="5" width="7" height="14" rx="1.4"/><rect x="14" y="5" width="7" height="14" rx="1.4"/>',
  expand: '<path d="M14 4h6v6m0-6-6 6M10 20H4v-6m0 6 6-6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const find = (id) => document.getElementById(id);
const storageKey = "reel.ratingDesignLab.v1";

function readPreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    const isDesign = (id) => Object.hasOwn(designers, id);
    return {
      favorites: new Set(Array.isArray(stored?.favorites) ? stored.favorites.filter(isDesign) : []),
      preferred: isDesign(stored?.preferred) ? stored.preferred : null,
    };
  } catch {
    return {favorites: new Set(), preferred: null};
  }
}

const preferences = readPreferences();
const compare = new Set();
const ratings = new Map();
const gallery = new Map();
const dialog = find("preview-dialog");
const previewContent = find("preview-content");
let previewInstances = [];
let previewIds = [];
let previewOpener;
let mode = "shared";
let sharedValue = 8;
let lastValue = 8;
let device = "desktop";
let filter = "all";
let view = "component";
let toastTimer;

function announce(message) {
  const active = dialog.open ? "preview-status" : "lab-status";
  find(dialog.open ? "lab-status" : "preview-status").classList.remove("visible");
  const status = find(active);
  status.textContent = message;
  status.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => status.classList.remove("visible"), 3600);
}

function savePreferences(message) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      favorites: [...preferences.favorites],
      preferred: preferences.preferred,
    }));
    announce(message);
  } catch {
    announce(`${message} Browser storage is unavailable for this session.`);
  }
}

function getValue(id) {
  return mode === "shared" ? sharedValue : ratings.get(id);
}

function redrawRatings({resetPreview = false} = {}) {
  for (const {rating} of [...gallery.values(), ...previewInstances]) {
    if (resetPreview) rating.resetPreview();
    else rating.update();
  }
}

function mountRating(design) {
  return createRating(design, {
    getValue: () => getValue(design.id),
    onChange(value) {
      lastValue = value;
      if (mode === "shared") sharedValue = value;
      else ratings.set(design.id, value);
      redrawRatings();
    },
  });
}

function syncCards() {
  for (const [id, {card, favoriteButton, compareButton, preferred}] of gallery) {
    const favorite = preferences.favorites.has(id);
    card.hidden = filter === "favorites" && !favorite;
    favoriteButton.setAttribute("aria-pressed", String(favorite));
    compareButton.setAttribute("aria-pressed", String(compare.has(id)));
    favoriteButton.title = favorite ? "Remove from favorites" : "Favorite";
    compareButton.title = compare.has(id) ? "Remove from comparison" : "Add to comparison";
    preferred.hidden = preferences.preferred !== id;
  }
  find("compare-count").textContent = `${compare.size}/2`;
  find("open-compare").disabled = compare.size !== 2;
  find("favorites-count").textContent = preferences.favorites.size || "";
  find("collection-count").textContent = filter === "all"
    ? `${designs.length} interactive concepts`
    : `${preferences.favorites.size} / ${designs.length} shortlisted`;
  find("empty-gallery").hidden = filter !== "favorites" || preferences.favorites.size > 0;
  const selected = designs.find(({id}) => id === preferences.preferred);
  const preference = find("preference");
  preference.hidden = !selected;
  if (selected) {
    preference.innerHTML = `${icon("check")} <span>Preferred design <strong>${selected.id} · ${selected.name}</strong></span>`;
  }
}

function toggleCompare(design) {
  if (compare.has(design.id)) {
    compare.delete(design.id);
    announce(`${design.name} removed from comparison.`);
  } else if (compare.size === 2) {
    announce("Remove a design from the comparison to add another.");
  } else {
    compare.add(design.id);
    announce(`${design.name} added to comparison.`);
  }
  syncCards();
}

function buildCard(design) {
  const card = document.createElement("article");
  card.className = "design-card";
  card.dataset.design = design.id;
  card.setAttribute("aria-labelledby", `title-${design.id}`);
  card.innerHTML = `
    <header class="card-head">
      <div class="card-index"><span>${design.id}</span><span>${design.kind}</span></div>
      <div class="card-actions">
        <button class="icon-control favorite-action" type="button" aria-pressed="false"
          aria-label="Favorite ${design.name}" title="Favorite">${icon("heart")}</button>
        <button class="icon-control compare-action" type="button" aria-pressed="false"
          aria-label="Compare ${design.name}" title="Add to comparison">${icon("compare")}</button>
        <button class="icon-control expand-action" type="button" aria-haspopup="dialog"
          aria-label="Expand ${design.name}" title="Expand preview">${icon("expand")}</button>
      </div>
    </header>
    <div class="card-demo rating-stage" data-stage="${design.theme}"></div>
    <div class="card-caption">
      <h3 id="title-${design.id}">${design.name}</h3>
      <span class="preferred-chip" hidden>${icon("check")} Preferred</span>
      <p>${design.description}</p>
    </div>`;
  const rating = mountRating(design);
  card.querySelector(".card-demo").append(rating.element);
  const favoriteButton = card.querySelector(".favorite-action");
  const compareButton = card.querySelector(".compare-action");
  const expandButton = card.querySelector(".expand-action");
  favoriteButton.addEventListener("click", () => {
    const added = !preferences.favorites.delete(design.id);
    if (added) preferences.favorites.add(design.id);
    savePreferences(added ? `${design.name} added to favorites.` : `${design.name} removed from favorites.`);
    syncCards();
    if (card.hidden) document.querySelector('[data-filter="favorites"]').focus();
  });
  compareButton.addEventListener("click", () => toggleCompare(design));
  expandButton.addEventListener("click", () => openPreview([design.id], expandButton));
  gallery.set(design.id, {card, favoriteButton, compareButton, preferred: card.querySelector(".preferred-chip"), rating});
  return card;
}

function contextMarkup(design) {
  return `
    <section class="mock-detail" aria-label="Mock Reel movie details">
      <div class="mock-head"><strong>Details</strong><span>Movie preview</span></div>
      <div class="mock-banner"></div>
      <div class="mock-title">
        <img src="../../assets/posters/harry-potter/03-prisoner-of-azkaban.jpg" alt="" width="120" height="180">
        <div>
          <h3>Harry Potter and the Prisoner of Azkaban</h3>
          <p>Movie · 2004 · Fantasy, Adventure · 2h 22m</p>
        </div>
      </div>
      <div class="mock-body">
        <div class="mock-field"><span>Status</span><span class="mock-status">✓ Finished</span></div>
        <div class="mock-field">
          <span>Your rating</span>
          <div class="rating-stage preview-stage" data-stage="${design.theme}"></div>
        </div>
        <div class="mock-field"><span>Summary</span><p>In his third year at Hogwarts, Harry learns that an escaped prisoner has a connection to his family’s past.</p></div>
      </div>
    </section>`;
}

function updatePickButtons() {
  for (const button of previewContent.querySelectorAll("[data-pick]")) {
    const preferred = button.dataset.pick === preferences.preferred;
    button.innerHTML = preferred ? `${icon("check")} Preferred design` : "Set as preferred";
    button.classList.toggle("primary", !preferred);
    button.setAttribute("aria-pressed", String(preferred));
  }
}

function drawPreview() {
  const comparing = previewIds.length === 2;
  const fragment = document.createDocumentFragment();
  previewInstances = previewIds.map((id) => {
    const design = designs.find((entry) => entry.id === id);
    const panel = document.createElement("article");
    panel.className = "preview-panel";
    panel.dataset.previewDesign = id;
    panel.innerHTML = `
      ${comparing ? `<div class="preview-design-title"><span>${id}</span><h3>${design.name}</h3></div>` : ""}
      ${view === "details" ? contextMarkup(design) : `<div class="rating-stage preview-stage" data-stage="${design.theme}"></div>`}
      <div class="preview-caption">
        <p>${design.description}</p>
        <button class="control primary" type="button" data-pick="${id}"></button>
      </div>`;
    const rating = mountRating(design);
    panel.querySelector(".rating-stage").append(rating.element);
    panel.querySelector("[data-pick]").addEventListener("click", () => {
      if (preferences.preferred === id) return;
      preferences.preferred = id;
      savePreferences(`${id} · ${design.name} saved as your preferred design.`);
      syncCards();
      updatePickButtons();
    });
    fragment.append(panel);
    return {rating};
  });
  previewContent.replaceChildren(fragment);
  updatePickButtons();
}

function openPreview(ids, opener) {
  const comparing = ids.length === 2;
  const design = designs.find(({id}) => id === ids[0]);
  previewIds = ids;
  previewOpener = opener;
  find("preview-kicker").textContent = comparing ? "Side by side" : `${design.id} · ${design.kind}`;
  find("preview-title").textContent = comparing ? "Compare designs" : design.name;
  dialog.classList.toggle("comparing", comparing);
  drawPreview();
  dialog.showModal();
}

for (const design of designs) find("design-grid").append(buildCard(design));
syncCards();

function syncControls(attribute, selected) {
  for (const button of document.querySelectorAll(`[data-${attribute}]`)) {
    button.setAttribute("aria-pressed", String(button.dataset[attribute] === selected));
  }
}

for (const button of document.querySelectorAll("[data-filter]")) {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    syncControls("filter", filter);
    syncCards();
  });
}

for (const button of document.querySelectorAll("[data-mode]")) {
  button.addEventListener("click", () => {
    if (mode === button.dataset.mode) return;
    mode = button.dataset.mode;
    if (mode === "shared") sharedValue = lastValue;
    else if (!ratings.size) designs.forEach(({id}) => ratings.set(id, sharedValue));
    syncControls("mode", mode);
    redrawRatings({resetPreview: true});
  });
}

for (const button of document.querySelectorAll("[data-device]")) {
  button.addEventListener("click", () => {
    device = button.dataset.device;
    document.body.classList.toggle("mobile-preview", device === "mobile");
    syncControls("device", device);
  });
}

for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => {
    if (view === button.dataset.view) return;
    view = button.dataset.view;
    syncControls("view", view);
    drawPreview();
  });
}

find("reset-ratings").addEventListener("click", () => {
  sharedValue = lastValue = 0;
  designs.forEach(({id}) => ratings.set(id, 0));
  redrawRatings({resetPreview: true});
  announce("All preview ratings cleared.");
});
find("open-compare").addEventListener("click", (event) => openPreview([...compare], event.currentTarget));
find("close-preview").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => {
  previewInstances = [];
  previewContent.replaceChildren();
  find("preview-status").classList.remove("visible");
  previewOpener?.focus();
});

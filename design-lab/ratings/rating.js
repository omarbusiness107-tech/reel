// Score vocabulary matches ratingMeta in Reel's web title details.
const labels = [
  "Unrated", "Terrible", "Very poor", "Poor", "Below average", "Average",
  "Fair", "Good", "Very good", "Excellent", "Exceptional",
];

const values = Array.from({length: 10}, (_, index) => index + 1);
const scoreLabel = (value) => labels[value];
const scoreText = (value) => value ? String(value) : "—";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const scoreAnimations = new WeakMap();

function animateScore(element, value) {
  const next = scoreText(value);
  if (element.textContent === next) return;
  const hasPreviousScore = Boolean(element.textContent);
  element.textContent = next;
  if (!hasPreviousScore || reducedMotion.matches) return;
  scoreAnimations.get(element)?.cancel();
  scoreAnimations.set(element, element.animate(
    [{opacity: 0.55, transform: "translateY(4px)"}, {opacity: 1, transform: "translateY(0)"}],
    {duration: 180, easing: "cubic-bezier(.19,1,.22,1)"},
  ));
}

export function createRating(design, {getValue, onChange}) {
  const element = document.createElement("div");
  element.className = "rating-component";
  element.innerHTML = `
    <div class="rating-visual"></div>
    <div class="rating-footer">
      <p><strong class="rating-footer-value"></strong><span class="rating-footer-label"></span></p>
      <button class="clear-rating" type="button" title="Clear rating">Clear</button>
    </div>`;

  const root = element.querySelector(".rating-visual");
  const footerValue = element.querySelector(".rating-footer-value");
  const footerLabel = element.querySelector(".rating-footer-label");
  const clear = element.querySelector(".clear-rating");
  let hover = null;
  let radios = [];

  function choose(value) {
    if (!Number.isInteger(value) || value < 0 || value > 10) return;
    hover = null;
    onChange(value);
  }

  function choices(group, {markup = scoreText, label = "Rating"} = {}) {
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", label);
    radios = values.map((value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "radio");
      button.setAttribute("aria-label", `Rate ${value} out of 10, ${scoreLabel(value)}`);
      button.dataset.score = value;
      button.innerHTML = markup(value);
      button.addEventListener("click", () => choose(value));
      button.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "mouse") return;
        hover = value;
        update();
      });
      group.append(button);
      return button;
    });
    group.addEventListener("pointerleave", () => {
      if (hover === null) return;
      hover = null;
      update();
    });
    group.addEventListener("keydown", (event) => {
      const index = radios.indexOf(event.target);
      if (index === -1) return;
      const step = {ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1}[event.key];
      const next = event.key === "Home" ? 0
        : event.key === "End" ? 9
        : step ? (index + step + values.length) % values.length
        : null;
      if (next === null) return;
      event.preventDefault();
      choose(values[next]);
      radios[next].focus();
    });
    return radios;
  }

  function bindRange(input) {
    input.addEventListener("input", () => choose(input.valueAsNumber));
  }

  const paint = design.build({root, values, choices, bindRange, scoreLabel, scoreText, animateScore, choose});

  function update() {
    const value = getValue();
    const visible = hover ?? value;
    const preview = hover !== null && hover !== value;
    element.dataset.rating = value;
    root.dataset.preview = preview;
    radios.forEach((button, index) => {
      const score = values[index];
      button.setAttribute("aria-checked", String(score === value));
      button.tabIndex = score === (value || 1) ? 0 : -1;
      button.dataset.active = score <= visible;
      button.dataset.current = score === visible;
    });
    footerValue.textContent = visible ? `${visible}/10` : "Unrated";
    footerLabel.textContent = visible ? scoreLabel(visible) : "";
    clear.setAttribute("aria-disabled", String(!value));
    paint({value, visible, preview});
  }

  clear.addEventListener("click", () => {
    if (getValue()) choose(0);
  });
  update();
  return {element, update, resetPreview() { hover = null; update(); }};
}

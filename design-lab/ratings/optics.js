function gauge(ui) {
  const {root, choices, animateScore} = ui;
  root.classList.add("gauge-visual");
  root.innerHTML = `
    <div class="gauge-face">
      <svg class="gauge-meter" viewBox="0 0 260 150" aria-hidden="true">
        <path class="gauge-track" d="M 53 113 A 77 77 0 0 1 207 113"/>
        <path class="gauge-fill" d="M 53 113 A 77 77 0 0 1 207 113" pathLength="100"/>
        <g class="gauge-needle"><path d="M 124 112 L 130 51 L 136 112 Z"/></g>
        <circle cx="130" cy="113" r="7" class="gauge-pin"/>
      </svg>
      <div class="gauge-steps"></div>
      <div class="gauge-readout"><strong></strong><span>/ 10</span></div>
    </div>`;
  const buttons = choices(root.querySelector(".gauge-steps"));
  buttons.forEach((button, index) => {
    const angle = Math.PI * (0.96 - index * 0.92 / 9);
    button.style.left = `${(130 + 102 * Math.cos(angle)) / 2.6}%`;
    button.style.top = `${(113 - 102 * Math.sin(angle)) / 1.5}%`;
  });
  const score = root.querySelector(".gauge-readout strong");
  return ({visible}) => {
    root.style.setProperty("--gauge-progress", visible ? 4 + (visible - 1) * 92 / 9 : 0);
    root.style.setProperty("--gauge-rotation", `${visible ? -83 + (visible - 1) * 166 / 9 : -90}deg`);
    animateScore(score, visible);
  };
}

function magnetic(ui) {
  const {root, choices, animateScore, scoreLabel} = ui;
  root.classList.add("magnetic-visual");
  root.innerHTML = '<div class="magnetic-readout"><strong></strong><span></span></div><div class="magnetic-steps"></div>';
  const group = root.querySelector(".magnetic-steps");
  const buttons = choices(group, {markup: (value) => `<span>${value}</span>`});
  const score = root.querySelector("strong");
  const label = root.querySelector(".magnetic-readout span");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  group.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || motion.matches) return;
    const {left, width} = group.getBoundingClientRect();
    const step = width / buttons.length;
    const position = (event.clientX - left) / step - 0.5;
    buttons.forEach((button, index) => {
      const distance = index - position;
      const influence = Math.exp(-distance * distance / 1.5);
      button.style.setProperty("--lift", `${-8 * influence}px`);
      button.style.setProperty("--shift", `${4 * distance * influence}px`);
      button.style.setProperty("--zoom", 1 + influence * 0.3);
    });
  });
  group.addEventListener("pointerleave", () => {
    buttons.forEach((button) => button.removeAttribute("style"));
  });
  return ({visible}) => {
    animateScore(score, visible);
    label.textContent = scoreLabel(visible);
  };
}

function monochrome(ui) {
  const {root, choices, animateScore} = ui;
  root.classList.add("monochrome-visual");
  root.innerHTML = `
    <div class="monochrome-readout"><strong></strong><span>/ 10</span></div>
    <div class="monochrome-steps"></div>`;
  choices(root.querySelector(".monochrome-steps"), {markup: (value) => `<i></i><span>${value}</span>`});
  const score = root.querySelector("strong");
  return ({visible}) => animateScore(score, visible);
}

function glass(ui) {
  const {root, choices, animateScore, scoreLabel} = ui;
  root.classList.add("glass-visual");
  root.innerHTML = `
    <div class="glass-panel">
      <div class="glass-readout"><div><strong></strong><small>/ 10</small></div><span></span></div>
      <div class="glass-steps"></div>
    </div>`;
  choices(root.querySelector(".glass-steps"), {markup: (value) => `<span>${value}</span>`});
  const score = root.querySelector("strong");
  const label = root.querySelector(".glass-readout > span");
  return ({visible}) => {
    animateScore(score, visible);
    label.textContent = scoreLabel(visible);
  };
}

function aperture(ui) {
  const {root, choices, animateScore, choose} = ui;
  const blades = Array.from({length: 8}, (_, index) => `
    <div class="aperture-blade-slot" style="--blade-angle:${index * 45}deg"><i></i></div>`).join("");
  root.classList.add("aperture-visual");
  root.innerHTML = `
    <div class="aperture-lens" aria-hidden="true">
      <div class="aperture-iris">${blades}</div>
      <strong class="aperture-score"></strong>
    </div>
    <div class="aperture-controls">
      <p>Drag the iris or tap a step</p>
      <div class="aperture-steps"></div>
    </div>`;
  choices(root.querySelector(".aperture-steps"));
  const lens = root.querySelector(".aperture-lens");
  const score = root.querySelector(".aperture-score");
  let committed = 0;
  let pull;
  lens.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    pull = {id: event.pointerId, y: event.clientY, start: committed || 1};
    lens.setPointerCapture(event.pointerId);
  });
  lens.addEventListener("pointermove", (event) => {
    if (pull?.id !== event.pointerId) return;
    const steps = Math.round((pull.y - event.clientY) / 8);
    if (!steps && !committed) return;
    const next = Math.max(1, Math.min(10, pull.start + steps));
    if (next !== committed) choose(next);
  });
  lens.addEventListener("lostpointercapture", () => { pull = undefined; });
  return ({value, visible}) => {
    committed = value;
    root.style.setProperty("--aperture-open", visible / 10);
    animateScore(score, visible);
  };
}

export const optics = {
  V11: gauge,
  V12: magnetic,
  V13: monochrome,
  V14: glass,
  V15: aperture,
};

const scaleColors = [
  '#fc777c', '#ff8976', '#ff9a6b', '#ffad6b', '#ffbd6b',
  '#f4d76b', '#d9e278', '#bce883', '#9be29d', '#81e1ae',
];

function scoreRing(ui, refined) {
  const { root, choices, scoreLabel, animateScore } = ui;
  root.classList.add('score-ring', refined ? 'score-ring--slate' : 'score-ring--signal');
  root.innerHTML = `
    <div class="score-ring__head" aria-hidden="true">
      <div class="score-ring__copy">
        <span class="score-ring__caption">Your rating</span>
        <strong class="score-ring__label"></strong>
      </div>
      <div class="score-ring__face">
        <svg viewBox="0 0 116 116" focusable="false">
          ${refined ? '<circle class="score-ring__ticks" cx="58" cy="58" r="56" />' : ''}
          <circle class="score-ring__track" cx="58" cy="58" r="48" />
          <circle class="score-ring__progress" cx="58" cy="58" r="48" pathLength="100" />
        </svg>
        <div class="score-ring__face-text">
          <strong class="score-ring__score"></strong>
          <small>${refined ? '/ 10' : 'OUT OF 10'}</small>
        </div>
      </div>
    </div>
    <div class="score-ring__scale"></div>
  `;
  const ring = root.querySelector('.score-ring__progress');
  const label = root.querySelector('.score-ring__label');
  const score = root.querySelector('.score-ring__score');
  const buttons = choices(root.querySelector('.score-ring__scale'), {
    markup: (number) => `<span>${number}</span>`,
  });
  if (!refined) {
    buttons.forEach((button, index) => button.style.setProperty('--segment-color', scaleColors[index]));
  }
  return ({ visible }) => {
    animateScore(score, visible);
    label.textContent = scoreLabel(visible);
    ring.style.strokeDashoffset = visible ? 100 - visible * 10 : 100;
    if (!refined) root.style.setProperty('--ring-ink', scaleColors[visible - 1] ?? '#777c91');
  };
}

function gradientSlider({ root, bindRange, scoreLabel, animateScore }) {
  root.classList.add('cinematic-slider');
  root.innerHTML = `
    <div class="cinematic-slider__heading" aria-hidden="true">
      <span>Your rating</span>
      <strong></strong>
    </div>
    <div class="cinematic-slider__control">
      <div class="cinematic-slider__strip" aria-hidden="true">
        <div class="cinematic-slider__marker"><strong></strong></div>
        <div class="cinematic-slider__ticks"></div>
      </div>
      <input type="range" min="0" max="10" step="1" value="0" aria-label="Your rating">
    </div>
    <div class="cinematic-slider__limits" aria-hidden="true"><span>Unrated</span><span>10</span></div>
  `;
  const input = root.querySelector('input');
  const label = root.querySelector('.cinematic-slider__heading strong');
  const score = root.querySelector('.cinematic-slider__marker strong');
  bindRange(input);
  return ({ value, visible }) => {
    input.value = value;
    input.setAttribute('aria-valuetext', value ? `${value} out of 10, ${scoreLabel(value)}` : scoreLabel(value));
    root.style.setProperty('--slider-position', `${visible * 10}%`);
    label.textContent = scoreLabel(visible);
    animateScore(score, visible);
  };
}

const dialStart = 126;
const dialSweep = 288;
const dialSize = 220;
const dialCenter = dialSize / 2;
const dialStep = dialSweep / 9;

function dialPoint(angle, radius) {
  const radians = angle * Math.PI / 180;
  return {
    x: dialCenter + Math.cos(radians) * radius,
    y: dialCenter + Math.sin(radians) * radius,
  };
}

function dialTrack(radius) {
  const start = dialPoint(dialStart, radius);
  const end = dialPoint(dialStart + dialSweep, radius);
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 1 1 ${end.x} ${end.y}`;
}

function trackDialDrag(dial, choose) {
  let pointer = null;
  let last = 0;

  const rateAt = (event) => {
    const bounds = dial.getBoundingClientRect();
    const dx = event.clientX - bounds.left - bounds.width / 2;
    const dy = event.clientY - bounds.top - bounds.height / 2;
    if (Math.hypot(dx, dy) < bounds.width * 0.19) return;
    const angle = (Math.atan2(dy, dx) * 180 / Math.PI - dialStart + 720) % 360;
    const at = angle > (360 + dialSweep) / 2 ? 0 : Math.min(angle, dialSweep);
    const rating = 1 + Math.round(at / dialStep);
    if (rating !== last) choose(rating);
    last = rating;
  };

  dial.addEventListener('pointerdown', (event) => {
    if (pointer || event.button !== 0) return;
    const bounds = dial.getBoundingClientRect();
    const radius = Math.hypot(event.clientX - bounds.left - bounds.width / 2, event.clientY - bounds.top - bounds.height / 2);
    if (radius < bounds.width * 0.23 || radius > bounds.width * 0.51) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
    last = 0;
    if (event.target.closest('button')) return;
    pointer.dragging = true;
    dial.setPointerCapture(event.pointerId);
    rateAt(event);
  });
  dial.addEventListener('pointermove', (event) => {
    if (pointer?.id !== event.pointerId) return;
    if (!pointer.dragging) {
      if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 5) return;
      pointer.dragging = true;
      dial.setPointerCapture(event.pointerId);
    }
    rateAt(event);
  });
  const finish = (event) => {
    if (pointer?.id !== event.pointerId) return;
    if (pointer.dragging && event.type === 'pointerup') rateAt(event);
    pointer = null;
  };
  dial.addEventListener('pointerup', finish);
  dial.addEventListener('pointercancel', finish);
  dial.addEventListener('lostpointercapture', finish);
}

function radialDial({ root, choices, scoreLabel, animateScore, choose }) {
  root.classList.add('rating-dial');
  const marks = Array.from({ length: 37 }, (_, index) => {
    const angle = dialStart + dialSweep * index / 36;
    const inside = dialPoint(angle, index % 4 === 0 ? 61 : 64);
    const outside = dialPoint(angle, 67);
    return `<line x1="${inside.x}" y1="${inside.y}" x2="${outside.x}" y2="${outside.y}" />`;
  }).join('');
  const arc = dialTrack(72);
  root.innerHTML = `
    <div class="rating-dial__instrument">
      <svg class="rating-dial__art" viewBox="0 0 ${dialSize} ${dialSize}" aria-hidden="true" focusable="false">
        <path class="rating-dial__track" d="${arc}" pathLength="100" />
        <path class="rating-dial__progress" d="${arc}" pathLength="100" />
        <g class="rating-dial__ticks">${marks}</g>
        <g class="rating-dial__needle"><circle cx="182" cy="110" r="3.75" /></g>
      </svg>
      <div class="rating-dial__face" aria-hidden="true"><strong></strong><small> / 10</small><span></span></div>
      <div class="rating-dial__choices"></div>
    </div>
    <span class="rating-dial__hint" aria-hidden="true">Drag the dial or tap a number</span>
  `;
  const dial = root.querySelector('.rating-dial__instrument');
  const progress = root.querySelector('.rating-dial__progress');
  const needle = root.querySelector('.rating-dial__needle');
  const label = root.querySelector('.rating-dial__face span');
  const score = root.querySelector('.rating-dial__face strong');
  choices(root.querySelector('.rating-dial__choices')).forEach((button, index) => {
    const point = dialPoint(dialStart + dialStep * index, 91);
    button.style.setProperty('--dial-x', `${point.x / dialSize * 100}%`);
    button.style.setProperty('--dial-y', `${point.y / dialSize * 100}%`);
  });
  trackDialDrag(dial, choose);
  return ({ visible }) => {
    animateScore(score, visible);
    label.textContent = scoreLabel(visible);
    progress.style.strokeDashoffset = visible ? 100 - (visible - 1) * 100 / 9 : 100;
    needle.style.transform = `rotate(${dialStart + Math.max(0, visible - 1) * dialStep}deg)`;
    needle.style.opacity = visible ? 1 : 0;
  };
}

function equalizer({ root, choices, scoreLabel, animateScore }) {
  root.classList.add('rating-equalizer');
  root.innerHTML = `
    <div class="rating-equalizer__header" aria-hidden="true">
      <span>Your rating</span>
      <strong><span class="rating-equalizer__score"></span><small> / 10</small></strong>
      <span class="rating-equalizer__label"></span>
    </div>
    <div class="rating-equalizer__channels"></div>
  `;
  const score = root.querySelector('.rating-equalizer__score');
  const label = root.querySelector('.rating-equalizer__label');
  choices(root.querySelector('.rating-equalizer__channels'), {
    markup: (number) => `<span class="rating-equalizer__bar"></span><span>${number}</span>`,
  }).forEach((button, index) => {
    button.style.setProperty('--channel-height', `${24 + index * 8}px`);
    button.style.setProperty('--channel-ink', `hsl(${244 - index * 4} 79% ${65 + index * 1.5}%)`);
  });
  return ({ visible }) => {
    animateScore(score, visible);
    label.textContent = scoreLabel(visible);
  };
}

export const instruments = {
  V01: (ui) => scoreRing(ui, false),
  V02: (ui) => scoreRing(ui, true),
  V03: gradientSlider,
  V04: radialDial,
  V05: equalizer,
};

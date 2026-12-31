const expanded = typeof gallery !== 'undefined';
const variants = expanded ? gallery : [
  ['M01', 'Segmented drag scale', 'Keeps the original rectangles. A thin marker appears between numbers when you select a half-point.', 'tiles'],
  ['M02', 'Continuous color track', 'Joins the rectangles into one track. A white marker shows your exact position as you drag.', 'track'],
  ['M03', 'Numbered ruler', 'Keeps the rectangular buttons and traces the slider position with a small dot along their top edge.', 'ruler']
];
const labels = ['Unrated', 'Terrible', 'Very poor', 'Poor', 'Below average', 'Average', 'Fair', 'Good', 'Very good', 'Excellent', 'Exceptional'];
const color = value => value ? `hsl(${Math.round((value - 1) / 9 * 138)} 88% ${value === 1 || value === 10 ? 54 : 58}%)` : '#a1a6b8';
const spectrum = Array.from({length: 10}, (_, index) => color(index + 1)).join(', ');
const numbers = Array.from({length: 10}, (_, index) => {
  const value = index + 1;
  return `<div class="merge-slot"><span class="merge-number" style="--tile-color:${color(value)}">${value}</span></div>`;
}).join('');

const updates = [];
const resetters = variants.map(([id, name, description, style, group]) => {
  const article = document.createElement('article');
  article.id = id.toLowerCase();
  if (group) article.dataset.group = group;
  const isVolumeVariant = style.startsWith('volume-');
  const isPointerVariant = style.startsWith('volume-pointer-');
  const hasGradientRing = style.startsWith('volume-pointer-vivid');
  const gradientId = `${article.id}-score-ring`;
  const gradientDefinition = hasGradientRing
    ? `<defs><linearGradient id="${gradientId}" x1="100%" y1="0%" x2="10%" y2="100%">
        <stop class="ring-highlight" offset="0%"></stop>
        <stop class="ring-color" offset="55%"></stop>
        <stop class="ring-shadow" offset="100%"></stop>
      </linearGradient></defs>`
    : '';
  article.innerHTML = `<div><h2><small>${id}</small>${name}</h2><p>${description}</p></div>
    <div class="merge-panel merge-${style}${isVolumeVariant ? ' merge-volume-variant' : ''}${isPointerVariant ? ' merge-volume-pointer' : ''}${hasGradientRing && style !== 'volume-pointer-vivid' ? ' merge-volume-pointer-vivid' : ''}">
      <div class="merge-heading">
        <div><span>Your rating</span><strong class="merge-label"></strong></div>
        <div class="merge-ring" aria-hidden="true"><svg viewBox="0 0 116 116">${gradientDefinition}<circle class="track" cx="58" cy="58" r="48"></circle><circle class="fill" cx="58" cy="58" r="48" pathLength="100"></circle></svg><output></output><small>Out of 10</small></div>
      </div>
      <div class="merge-control">
        <div class="merge-lane" aria-hidden="true">${numbers}<span class="merge-marker"></span></div>
        <input type="range" min="0.5" max="10" step="0.5" aria-label="Your rating — ${name}">
      </div>
      <button type="button" class="merge-clear">Clear rating</button>
    </div>`;
  document.querySelector('#merged').append(article);
  const panel = article.querySelector('.merge-panel');
  if (hasGradientRing) panel.style.setProperty('--ring-stroke', `url(#${gradientId})`);
  const control = article.querySelector('.merge-control');
  const range = control.querySelector('input');
  const marker = control.querySelector('.merge-marker');
  const clear = article.querySelector('.merge-clear');
  const tiles = control.querySelectorAll('.merge-number');
  const hasSpectrum = ['spectrum-lens', 'spectrum-above'].includes(style);
  const showsScore = isVolumeVariant || hasSpectrum || ['bridge', 'lens'].includes(style);
  if (hasSpectrum) panel.style.setProperty('--spectrum', `linear-gradient(90deg, ${spectrum})`);
  let activePointer = null;

  const update = value => {
    const label = labels[value ? Math.max(1, Math.round(value)) : 0];
    panel.style.setProperty('--score-color', color(value));
    panel.style.setProperty('--remaining', 100 - value * 10);
    panel.style.setProperty('--cursor', `${(value - .5) * 10}%`);
    panel.toggleAttribute('data-empty', value === 0);
    panel.toggleAttribute('data-whole', Number.isInteger(value));
    article.querySelector('.merge-label').textContent = label;
    article.querySelector('output').value = value || '—';
    range.value = value || .5;
    range.setAttribute('aria-valuetext', value ? `${value} out of 10, ${label}` : 'Unrated');
    if (expanded) {
      marker.textContent = showsScore && value ? value : '';
      panel.style.setProperty('--position', Math.max(0, value * 10 - 5) + '%');
      panel.style.setProperty('--fill-width', `${value * 10}%`);
      panel.toggleAttribute('data-max', value === 10);
    }
    clear.disabled = value === 0;
    tiles.forEach((tile, index) => {
      const fraction = Math.max(0, Math.min(1, value - index));
      tile.style.setProperty('--tile-fill', `${fraction * 100}%`);
      tile.style.setProperty('--tile-text', fraction === 1 ? '#151820' : '#edf0fb');
      if (expanded) {
        const distance = Math.abs(value - index - 1);
        tile.style.setProperty('--lift', value ? Math.max(0, 1 - distance / 2) : 0);
        tile.style.setProperty('--step', index);
        tile.toggleAttribute('data-past', fraction === 1);
        tile.toggleAttribute('data-near', value > 0 && distance <= .5);
      }
      tile.toggleAttribute('data-current', value === index + 1);
    });
  };

  updates.push(update);
  const setScore = value => {
    if (expanded && document.querySelector('#sync').checked) updates.forEach(fn => fn(value));
    else update(value);
  };
  const rateAt = event => {
    const bounds = control.getBoundingClientRect();
    const score = Math.round(((event.clientX - bounds.left) / bounds.width * 10 + .5) * 2) / 2;
    setScore(Math.max(.5, Math.min(10, score)));
  };
  control.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    activePointer = event.pointerId;
    control.setPointerCapture(activePointer);
    if (expanded) control.dataset.pointerFocus = '';
    range.focus({preventScroll: true});
    if (event.pointerType !== 'touch') rateAt(event);
  });
  control.addEventListener('pointermove', event => { if (event.pointerId === activePointer) rateAt(event); });
  control.addEventListener('pointerup', event => {
    if (event.pointerId !== activePointer) return;
    rateAt(event);
    activePointer = null;
  });
  control.addEventListener('lostpointercapture', () => { activePointer = null; });
  if (expanded) {
    const restoreKeyboardFocus = () => { delete control.dataset.pointerFocus; };
    range.addEventListener('keydown', restoreKeyboardFocus);
    range.addEventListener('blur', restoreKeyboardFocus);
  }
  range.addEventListener('input', () => setScore(Number(range.value)));
  clear.addEventListener('click', () => { setScore(0); range.focus({preventScroll: true}); });
  update(expanded ? 8.5 : 9);
  return () => update(expanded ? 8.5 : 9);
});

document.querySelector('#reset').addEventListener('click', () => resetters.forEach(reset => reset()));


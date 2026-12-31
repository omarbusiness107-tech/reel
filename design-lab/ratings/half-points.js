const points = Array.from({length: 20}, (_, index) => (index + 1) / 2);
const integerButtons = Array.from({length: 10}, (_, index) => index + 1)
  .map(value => `<button data-value="${value}">${value}</button>`).join('');
const slider = '<input class="slider" type="range" min=".5" max="10" step=".5" aria-label="Your rating">';
const ticks = '<div class="ticks" aria-hidden="true"><span>0.5</span><span>5</span><span>10</span></div>';
const score = '<output class="score" aria-live="polite"></output>';
const stepper = '<div class="horizontal nudge"><button data-step="-0.5" aria-label="Subtract half a point">− ½</button><button data-step="0.5" aria-label="Add half a point">+ ½</button></div>';
const concepts = [
  ['Circle + stepper', 'Keep Reel’s circular score and adjust it with two half-point buttons.', `<div class="ring-layout"><div class="ring">${score}</div>${stepper}</div>`],
  ['Slider', 'Drag to any half-point. Arrow keys move one step at a time.', `${score}${slider}${ticks}`],
  ['Number row + half toggle', 'Pick a whole number, then turn on +½. The toggle stays on as you change numbers.', `${score}<div class="scale">${integerButtons}</div><div class="horizontal"><button data-value="0.5">0.5</button><button data-half>+ ½</button></div>`],
  ['Every score visible', 'Tap an exact value in a grid. No extra step to reach a half.', `${score}<div class="segments">${points.map(value=>`<button data-value="${value}">${value}</button>`).join('')}</div>`],
  ['Score picker', 'Choose an exact value from a compact menu that uses the phone’s native picker.', `${score}<label>Your rating<select data-picker>${points.map(value=>`<option value="${value}">${value} / 10</option>`).join('')}</select></label>`],
  ['Type a score', 'Enter 8.5 or 9.5 directly. The stepper gives you a quick way to adjust it.', `${score}<div class="horizontal"><label>Your rating<input class="number" type="number" min=".5" max="10" step=".5" inputmode="decimal" data-number></label>${stepper}</div>`],
  ['Circle + slider', 'Keep the circular score as feedback and use the slider to set the exact value.', `<div class="ring-layout"><div class="ring">${score}</div><div>${slider}${ticks}</div></div>`],
  ['Nearby scores', 'See two half-steps on either side of your score. Select one and the choices follow.', `${score}<div class="segments" data-nearby></div>`]
];

const gallery = document.querySelector('#concepts');
const combined = gallery.hasAttribute('data-combined');
const numberRow = `<div class="combo-numbers" role="group" aria-label="Whole scores">${integerButtons}</div>`;
const comboSlider = `<div class="combo-slider">${slider}${ticks}</div>`;
const comboRing = `<div class="ring">${score}</div>`;
const combinedConcepts = [
  ['Reel classic', 'The closest to the current design. The slider sits below the original number row.', `<div class="combo-header"><b>Your rating</b>${comboRing}</div>${numberRow}${comboSlider}`, 'classic'],
  ['Precision first', 'The slider gets the focus, with whole scores underneath for quick jumps.', `<div class="combo-header"><b>Your rating</b>${comboRing}</div>${comboSlider}${numberRow}`, 'precision'],
  ['Side by side', 'The circle stays beside both controls, keeping the panel shorter on desktop.', `${comboRing}<div class="combo-controls">${numberRow}${comboSlider}</div>`, 'side'],
  ['Unified scale', 'The slider and number buttons share a single inset rectangle.', `<div class="combo-header"><b>Your rating</b>${comboRing}</div><div class="combo-tray">${numberRow}${comboSlider}</div>`, 'unified'],
  ['Center stage', 'A centered circle puts the score first, with both controls below it.', `${comboRing}<div class="combo-controls">${comboSlider}${numberRow}</div>`, 'center']
];

const demos = (combined ? combinedConcepts : concepts).map(([name, description, controls, variant], index) => {
  const article = document.createElement('article');
  const id = (combined ? 'C' : 'H') + String(index + 1).padStart(2, '0');
  article.innerHTML = `<div><h2><small>${id}</small>${name}</h2><p>${description}</p></div><div class="${combined ? 'combo combo-' + variant : 'demo'}">${controls}</div>`;
  gallery.append(article);
  const display = article.querySelector('output');
  const range = article.querySelector('.slider');
  const picker = article.querySelector('[data-picker]');
  const number = article.querySelector('[data-number]');
  const half = article.querySelector('[data-half]');
  const ring = article.querySelector('.ring');
  const nearby = article.querySelector('[data-nearby]');
  let current = 8.5;

  function setScore(value) {
    current = Math.max(.5, Math.min(10, Math.round(value * 2) / 2));
    display.value = current.toFixed(1);
    if (range) range.value = current;
    if (picker) picker.value = current;
    if (number) number.value = current;
    if (ring) ring.style.setProperty('--fill', `${current * 10}%`);
    if (half) {
      half.setAttribute('aria-pressed', String(current > .5 && current % 1 !== 0));
      half.disabled = current === 10 || current === .5;
    }
    if (nearby) {
      const restoreFocus = nearby.contains(document.activeElement);
      const start = Math.min(15, Math.max(0, points.indexOf(current) - 2));
      nearby.innerHTML = points.slice(start, start + 5).map(value => `<button data-value="${value}">${value}</button>`).join('');
      if (restoreFocus) nearby.querySelector(`[data-value="${current}"]`)?.focus();
    }
    article.querySelectorAll('[data-value]').forEach(button => {
      const value = Number(button.dataset.value);
      button.setAttribute('aria-pressed', String(value === (half && current > .5 ? Math.floor(current) : current)));
      if (combined) button.toggleAttribute('data-filled', value <= current);
    });
    article.querySelectorAll('[data-step]').forEach(button => {
      const target = current + Number(button.dataset.step);
      button.disabled = target < .5 || target > 10;
    });
  }

  article.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-value')) {
      const value = Number(button.dataset.value);
      setScore(value + (half && value > .5 && current > .5 && current % 1 ? .5 : 0));
    }
    if (button.hasAttribute('data-step')) setScore(current + Number(button.dataset.step));
    if (button === half) setScore(current % 1 ? Math.floor(current) : current + .5);
  });
  range?.addEventListener('input', () => setScore(Number(range.value)));
  picker?.addEventListener('change', () => setScore(Number(picker.value)));
  number?.addEventListener('change', () => setScore(number.value === '' ? current : Number(number.value)));
  setScore(current);
  return setScore;
});

document.querySelector('#reset').addEventListener('click', () => demos.forEach(setScore => setScore(8.5)));

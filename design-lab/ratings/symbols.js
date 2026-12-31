const starPath = '<path d="M12 1.8 15 8.35l7.15.8-5.28 4.86 1.48 7.04L12 17.47l-6.35 3.58 1.48-7.04-5.28-4.86L9 8.35Z"/>';

function editorial({root, bindRange, scoreLabel, animateScore}) {
  root.classList.add('editorial-rating');
  root.innerHTML = `
    <div class="editorial-rating__spread" aria-hidden="true">
      <div class="editorial-rating__numeral"><span data-editorial-score>—</span><small>/ 10</small></div>
      <div class="editorial-rating__verdict">
        <span>Personal score</span>
        <strong data-editorial-verdict>Unrated</strong>
      </div>
    </div>
    <input class="editorial-rating__range" type="range" min="0" max="10" step="1" value="0" aria-label="Editorial rating">
    <div class="editorial-rating__marks" aria-hidden="true"><span>Unrated</span><span>5</span><span>10</span></div>`;

  const range = root.querySelector('input');
  const numeral = root.querySelector('[data-editorial-score]');
  const verdict = root.querySelector('[data-editorial-verdict]');
  bindRange(range);

  return ({value, visible}) => {
    range.value = value;
    range.setAttribute('aria-valuetext', value ? `${value} out of 10, ${scoreLabel(value)}` : 'Unrated');
    root.style.setProperty('--editorial-progress', `${visible * 10}%`);
    animateScore(numeral, visible);
    verdict.textContent = scoreLabel(visible);
  };
}

function halfStars({root, choices}) {
  root.classList.add('half-star-rating');
  root.innerHTML = `
    <div class="half-star-rating__summary" aria-hidden="true">
      <span>Half-star steps</span>
      <div><strong data-half-score>—</strong><span class="half-star-rating__denominator"> / 5 stars</span></div>
    </div>
    <div class="half-star-rating__constellation"></div>`;

  choices(root.querySelector('.half-star-rating__constellation'), {
    label: 'Five stars with half-star steps',
    markup: (value) => {
      const isLeft = value % 2 === 1;
      return `<svg aria-hidden="true" viewBox="${isLeft ? 0 : 12} 0 12 24" preserveAspectRatio="${isLeft ? 'xMaxYMid' : 'xMinYMid'} meet">${starPath}</svg>`;
    },
  });

  const score = root.querySelector('[data-half-score]');
  return ({visible}) => {
    score.textContent = visible ? String(visible / 2) : '—';
  };
}

function tenStars({root, choices, animateScore}) {
  root.classList.add('ten-star-rating');
  root.innerHTML = `
    <div class="ten-star-rating__readout" aria-hidden="true">
      <svg viewBox="0 0 24 24">${starPath}</svg>
      <strong data-ten-star-score>—</strong><span>/ 10</span>
    </div>
    <div class="ten-star-rating__row"></div>`;

  choices(root.querySelector('.ten-star-rating__row'), {
    label: 'Ten-star rating',
    markup: (value) => `<svg aria-hidden="true" viewBox="0 0 24 24">${starPath}</svg><span aria-hidden="true">${value}</span>`,
  });

  const score = root.querySelector('[data-ten-star-score]');
  return ({visible}) => animateScore(score, visible);
}

function numeric({root, choices}) {
  root.classList.add('numeric-rating');
  root.innerHTML = `
    <div class="numeric-rating__strip">
      <span class="numeric-rating__cursor" aria-hidden="true"></span>
      <div class="numeric-rating__row"></div>
    </div>`;

  choices(root.querySelector('.numeric-rating__row'), {label: 'Numeric rating'});

  return ({visible}) => {
    root.dataset.hasScore = String(visible > 0);
    if (visible) root.style.setProperty('--numeric-step', visible - 1);
  };
}

function filmstrip({root, choices}) {
  root.classList.add('filmstrip-rating');
  root.innerHTML = `
    <div class="filmstrip-rating__header" aria-hidden="true">
      <span>Frame</span><strong data-filmstrip-frame>— / 10</strong>
    </div>
    <div class="filmstrip-rating__reel">
      <div class="filmstrip-rating__frames"></div>
    </div>`;

  choices(root.querySelector('.filmstrip-rating__frames'), {
    label: 'Film frame rating',
    markup: (value) => `<span aria-hidden="true">${value}</span>`,
  });

  const frame = root.querySelector('[data-filmstrip-frame]');
  return ({visible}) => {
    frame.textContent = `${visible ? String(visible).padStart(2, '0') : '—'} / 10`;
  };
}

export const symbols = {
  V06: editorial,
  V07: halfStars,
  V08: tenStars,
  V09: numeric,
  V10: filmstrip,
};

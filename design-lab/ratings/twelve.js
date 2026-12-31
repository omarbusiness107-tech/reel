const gallery = [
 ['Spectrum','Watch the next rectangle fill halfway as you slide.','spectrum'],
 ['Split decision','Each tile has two distinct halves and a fine center seam.','split'],
 ['Color tabs','Only the bases light up. The nearest numbers rise to meet your finger.','tabs'],
 ['Bridge','A small score flag bridges the two neighboring tiles.','bridge'],
 ['Glass lens','A bright sliding capsule carries the exact score over a translucent track.','lens'],
 ['Volume','A single tinted fill flows through the numbers with a white grip.','volume'],
 ['Precision dial','Tall ticks mark whole points. Short ticks mark halves.','dial'],
 ['Spotlight','The nearest digits grow as the selection moves past them.','spot'],
 ['Waveform','A crest of colored bars follows your score.','wave'],
 ['Filmstrip','Scrub through numbered frames under a moving playhead.','film'],
 ['Staircase','Each step gains height as the score goes up.','stairs'],
 ['Orbit','A chain of numbered dots lights up to the selected point.','orbit'],
 ['Spectrum lens', 'A glass lens sits over whole numbers. Half-points appear above the gap between numbers.', 'spectrum-lens'],
 ['Spectrum with score above', 'The selected score stays above the track at every step. The whole numbers remain visible as scale markers.', 'spectrum-above'],
 ['Volume · Score only', 'The score follows the edge of the solid blue fill.', 'volume-score'],
 ['Volume · Dot', 'A small blue dot connects the score to the top edge of the fill.', 'volume-dot'],
 ['Volume · Pointer', 'A purple callout points to the end of the fill.', 'volume-pointer'],
 ['Volume · Gradient', 'Reel blue fades into violet across the track.', 'volume-gradient'],
 ['Volume · Glass cap', 'A translucent cap softens the edge of the gradient fill.', 'volume-glass'],
 ['Volume · Lit edge', 'A narrow violet highlight marks the end of the gradient.', 'volume-glow'],
 ['Pointer · Vivid purple', 'A purple track with a score ring that changes color as you rate.', 'volume-pointer-vivid'],
 ['Pointer · Blue to purple', 'R06 blue blends into the original R17 purple.', 'volume-pointer-blue'],
 ['Pointer · Color-changing ring', 'The bar stays solid purple. The score circle changes from red to green as the score rises.', 'volume-pointer-colored-ring'],
 ['Vivid purple · Manrope', 'Larger, heavier digits in Reel’s interface font.', 'volume-pointer-vivid-manrope'],
 ['Vivid purple · Barlow Condensed', 'Tall numerals and a score circle that matches the purple bar.', 'volume-pointer-vivid-barlow'],
 ['Vivid purple · Monospace', 'Fixed-width digits with extra spacing between scores.', 'volume-pointer-vivid-mono'],
 ['Vivid purple · Dark tiles', 'Bright digits sit on small dark tiles so every number has a consistent background.', 'volume-pointer-vivid-tiles'],
 ['Vivid purple · Dividers', 'Fine dividers separate the numbers. The nearest whole score or pair gets a brighter emphasis.', 'volume-pointer-vivid-dividers']
].map(([name, desc, style], index) => {
 const id = 'R' + String(index + 1).padStart(2, '0');
 const group = ['reel', 'apple', 'play'][Math.floor(index / 4)] ?? (index < 14 ? 'spectrum' : 'new');
 return [id, name, desc, style, group];
});
document.querySelectorAll('[data-group]').forEach(button=>button.onclick=()=>{
 document.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',b===button));
 document.querySelectorAll('#merged article').forEach(article => {
   const group = button.dataset.group;
   const matchesPointer = group === 'pointer' && article.querySelector('.merge-volume-pointer');
   const matchesType = group === 'type' && article.querySelector('.merge-volume-pointer-vivid');
   article.hidden = group !== 'all' && group !== article.dataset.group && !matchesPointer && !matchesType;
 });
});
document.querySelector('#wide').onclick=function(){
 this.setAttribute('aria-pressed',document.querySelector('#merged').classList.toggle('wide'));
};

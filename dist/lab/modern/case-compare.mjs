const comparison = document.querySelector('.dashmaids-comparison');

if (comparison) {
  const controls = comparison.querySelector('.dashmaids-comparison-controls');
  const panels = [...comparison.querySelectorAll('.dashmaids-comparison-panel')];
  const imageButtons = new Map();
  const names = { before: 'previous', after: 'redesigned' };

  function show(version) {
    comparison.dataset.active = version;
    for (const panel of panels) {
      const active = panel.dataset.version === version;
      panel.dataset.state = active ? 'active' : 'back';
      imageButtons.get(panel.dataset.version).setAttribute('aria-label',
        active ? `Swap to the ${names[version === 'before' ? 'after' : 'before']} homepage` :
          `Bring the ${names[panel.dataset.version]} homepage to the front`);
    }
    for (const button of controls.querySelectorAll('[data-compare-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.compareView === version));
    }
    controls.querySelector('[role="status"]').textContent =
      `${version === 'before' ? 'Previous' : 'Redesigned'} homepage in front`;
  }

  function swap(clickedVersion) {
    const next = clickedVersion === comparison.dataset.active
      ? (clickedVersion === 'before' ? 'after' : 'before') : clickedVersion;
    show(next);
    imageButtons.get(next).focus({ preventScroll: true });
  }

  for (const panel of panels) {
    const version = panel.dataset.version;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dashmaids-comparison-swap';
    panel.querySelector('.dashmaids-comparison-image').append(button);
    imageButtons.set(version, button);
    button.addEventListener('click', () => swap(version));
    panel.addEventListener('click', event => {
      if (event.target.closest('a, button')) return;
      swap(version);
    });
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('[data-compare-view]');
    if (button) show(button.dataset.compareView);
  });
  show('after');
  controls.hidden = false;
  comparison.dataset.enhanced = 'true';
}

import { cssMatrix, projectPlane } from './projection.mjs';

const stage = document.querySelector('.stage');
const image = stage.querySelector('img');
const instrument = stage.querySelector('.instrument');
const flat = document.querySelector('#flat');

async function enhance() {
  if (!CSS.supports('transform', 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)') ||
      !('ResizeObserver' in window)) return;
  const response = await fetch(new URL('./chamber.json', import.meta.url));
  if (!response.ok) return;
  const view = await response.json();
  await image.decode();
  if (image.naturalWidth !== view.width || image.naturalHeight !== view.height) return;

  function align() {
    const { width, height } = image.getBoundingClientRect();
    let transform = '';
    if (!flat.checked && width >= 980 && height > 0) {
      try {
        transform = cssMatrix(projectPlane(view.corners, 520, 200, width, height));
      } catch {
      }
    }
    instrument.style.setProperty('--plane', transform);
    instrument.classList.toggle('is-projected', Boolean(transform));
  }

  flat.closest('label').hidden = false;
  flat.addEventListener('change', align);
  new ResizeObserver(align).observe(image);
  align();
}

enhance().catch(() => { /* Keep the native flat controls usable. */ });

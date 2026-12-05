const treatment = document.querySelector('#treatment');
const study = document.querySelector('.study');

treatment.addEventListener('change', () => {
  study.dataset.treatment = treatment.value;
});

for (const item of document.querySelectorAll('[data-controls]')) item.hidden = false;

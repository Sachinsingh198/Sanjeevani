/* Namaste: vanilla JavaScript (no jQuery). One function per feature. */

function initYear() {
  document.querySelectorAll('[data-year]').forEach((el) => {
    el.textContent = new Date().getFullYear();
  });
}

function initGallerySlider() {
  if (!window.Kit || !document.querySelector('.gallery-slider')) return;
  window.Kit.sliders.fromOwl('.gallery-slider', {
    loop: true,
    margin: 0,
    nav: false,
    dots: false,
    cloneForLoop: true,
    responsive: { 0: { items: 3 }, 768: { items: 4 }, 960: { items: 5 } },
  });
}

function initAccordions() {
  const links = document.querySelectorAll('.panel-link');
  if (!links.length) return;
  const sync = () => {
    links.forEach((link) => {
      link.classList.toggle('active', link.getAttribute('aria-expanded') === 'true');
    });
  };
  document.querySelectorAll('.accordion-area .collapse').forEach((panel) => {
    panel.addEventListener('shown.bs.collapse', sync);
    panel.addEventListener('hidden.bs.collapse', sync);
  });
  sync();
}

function initCircleProgress() {
  const items = document.querySelectorAll('.circle-progress');
  if (!items.length) return;
  const size = 214;
  const thickness = 10;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ns = 'http://www.w3.org/2000/svg';

  items.forEach((el) => {
    const value = Math.max(0, Math.min(100, Number(el.dataset.cpvalue) || 0));
    const color = el.dataset.cpcolor || '#f7ffa0';
    const title = el.dataset.cptitle || '';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', title + ' ' + value + '%');

    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('cp-ring');
    const track = document.createElementNS(ns, 'circle');
    track.setAttribute('cx', size / 2);
    track.setAttribute('cy', size / 2);
    track.setAttribute('r', radius);
    track.setAttribute('fill', 'none');
    track.setAttribute('stroke', '#f7ffa0');
    track.setAttribute('stroke-width', thickness);
    svg.appendChild(track);
    const arc = document.createElementNS(ns, 'circle');
    arc.setAttribute('cx', size / 2);
    arc.setAttribute('cy', size / 2);
    arc.setAttribute('r', radius);
    arc.setAttribute('fill', 'none');
    arc.setAttribute('stroke', color);
    arc.setAttribute('stroke-width', thickness);
    arc.setAttribute('stroke-linecap', 'butt');
    arc.setAttribute('stroke-dasharray', circumference);
    arc.setAttribute('stroke-dashoffset', reduced ? circumference * (1 - value / 100) : circumference);
    arc.style.transition = reduced ? 'none' : 'stroke-dashoffset 1.2s ease-out';
    svg.appendChild(arc);

    const info = document.createElement('div');
    info.className = 'progress-info';
    info.setAttribute('aria-hidden', 'true');
    const h = document.createElement('h2');
    h.textContent = value + '%';
    const p = document.createElement('p');
    p.textContent = title;
    info.append(h, p);
    el.replaceChildren(svg, info);

    if (reduced) return;
    const fill = () => { arc.setAttribute('stroke-dashoffset', circumference * (1 - value / 100)); };
    if (!('IntersectionObserver' in window)) { fill(); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { fill(); io.disconnect(); }
    }, { threshold: 0.3 });
    io.observe(el);
  });
}

function initBlogFilter() {
  const posts = document.querySelectorAll('[data-post]');
  if (!posts.length) return;
  const params = new URLSearchParams(window.location.search);
  const q = (params.get('q') || '').trim().toLowerCase();
  const tag = (params.get('tag') || '').trim().toLowerCase();
  const month = (params.get('month') || '').trim();
  const input = document.querySelector('.search-widget input[type="search"]');
  if (input && q) input.value = params.get('q');
  const status = document.querySelector('[data-blog-status]');
  if (!q && !tag && !month) return;
  let shown = 0;
  posts.forEach((post) => {
    const tags = (post.dataset.tags || '').toLowerCase().split(',').map((t) => t.trim());
    const ok = (!q || post.textContent.toLowerCase().includes(q))
      && (!tag || tags.includes(tag))
      && (!month || (post.dataset.month || '') === month);
    post.hidden = !ok;
    if (ok) shown += 1;
  });
  if (status) {
    status.hidden = false;
    const label = q ? '"' + params.get('q') + '"' : tag ? tag : month;
    status.textContent = shown
      ? shown + (shown === 1 ? ' article' : ' articles') + ' for ' + label + '. '
      : 'No articles match ' + label + '. ';
    const all = document.createElement('a');
    all.href = 'blog.html';
    all.textContent = 'Show all articles';
    status.appendChild(all);
  }
}

initYear();
initGallerySlider();
initAccordions();
initCircleProgress();
initBlogFilter();

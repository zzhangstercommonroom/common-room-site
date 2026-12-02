// Common Room — grid videos and the open image view.
//
// Grid: a video plays automatically (silently, looping) while it is on screen,
// and pauses when scrolled away. No controls are ever shown.
//
// Open view: click an image or video in the grid to open it. "previous" / "next"
// (or the ← → keys) cycle through everything in order; clicking the white space,
// "close", or pressing Esc closes it. Clicking an open video pauses / resumes it.
(function () {
  const tiles = Array.from(document.querySelectorAll('.tile-img'));
  const items = tiles.map((tile) => {
    const media = tile.querySelector('img, video');
    const isVideo = media.tagName === 'VIDEO';
    return {
      isVideo,
      src: media.dataset.large || media.getAttribute('src'),
      l1600: media.dataset.l1600, w1600: +media.dataset.w1600,
      lfull: media.dataset.lfull, ljpg: media.dataset.ljpg,
      poster: isVideo ? media.dataset.largePoster || media.getAttribute('poster') : null,
      ratio: media.width / media.height,
      caption: tile.querySelector('.caption').textContent,
      gridMedia: media,
    };
  });

  // ---- Grid videos: play when in view ----
  const gridVideos = items.filter((i) => i.isVideo).map((i) => i.gridMedia);
  const inView = new Set();
  const playSafely = (v) => { const p = v.play(); if (p) p.catch(() => {}); };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { inView.add(e.target); if (viewer.hidden) playSafely(e.target); }
        else { inView.delete(e.target); e.target.pause(); }
      });
    }, { threshold: 0.25 });
    gridVideos.forEach((v) => io.observe(v));
  } else {
    gridVideos.forEach(playSafely);
  }

  // ---- Mobile: show each caption while its image passes the middle of the screen ----
  // Worked out from scroll position (rather than an IntersectionObserver margin),
  // so it behaves the same on the live site and inside embedded previews.
  let ticking = false;
  function updateCurrent() {
    ticking = false;
    const mid = window.innerHeight / 2;
    const band = window.innerHeight * 0.05;       // a 10%-tall band across the middle
    tiles.forEach((t) => {
      const r = t.getBoundingClientRect();
      t.classList.toggle('is-current', r.top < mid + band && r.bottom > mid - band);
    });
  }
  const requestUpdate = () => { if (!ticking) { ticking = true; requestAnimationFrame(updateCurrent); } };
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  updateCurrent();

  // ---- Large images: pick the smallest file that is still sharp on this screen ----
  let webpOK = true;                                 // checked properly below
  (function () {
    const t = new Image();
    t.onload = () => { webpOK = t.width > 0; };
    t.onerror = () => { webpOK = false; };
    t.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
  })();
  const mobileQ = () => window.matchMedia('(max-width: 799px)').matches;
  function shownWidth(ratio) {                       // matches the CSS for .viewer-media
    const vw = window.innerWidth, vh = window.innerHeight;
    return mobileQ() ? Math.min(vw - 30, (vh - 140) * ratio)
                     : Math.min(vh - 156, (vw - 156) / ratio) * ratio;
  }
  function largeSrc(item) {
    if (!item.l1600) return item.src;
    if (!webpOK) return item.ljpg;
    const needed = shownWidth(item.ratio) * (window.devicePixelRatio || 1);
    return needed <= item.w1600 * 1.05 ? item.l1600 : item.lfull;
  }

  // ---- Open view ----
  const viewer = document.getElementById('viewer');
  const viewerImg = document.getElementById('viewer-img');
  const viewerVideo = document.getElementById('viewer-video');
  const caption = document.getElementById('viewer-caption');
  let current = -1;

  function show(i) {
    current = (i + items.length) % items.length;   // wraps from last to first
    const item = items[current];
    caption.textContent = item.caption;
    if (item.isVideo) {
      viewerImg.hidden = true;
      viewerImg.removeAttribute('src');
      viewerVideo.hidden = false;
      viewerVideo.style.setProperty('--ar', item.ratio);
      viewerVideo.poster = item.poster || '';
      viewerVideo.src = item.src;
      playSafely(viewerVideo);
    } else {
      viewerVideo.pause();
      viewerVideo.hidden = true;
      viewerVideo.removeAttribute('src');
      viewerVideo.load();
      viewerImg.hidden = false;
      viewerImg.style.setProperty('--ar', item.ratio);
      viewerImg.src = largeSrc(item);
      viewerImg.alt = item.caption;
    }
    // load the neighbouring images so previous / next feel instant
    [current + 1, current - 1].forEach((j) => {
      const n = items[(j + items.length) % items.length];
      if (!n.isVideo) new Image().src = largeSrc(n);
    });
  }

  function open(i) {
    gridVideos.forEach((v) => v.pause());
    show(i);
    viewer.hidden = false;
    document.documentElement.style.overflow = 'hidden';
  }

  function close() {
    const last = current;
    viewerVideo.pause();
    viewerVideo.removeAttribute('src');
    viewerVideo.load();
    viewer.hidden = true;
    document.documentElement.style.overflow = '';
    current = -1;
    // return to the spot in the grid of the last image viewed
    if (last >= 0) {
      const r = tiles[last].getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) tiles[last].scrollIntoView({ block: 'center' });
    }
    inView.forEach(playSafely);
  }

  tiles.forEach((tile, i) => tile.addEventListener('click', () => open(i)));
  document.getElementById('viewer-prev').addEventListener('click', () => show(current - 1));
  document.getElementById('viewer-next').addEventListener('click', () => show(current + 1));
  document.getElementById('viewer-close').addEventListener('click', close);

  const isMobile = () => window.matchMedia('(max-width: 799px)').matches;

  // Mobile: swipe left / right also moves between images.
  let touchX = null, touchY = null;
  viewer.addEventListener('touchstart', (e) => {
    touchX = e.touches[0].clientX; touchY = e.touches[0].clientY;
  }, { passive: true });
  viewer.addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    const dy = e.changedTouches[0].clientY - touchY;
    touchX = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      show(dx < 0 ? current + 1 : current - 1);
      e.preventDefault();                         // stop the tap that follows a swipe
    }
  });

  // Mobile: tapping anywhere on the left half of the screen goes to the previous
  // image, the right half to the next — so a tap that misses the image never
  // closes the view. Only the × closes it.
  // Desktop: clicking an open video pauses / resumes it; clicking the white
  // space closes the view.
  viewer.addEventListener('click', (e) => {
    if (e.target.closest('.viewer-btn')) return;
    if (isMobile()) {
      show(e.clientX < window.innerWidth / 2 ? current - 1 : current + 1);
      return;
    }
    if (e.target === viewerImg) return;
    if (e.target === viewerVideo) {
      if (viewerVideo.paused) playSafely(viewerVideo); else viewerVideo.pause();
      return;
    }
    close();
  });

  document.addEventListener('keydown', (e) => {
    if (viewer.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') show(current + 1);
    if (e.key === 'ArrowLeft') show(current - 1);
  });
})();

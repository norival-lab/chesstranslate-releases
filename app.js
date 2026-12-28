(() => {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Sticky Header Scroll State (IntersectionObserver on 24px sentinel) */
  const header = document.getElementById('siteHeader');
  const sentinel = document.getElementById('topSentinel');
  if (header && sentinel && 'IntersectionObserver' in window) {
    const headerObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        header.classList.toggle('is-scrolled', !entry.isIntersecting);
      },
      { threshold: 0 }
    );
    headerObserver.observe(sentinel);
  }

  /* 2. Mobile Navigation Drawer Toggle */
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileNav = document.getElementById('mobileNav');
  if (mobileMenuBtn && mobileNav) {
    const setMenuOpen = (open) => {
      mobileMenuBtn.setAttribute('aria-expanded', String(open));
      mobileMenuBtn.setAttribute('aria-label', open ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
      mobileNav.hidden = !open;
    };
    mobileMenuBtn.addEventListener('click', () => {
      const open = mobileMenuBtn.getAttribute('aria-expanded') === 'true';
      setMenuOpen(!open);
    });
    mobileNav.addEventListener('click', (e) => {
      if (e.target.closest('a')) setMenuOpen(false);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !mobileNav.hidden) {
        setMenuOpen(false);
        mobileMenuBtn.focus();
      }
    });
  }

  /* 3. Before / After Comparison Slider */
  const compareStage = document.getElementById('compareStage');
  const compareRange = document.getElementById('compareRange');
  const presetButtons = [...document.querySelectorAll('.preset-btn[data-compare-pos]')];

  function setComparePos(value) {
    if (!compareStage || !compareRange) return;
    const clamped = Math.max(0, Math.min(100, Number(value)));
    compareStage.style.setProperty('--pos', `${clamped}%`);
    compareRange.value = String(clamped);
    for (const btn of presetButtons) {
      const target = Number(btn.dataset.comparePos);
      btn.classList.toggle('is-active', Math.abs(target - clamped) <= 2);
    }
  }

  if (compareRange) {
    compareRange.addEventListener('input', () => setComparePos(compareRange.value));
    for (const btn of presetButtons) {
      btn.addEventListener('click', () => setComparePos(btn.dataset.comparePos));
    }
  }

  /* 4. Interactive Demo Showcase Tabs + Pause/Play GIF Controls (WCAG 2.2.2) */
  const tablist = document.getElementById('demoTablist');
  const tabs = tablist ? [...tablist.querySelectorAll('[role="tab"]')] : [];
  const panels = [...document.querySelectorAll('.demo-panel[role="tabpanel"]')];

  function hydratePanelMedia(panel) {
    const img = panel.querySelector('img[data-gif]');
    const btn = panel.querySelector('.demo-pause-btn');
    if (!img || img.dataset.hydrated) return;
    img.dataset.hydrated = 'true';
    const startPaused = prefersReducedMotion;
    img.src = startPaused ? img.dataset.poster : img.dataset.gif;
    img.dataset.playing = String(!startPaused);
    if (btn) {
      const labelEl = btn.querySelector('.pause-label');
      if (labelEl) labelEl.textContent = startPaused ? 'Reproduzir' : 'Pausar';
      btn.setAttribute('aria-label', startPaused ? 'Reproduzir animação' : 'Pausar animação');
      btn.dataset.state = startPaused ? 'paused' : 'playing';
    }
  }

  function selectDemoTab(nextTab, { focus = false } = {}) {
    if (!nextTab) return;
    for (const tab of tabs) {
      const selected = tab === nextTab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    const targetId = nextTab.getAttribute('data-panel-id');
    for (const panel of panels) {
      const isMatch = panel.id === targetId;
      if (isMatch) {
        panel.hidden = false;
        panel.tabIndex = 0;
        hydratePanelMedia(panel);
      } else {
        panel.hidden = 'until-found';
        panel.removeAttribute('tabindex');
      }
    }
    if (focus) {
      nextTab.focus();
      nextTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  if (tabs.length && panels.length) {
    // Hydrate initially active panel only so hidden GIFs don't compete with Hero LCP
    const initialPanel = panels.find((p) => !p.hidden) || panels[0];
    if (initialPanel) hydratePanelMedia(initialPanel);

    for (const tab of tabs) {
      tab.addEventListener('click', () => selectDemoTab(tab));
      tab.addEventListener('keydown', (e) => {
        const idx = tabs.indexOf(tab);
        let nextIdx = -1;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabs.length - 1;
        if (nextIdx >= 0) {
          e.preventDefault();
          selectDemoTab(tabs[nextIdx], { focus: true });
        }
      });
    }

    // Keep tabs synced if browser find-in-page reveals a hidden="until-found" panel
    document.addEventListener('beforematch', (e) => {
      const matchedPanel = e.target.closest?.('.demo-panel[role="tabpanel"]');
      if (!matchedPanel) return;
      const matchingTab = tabs.find((t) => t.getAttribute('data-panel-id') === matchedPanel.id);
      if (matchingTab) selectDemoTab(matchingTab);
    });

    // Pause / Play GIF toggle (NO aria-pressed when label text toggles, per WCAG guidance)
    document.querySelectorAll('.demo-pause-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const panel = btn.closest('.demo-panel');
        const img = panel?.querySelector('img[data-gif]');
        if (!img) return;
        const currentlyPlaying = img.dataset.playing === 'true';
        const nextPlaying = !currentlyPlaying;
        img.dataset.playing = String(nextPlaying);
        img.src = nextPlaying ? img.dataset.gif : img.dataset.poster;
        const labelEl = btn.querySelector('.pause-label');
        if (labelEl) labelEl.textContent = nextPlaying ? 'Pausar' : 'Reproduzir';
        btn.setAttribute('aria-label', nextPlaying ? 'Pausar animação' : 'Reproduzir animação');
        btn.dataset.state = nextPlaying ? 'playing' : 'paused';
      });
    });
  }

  /* 5. Global Lightbox <dialog> (Modern Web Guidance + Safari/Legacy Fallbacks) */
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const lightboxClose = document.getElementById('lightboxClose');

  function closeLightboxGracefully() {
    if (!lightbox || !lightbox.open) return;
    if (prefersReducedMotion) {
      lightbox.close();
      return;
    }
    lightbox.dataset.closing = 'true';
    const anims = lightbox.getAnimations ? lightbox.getAnimations({ subtree: true }) : [];
    if (!anims.length) {
      delete lightbox.dataset.closing;
      lightbox.close();
      return;
    }
    Promise.race([
      Promise.allSettled(anims.map((a) => a.finished)),
      new Promise((r) => setTimeout(r, 320)),
    ]).then(() => {
      delete lightbox.dataset.closing;
      if (lightbox.open) lightbox.close();
    });
  }

  if (lightbox && lightboxImg && lightboxTitle) {
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-lightbox-src]');
      if (!trigger) return;
      const src = trigger.dataset.lightboxSrc;
      const title = trigger.dataset.lightboxTitle || 'Prévia do ChessTranslate Desktop';
      const alt = trigger.dataset.lightboxAlt || title;
      if (!src) return;
      delete lightbox.dataset.closing;
      lightboxTitle.textContent = title;
      lightboxImg.src = src;
      lightboxImg.alt = alt;
      lightbox.showModal();
    });

    lightboxClose?.addEventListener('click', closeLightboxGracefully);

    lightbox.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeLightboxGracefully();
    });

    lightbox.addEventListener('close', () => {
      delete lightbox.dataset.closing;
      lightbox.returnValue = '';
    });

    // Fallback for browsers without <dialog closedby="any"> (e.g., Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      lightbox.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, lightbox);
      });
      lightbox.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, lightbox)) closeLightboxGracefully();
      });
    }
  }

  /* 6. FAQ Expand / Collapse All Toggle */
  const faqList = document.getElementById('faqList');
  const faqToggleAllBtn = document.getElementById('faqToggleAllBtn');
  if (faqList && faqToggleAllBtn) {
    const items = [...faqList.querySelectorAll('details')];
    const syncFaqButton = () => {
      const allOpen = items.length > 0 && items.every((d) => d.open);
      faqToggleAllBtn.setAttribute('aria-expanded', String(allOpen));
      faqToggleAllBtn.textContent = allOpen ? 'Recolher todas' : 'Expandir todas';
    };
    faqToggleAllBtn.addEventListener('click', () => {
      const expand = faqToggleAllBtn.getAttribute('aria-expanded') !== 'true';
      for (const d of items) d.open = expand;
      syncFaqButton();
    });
    faqList.addEventListener('toggle', syncFaqButton, { capture: true });
    syncFaqButton();
  }

  /* 7. Copy SHA-256 Hash */
  const shaCopyBtn = document.getElementById('shaCopyBtn');
  if (shaCopyBtn) {
    const fullHash = shaCopyBtn.dataset.hash || '';
    shaCopyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(fullHash);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = fullHash;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      const prev = shaCopyBtn.textContent;
      shaCopyBtn.textContent = 'Copiado!';
      setTimeout(() => {
        shaCopyBtn.textContent = prev;
      }, 1800);
    });
  }

  /* 8. Progressive Compositor-Only Scroll Reveals */
  if (!prefersReducedMotion && 'IntersectionObserver' in window) {
    document.documentElement.classList.add('has-reveal');
    const revealItems = [...document.querySelectorAll('[data-reveal]')];
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -32px 0px' }
    );
    for (const el of revealItems) revealObserver.observe(el);
  }
})();

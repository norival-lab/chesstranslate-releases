(() => {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const I18N = window.SITE_I18N || { supported: ['pt-BR'], normalizeLang: () => 'pt-BR', dicts: {} };
  const STORAGE_KEY = 'ct_site_lang';
  let currentLang = 'pt-BR';
  let changelogData = null;

  const tr = (key, vars = null) => {
    const dict = I18N.dicts[currentLang] || I18N.dicts['pt-BR'] || {};
    const fb = I18N.dicts['pt-BR'] || {};
    let str = dict[key] !== undefined ? dict[key] : (fb[key] !== undefined ? fb[key] : key);
    if (vars && typeof vars === 'object') {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  };

  /* Safe lightweight rich-text parser (**bold**, _italic_, `code`) — ZERO innerHTML */
  function renderSafeRichText(target, rawText) {
    target.textContent = '';
    const src = String(rawText || '');
    const re = /(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_)/g;
    let lastIdx = 0;
    let m;
    while ((m = re.exec(src)) !== null) {
      if (m.index > lastIdx) {
        target.appendChild(document.createTextNode(src.slice(lastIdx, m.index)));
      }
      const tok = m[0];
      let node;
      if (tok.startsWith('**')) {
        node = document.createElement('strong');
        node.textContent = tok.slice(2, -2);
      } else if (tok.startsWith('`')) {
        node = document.createElement('code');
        node.className = 'mono';
        node.textContent = tok.slice(1, -1);
      } else {
        node = document.createElement('em');
        node.textContent = tok.slice(1, -1);
      }
      target.appendChild(node);
      lastIdx = re.lastIndex;
    }
    if (lastIdx < src.length) {
      target.appendChild(document.createTextNode(src.slice(lastIdx)));
    }
  }

  function resolveInitialLang() {
    try {
      const qs = new URLSearchParams(window.location.search);
      const fromUrl = I18N.normalizeLang(qs.get('lang'));
      if (fromUrl) return fromUrl;
    } catch {
      // ignore
    }
    try {
      const stored = I18N.normalizeLang(window.localStorage.getItem(STORAGE_KEY));
      if (stored) return stored;
    } catch {
      // ignore
    }
    const navLang = I18N.normalizeLang(navigator.language || '');
    return navLang || 'pt-BR';
  }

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
  const syncMobileMenuAria = () => {
    if (!mobileMenuBtn) return;
    const open = mobileMenuBtn.getAttribute('aria-expanded') === 'true';
    mobileMenuBtn.setAttribute('aria-label', tr(open ? 'nav.menuClose' : 'nav.menuOpen'));
  };
  if (mobileMenuBtn && mobileNav) {
    const setMenuOpen = (open) => {
      mobileMenuBtn.setAttribute('aria-expanded', String(open));
      mobileNav.hidden = !open;
      syncMobileMenuAria();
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

  /* 4. Reusable Accessible Tab Controller (Feature Explorer + Animated Demos) */
  function syncPauseButtonLabel(btn) {
    if (!btn) return;
    const paused = btn.dataset.state === 'paused';
    const labelEl = btn.querySelector('.pause-label');
    if (labelEl) labelEl.textContent = tr(paused ? 'demo.play' : 'demo.pause');
    btn.setAttribute('aria-label', tr(paused ? 'demo.playAria' : 'demo.pauseAria'));
  }

  function hydrateDemoPanelMedia(panel) {
    const img = panel.querySelector('img[data-gif]');
    const btn = panel.querySelector('.demo-pause-btn');
    if (!img || img.dataset.hydrated) return;
    img.dataset.hydrated = 'true';
    const startPaused = prefersReducedMotion;
    img.src = startPaused ? img.dataset.poster : img.dataset.gif;
    img.dataset.playing = String(!startPaused);
    if (btn) {
      btn.dataset.state = startPaused ? 'paused' : 'playing';
      syncPauseButtonLabel(btn);
    }
  }

  function initTabs(tablistEl, panelSelector, { onSelect } = {}) {
    const tabButtons = tablistEl ? [...tablistEl.querySelectorAll('[role="tab"]')] : [];
    const tabPanels = [...document.querySelectorAll(panelSelector)];
    if (!tabButtons.length || !tabPanels.length) return null;

    const selectTab = (nextTab, { focus = false, scrollTab = true } = {}) => {
      if (!nextTab) return;
      for (const tab of tabButtons) {
        const selected = tab === nextTab;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
      }
      const targetId = nextTab.getAttribute('data-panel-id');
      let activePanel = null;
      for (const panel of tabPanels) {
        const isMatch = panel.id === targetId;
        if (isMatch) {
          panel.hidden = false;
          panel.tabIndex = 0;
          activePanel = panel;
        } else {
          panel.hidden = 'until-found';
          panel.removeAttribute('tabindex');
        }
      }
      if (activePanel && typeof onSelect === 'function') onSelect(activePanel, nextTab);
      if (scrollTab) {
        nextTab.scrollIntoView({ block: 'nearest', inline: 'nearest', container: 'nearest' });
      }
      if (focus) nextTab.focus();
    };

    const initialPanel = tabPanels.find((p) => !p.hidden) || tabPanels[0];
    if (initialPanel && typeof onSelect === 'function') {
      const initialTab = tabButtons.find((t) => t.getAttribute('data-panel-id') === initialPanel.id) || tabButtons[0];
      onSelect(initialPanel, initialTab);
    }

    for (const tab of tabButtons) {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', (e) => {
        const idx = tabButtons.indexOf(tab);
        let nextIdx = -1;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabButtons.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabButtons.length - 1;
        if (nextIdx >= 0) {
          e.preventDefault();
          selectTab(tabButtons[nextIdx], { focus: true });
        }
      });
    }

    document.addEventListener('beforematch', (e) => {
      const matchedPanel = e.target.closest?.(panelSelector);
      if (!matchedPanel) return;
      const matchingTab = tabButtons.find((t) => t.getAttribute('data-panel-id') === matchedPanel.id);
      if (matchingTab) selectTab(matchingTab);
    });

    return { tabs: tabButtons, panels: tabPanels, selectTab };
  }

  const featureTabsCtrl = initTabs(document.getElementById('featureTablist'), '.feature-panel[role="tabpanel"]');
  initTabs(document.getElementById('demoTablist'), '.demo-panel[role="tabpanel"]', {
    onSelect: (panel) => hydrateDemoPanelMedia(panel),
  });

  const initialHash = (window.location.hash || '').replace(/^#/, '');
  if (featureTabsCtrl && initialHash && /^featPanel/.test(initialHash)) {
    const matchTab = featureTabsCtrl.tabs.find((t) => t.getAttribute('data-panel-id') === initialHash);
    if (matchTab) {
      featureTabsCtrl.selectTab(matchTab, { scrollTab: true });
      document.getElementById('funcionalidades')?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  }

  document.querySelectorAll('.demo-pause-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const panel = btn.closest('.demo-panel');
      const img = panel?.querySelector('img[data-gif]');
      if (!img) return;
      const currentlyPlaying = img.dataset.playing === 'true';
      const nextPlaying = !currentlyPlaying;
      img.dataset.playing = String(nextPlaying);
      img.src = nextPlaying ? img.dataset.gif : img.dataset.poster;
      btn.dataset.state = nextPlaying ? 'playing' : 'paused';
      syncPauseButtonLabel(btn);
    });
  });

  /* 5. Global Lightbox <dialog> */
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
      const title = trigger.dataset.lightboxTitle || tr('lightbox.defaultTitle');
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

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      lightbox.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e, lightbox); });
      lightbox.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, lightbox)) closeLightboxGracefully();
      });
    }
  }

  /* 6. FAQ Expand / Collapse All Toggle */
  const faqList = document.getElementById('faqList');
  const faqToggleAllBtn = document.getElementById('faqToggleAllBtn');
  const syncFaqButton = () => {
    if (!faqList || !faqToggleAllBtn) return;
    const items = [...faqList.querySelectorAll('details')];
    const allOpen = items.length > 0 && items.every((d) => d.open);
    faqToggleAllBtn.setAttribute('aria-expanded', String(allOpen));
    faqToggleAllBtn.textContent = tr(allOpen ? 'faq.collapseAll' : 'faq.expandAll');
  };
  if (faqList && faqToggleAllBtn) {
    const items = [...faqList.querySelectorAll('details')];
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
      shaCopyBtn.textContent = tr('cta.copied');
      setTimeout(() => {
        shaCopyBtn.textContent = tr('cta.copyHash');
      }, 1800);
    });
  }

  /* 8. Changelog History (#atualizacoes) hydrated from ./changelog.json in active language */
  const changelogMount = document.getElementById('changelogMount');
  const formatDate = (iso) => {
    const raw = String(iso || '').slice(0, 10);
    const parts = raw.split('-');
    if (parts.length !== 3) return raw;
    if (currentLang === 'en') return `${parts[0]}-${parts[1]}-${parts[2]}`;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };
  const makeEl = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  };
  const buildReleaseGroup = (titleText, items, kind) => {
    const list = Array.isArray(items) ? items.filter((it) => it && (it.title || it.description)) : [];
    if (!list.length) return null;
    const col = makeEl('div', `cl-group cl-group--${kind}`);
    col.appendChild(makeEl('h4', 'cl-group-title', titleText));
    const ul = makeEl('ul', 'cl-list');
    for (const item of list) {
      const li = makeEl('li', 'cl-item');
      if (item.title) li.appendChild(makeEl('strong', 'cl-item-title', item.title));
      if (item.description) li.appendChild(makeEl('span', 'cl-item-desc', item.description));
      ul.appendChild(li);
    }
    col.appendChild(ul);
    return col;
  };

  const renderChangelog = (data, { allowScrollHash = false } = {}) => {
    if (!changelogMount || !Array.isArray(data?.releases) || !data.releases.length) return;
    const repo = data.repo || 'norival-lab/chesstranslate-releases';
    const latestVer = String(data.latestVersion || data.releases[0].version || '').replace(/^v/i, '');
    const latestInfo = data.latest || {};
    const frag = document.createDocumentFragment();
    const pickLocale = (rel) =>
      rel.locales?.[currentLang] || rel.locales?.en || rel.locales?.['pt-BR'] || {};

    const [latest, ...older] = data.releases;
    if (latest) {
      const ver = String(latest.version || '').replace(/^v/i, '');
      const loc = pickLocale(latest);
      const card = makeEl('article', 'changelog-featured');
      card.id = `v${ver}`;

      const top = makeEl('div', 'cl-head');
      const badges = makeEl('div', 'cl-badges');
      badges.appendChild(makeEl('span', 'cl-version-pill', `v${ver}`));
      if (ver === latestVer) badges.appendChild(makeEl('span', 'cl-status-pill', tr('cl.current')));
      if (latest.releasedAt) badges.appendChild(makeEl('span', 'cl-date', formatDate(latest.releasedAt)));
      top.appendChild(badges);

      const copyBtn = makeEl('button', 'cl-copy-link', tr('cl.copyLink'));
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', async () => {
        const shortCode = currentLang === 'pt-BR' ? 'pt' : currentLang;
        const shareUrl = `${window.location.origin}${window.location.pathname}?lang=${shortCode}#v${ver}`;
        try {
          await navigator.clipboard.writeText(shareUrl);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = shareUrl;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        copyBtn.textContent = tr('cl.copiedLink');
        setTimeout(() => { copyBtn.textContent = tr('cl.copyLink'); }, 1800);
      });
      top.appendChild(copyBtn);
      card.appendChild(top);

      if (loc.summary) card.appendChild(makeEl('p', 'cl-summary', loc.summary));

      const grid = makeEl('div', 'cl-grid');
      const featCol = buildReleaseGroup(tr('cl.features'), loc.features, 'feat');
      const fixCol = buildReleaseGroup(tr('cl.fixes'), loc.fixes, 'fix');
      if (featCol) grid.appendChild(featCol);
      if (fixCol) grid.appendChild(fixCol);
      if (grid.childNodes.length) card.appendChild(grid);

      if (latest.sitePreview?.src) {
        const fig = makeEl('figure', 'cl-preview');
        const btn = makeEl('button', 'cl-preview-btn');
        btn.type = 'button';
        btn.dataset.lightboxSrc = latest.sitePreview.src;
        btn.dataset.lightboxTitle = loc.previewTitle || latest.sitePreview.title || `v${ver}`;
        btn.dataset.lightboxAlt = loc.previewCaption || latest.sitePreview.alt || btn.dataset.lightboxTitle;
        const img = makeEl('img', 'cl-preview-img');
        img.src = latest.sitePreview.src;
        img.alt = btn.dataset.lightboxAlt;
        img.loading = 'lazy';
        btn.appendChild(img);
        fig.appendChild(btn);
        const cap = loc.previewCaption || latest.sitePreview.caption;
        if (cap) fig.appendChild(makeEl('figcaption', 'cl-preview-caption', cap));
        card.appendChild(fig);
      }

      const actions = makeEl('div', 'cl-actions');
      if (latestInfo.downloadUrl) {
        const dl = makeEl('a', 'btn btn-gold btn-sm', tr('cl.downloadVer', { ver }));
        dl.href = latestInfo.downloadUrl;
        actions.appendChild(dl);
      }
      const ghLink = makeEl('a', 'btn btn-ghost-border btn-sm', tr('cl.viewGh'));
      ghLink.href = `https://github.com/${repo}/releases/tag/v${ver}`;
      ghLink.target = '_blank';
      ghLink.rel = 'noopener noreferrer';
      actions.appendChild(ghLink);
      card.appendChild(actions);
      frag.appendChild(card);
    }

    if (older.length) {
      const olderWrap = makeEl('div', 'changelog-older');
      olderWrap.appendChild(makeEl('h3', 'cl-older-heading', tr('cl.older')));
      for (const rel of older) {
        const ver = String(rel.version || '').replace(/^v/i, '');
        const loc = pickLocale(rel);
        const det = makeEl('details', 'changelog-accordion');
        det.id = `v${ver}`;

        const sum = makeEl('summary', 'cl-acc-summary');
        const left = makeEl('span', 'cl-acc-left');
        left.appendChild(makeEl('span', 'cl-version-pill cl-version-pill--muted', `v${ver}`));
        if (rel.releasedAt) left.appendChild(makeEl('span', 'cl-date', formatDate(rel.releasedAt)));
        if (loc.summary) left.appendChild(makeEl('span', 'cl-acc-excerpt', loc.summary));
        sum.appendChild(left);
        det.appendChild(sum);

        const body = makeEl('div', 'cl-acc-body');
        if (loc.summary) body.appendChild(makeEl('p', 'cl-summary cl-summary--compact', loc.summary));
        const grid = makeEl('div', 'cl-grid');
        const featCol = buildReleaseGroup(tr('cl.features'), loc.features, 'feat');
        const fixCol = buildReleaseGroup(tr('cl.fixes'), loc.fixes, 'fix');
        if (featCol) grid.appendChild(featCol);
        if (fixCol) grid.appendChild(fixCol);
        if (grid.childNodes.length) body.appendChild(grid);
        const ghOld = makeEl('a', 'cl-old-gh-link', tr('cl.viewOldGh', { ver }));
        ghOld.href = `https://github.com/${repo}/releases/tag/v${ver}`;
        ghOld.target = '_blank';
        ghOld.rel = 'noopener noreferrer';
        body.appendChild(ghOld);
        det.appendChild(body);
        olderWrap.appendChild(det);
      }
      frag.appendChild(olderWrap);
    }

    changelogMount.replaceChildren(frag);

    if (allowScrollHash) {
      const hash = (window.location.hash || '').replace(/^#/, '');
      if (hash && /^v\d+\.\d+\.\d+$/.test(hash)) {
        const target = document.getElementById(hash);
        if (target) {
          if (target.tagName === 'DETAILS') target.open = true;
          target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
        }
      }
    }
  };

  /* 9. Apply Selected Website Language */
  function applySiteLang(lang, { syncUrl = false } = {}) {
    currentLang = I18N.normalizeLang(lang) || 'pt-BR';
    document.documentElement.lang = currentLang;
    document.title = tr('meta.title');
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', tr('meta.description'));

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = tr(key);
    });
    document.querySelectorAll('[data-i18n-rich]').forEach((el) => {
      const key = el.getAttribute('data-i18n-rich');
      if (key) renderSafeRichText(el, tr(key));
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', tr(key));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria');
      if (key) el.setAttribute('aria-label', tr(key));
    });
    document.querySelectorAll('[data-i18n-lb-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-lb-title');
      if (key) el.dataset.lightboxTitle = tr(key);
    });

    document.querySelectorAll('.lang-btn[data-lang]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === currentLang));
    });

    syncFaqButton();
    syncMobileMenuAria();
    document.querySelectorAll('.demo-pause-btn').forEach(syncPauseButtonLabel);
    if (changelogData) renderChangelog(changelogData, { allowScrollHash: false });

    try {
      window.localStorage.setItem(STORAGE_KEY, currentLang);
    } catch {
      // ignore
    }
    if (syncUrl && window.history?.replaceState) {
      const shortCode = currentLang === 'pt-BR' ? 'pt' : currentLang;
      const url = new URL(window.location.href);
      url.searchParams.set('lang', shortCode);
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }

  document.querySelectorAll('.lang-btn[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applySiteLang(btn.dataset.lang, { syncUrl: true });
    });
  });

  // Apply initial language before changelog fetch
  applySiteLang(resolveInitialLang(), { syncUrl: false });

  if (changelogMount && window.location.protocol !== 'file:') {
    fetch('./changelog.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          changelogData = data;
          renderChangelog(data, { allowScrollHash: true });
        }
      })
      .catch(() => {});
  }

  /* 10. Progressive Compositor-Only Scroll Reveals */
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

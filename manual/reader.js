const main = document.querySelector('main');
const picker = document.getElementById('picker');
const notice = document.getElementById('notice');
const language = document.getElementById('language');
const english = document.documentElement.lang === 'en';
const opening = notice.textContent;
const failText = english ? 'The manual could not be displayed. Open the PDF above.'
                         : '매뉴얼을 표시할 수 없습니다. 위의 원본 PDF를 열어 주세요.';
const pageNumber = () => Number(/^#page-([1-9]\d*)$/.exec(location.hash)?.[1]);

function updateLanguageLink(n) {
  if (!language) return;
  language.hash = 'page-' + n;
  language.setAttribute('aria-label', english ? '한국어 사용 설명서 ' + n + '쪽' : 'English manual, page ' + n);
}

// Keep deep links usable even while PDF.js is loading or if the PDF fails.
updateLanguageLink(pageNumber() || 1);

async function openManual() {
  const { getDocument, GlobalWorkerOptions, TextLayer } = await import('./pdfjs/pdf.min.js');
  GlobalWorkerOptions.workerSrc = new URL('./pdfjs/pdf.worker.min.js', import.meta.url).href;
  const task = getDocument({ url: document.getElementById('pdf')?.href || 'ko.pdf', useWasm: false, isEvalSupported: false });
  task.onProgress = ({loaded,total}) => {
    if (total > 0) notice.textContent = opening + ' ' + (loaded/1000000).toFixed(1) + ' MB';
  };
  const pdf = await task.promise;
  const pages = [];
  picker.replaceChildren();
  for (let n = 1; n <= pdf.numPages; n++) {
    const box = document.createElement('section');
    box.id = 'page-' + n;
    box.setAttribute('aria-label', english ? 'Page ' + n : n + '쪽');
    box.tabIndex = -1;
    box.className = 'page';
    const loading = document.createElement('p');
    loading.className = 'loading';
    loading.textContent = english ? 'Loading page ' + n + '…' : n + '쪽 준비 중…';
    box.append(loading);
    main.append(box);
    picker.add(new Option(n + ' / ' + pdf.numPages, String(n)));
    pages.push({n,box,loading,version:0});
  }
  notice.hidden = true;
  picker.disabled = false;
  function showPage(n) {
    picker.value = String(n);
    updateLanguageLink(n);
  }
  function followHash() {
    const page = pages[pageNumber() - 1];
    if (page) {
      showPage(page.n);
      page.box.scrollIntoView();
    }
  }
  picker.onchange = () => {
    if (pageNumber() === Number(picker.value)) followHash();
    else location.hash = 'page-' + picker.value;
  };
  addEventListener('hashchange', followHash);
  followHash();
  const header = document.querySelector('header');
  let pending = false;
  function syncPage() {
    pending = false;
    // A tall phone can show two pages. Keep a page aligned under the header selected.
    const mid = Math.min(window.innerHeight / 2, header.offsetHeight + pages[0].box.offsetHeight / 2);
    const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
    let active = pages.find(p => p.box.getBoundingClientRect().bottom > mid);
    if (bottom) {
      const target = pages[pageNumber() - 1];
      active = target && target.box.getBoundingClientRect().top >= header.offsetHeight - 1
        ? target : pages[pages.length - 1];
    }
    if (active && picker.value !== String(active.n)) showPage(active.n);
  }
  addEventListener('scroll', () => {
    if (!pending) requestAnimationFrame(syncPage);
    pending = true;
  }, {passive:true});
  syncPage();

  // Keep the PDF's internal links. Only page destinations within this document are used.
  async function makeLinks(page, viewport) {
    const links = document.createElement('div');
    links.className = 'links';
    for (const annotation of await page.getAnnotations()) {
      if (annotation.subtype !== 'Link') continue;
      const dest = typeof annotation.dest === 'string' ? await pdf.getDestination(annotation.dest) : annotation.dest;
      if (!Array.isArray(dest) || dest[0] == null) continue;
      const to = 1 + (Number.isInteger(dest[0]) ? dest[0] : await pdf.getPageIndex(dest[0]));
      if (to < 1 || to > pdf.numPages) continue;
      const [x,y,u,v] = viewport.convertToViewportRectangle(annotation.rect);
      const link = document.createElement('a');
      link.href = '#page-' + to;
      link.setAttribute('aria-label', english
        ? (to === 2 ? 'Go to contents' : 'Go to page ' + to)
        : (to === 2 ? '목차로 이동' : to + '쪽으로 이동'));
      Object.assign(link.style, {
        left: Math.min(x,u) / viewport.width * 100 + '%', top: Math.min(y,v) / viewport.height * 100 + '%',
        width: Math.abs(x-u) / viewport.width * 100 + '%', height: Math.abs(y-v) / viewport.height * 100 + '%'
      });
      links.append(link);
    }
    return links;
  }

  // Rasterise only the visible spread and adjacent pages to bound mobile memory usage.
  function release(state) {
    state.version++;
    state.render?.cancel();
    state.render = null;
    const canvas = state.box.querySelector('canvas');
    if (canvas) { canvas.width = 0; canvas.height = 0; }
    state.box.replaceChildren(state.loading);
    state.page?.cleanup();
  }
  async function display(state) {
    const version = ++state.version;
    try {
      const page = await pdf.getPage(state.n);
      if (version !== state.version) return;
      state.page = page;
      const width = state.box.getBoundingClientRect().width;
      const scale = width / page.getViewport({scale:1}).width;
      const viewport = page.getViewport({scale});
      const density = Math.min(3, Math.max(2, window.devicePixelRatio), 1860 / width);
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.width = Math.ceil(viewport.width * density);
      canvas.height = Math.ceil(viewport.height * density);
      state.render = page.render({canvas,viewport,transform:[density,0,0,density,0,0]});
      await state.render.promise;
      if (version !== state.version) return;
      state.box.replaceChildren(canvas);
      state.render = null;
      const text = document.createElement('div');
      text.className = 'text';
      text.style.setProperty('--total-scale-factor', scale);
      state.box.append(text);
      const layer = new TextLayer({textContentSource:page.streamTextContent(),container:text,viewport});
      const [links] = await Promise.all([makeLinks(page,viewport), layer.render()]);
      if (version === state.version) state.box.append(links);
    } catch (error) {
      if (version === state.version) {
        state.loading.textContent = failText;
        console.error(error);
      }
    }
  }
  const visible = new Set();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const state = pages[Number(entry.target.id.slice(5))-1];
      if (entry.isIntersecting) {
        visible.add(state);
        display(state);
      } else if (visible.delete(state)) release(state);
    }
  }, {rootMargin:'550px 0px'});
  for (const page of pages) observer.observe(page.box);
  let width = main.clientWidth, timer;
  addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (width === main.clientWidth) return;
      const active = pages[Number(picker.value)-1];
      width = main.clientWidth;
      for (const state of visible) {release(state);display(state);}
      active.box.scrollIntoView();
    },180);
  });
}
openManual().catch(error => {
  notice.hidden = false;
  notice.textContent = failText;
  console.error(error);
});

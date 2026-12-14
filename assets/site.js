'use strict';
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const menu = $('.menu'), nav = $('nav'), header = $('header');
const openMenuLabel = menu.getAttribute('aria-label');
const language = $('.language');
const languagePath = language?.getAttribute('href');
function matchSection() {
  if (!language) return;
  const hash = document.getElementById(location.hash.slice(1)) ? location.hash : '';
  language.setAttribute('href', languagePath + hash);
}
window.addEventListener('hashchange', matchSection);
matchSection();
function setOpen(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open && menu.dataset.close ? menu.dataset.close : openMenuLabel);
  nav.classList.toggle('open', open);
}
menu.onclick = () => {
  const open = !nav.classList.contains('open');
  setOpen(open);
  if (open) nav.querySelector('a').focus({preventScroll:true});
};
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setOpen(false);
    menu.focus();
  }
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setOpen(false);
});
header.addEventListener('focusout', event => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) setOpen(false);
});
const notes = $('#notes'), toggle = $('.template');
const showTemplate = toggle.firstChild.textContent;
toggle.onclick = () => {
  notes.hidden = !notes.hidden;
  toggle.setAttribute('aria-expanded', String(!notes.hidden));
  toggle.firstChild.textContent = notes.hidden || !toggle.dataset.close ? showTemplate : toggle.dataset.close + ' ';
};
$('.copy').onclick = async () => {
  const field = $('textarea'), status = $('[role=status]');
  try {
    await navigator.clipboard.writeText(field.value);
    status.textContent = status.dataset.copied;
  } catch {
    field.focus();
    field.select();
    status.textContent = status.dataset.select;
  }
};
const steps = all('.steps article'), arts = all('.art'), labels = all('.path span');
const compact = matchMedia('(max-width:740px), (max-aspect-ratio:4/5) and (max-width:1050px)');
function layout() {
  arts.forEach((art,i) => {
    if (compact.matches) {
      art.setAttribute('aria-hidden','true');
      steps[i].prepend(art);
    } else $('.rig').append(art);
  });
}
layout();
compact.addEventListener('change', layout);
const hero = $('.hero'), intro = $('.intro'), pair = $('.pair'), progress = $('.progress');
const anchors = [...all('nav a').slice(0,3), $('.beta-link'), $('nav a[href="#feedback"]')];
const sections = anchors.map(a => $(a.hash));
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const clamp = x => Math.max(0,Math.min(x,1));
let queued = false, active = -1;
function draw() {
  queued = false;
  const vh = innerHeight, distance = document.documentElement.scrollHeight - vh;
  const frame = hero.getBoundingClientRect(), edge = pair.getBoundingClientRect().top;
  const current = steps.filter(s=>s.getBoundingClientRect().top < vh*.54).length - 1;
  let chapter = sections.filter(s=>s.getBoundingClientRect().top < vh*.38).length-1;
  if (scrollY >= distance-2 || (chapter === 3 && location.hash === '#feedback')) chapter = sections.length-1;
  header.classList.toggle('solid',scrollY>35);
  progress.style.setProperty('--read',clamp(scrollY / Math.max(distance,1)));
  if (active !== chapter) {
    active = chapter;
    anchors.forEach((a,i) => i === active ? a.setAttribute('aria-current','location') : a.removeAttribute('aria-current'));
  }
  arts.forEach((art,i) => {
    art.classList.toggle('active',i===Math.max(current,0));
    labels[i].classList.toggle('active',i===Math.max(current,0));
  });
  if (reduced.matches) return;
  if (frame.bottom >= -50) {
    const t = clamp(scrollY / frame.height);
    intro.style.setProperty('--rise',(-t*frame.height*.12)+'px');
    intro.style.setProperty('--opacity',clamp(1.3-t*2));
  }
  pair.style.setProperty('--split', (clamp((edge/vh-.46)*1.9)**2 * innerWidth*.09)+'px');
}
function schedule() {
  if (!queued) requestAnimationFrame(draw);
  queued = true;
}
window.addEventListener('scroll',schedule,{passive:true});
window.addEventListener('resize',schedule);
window.addEventListener('hashchange',schedule);
reduced.addEventListener('change',schedule);
new ResizeObserver(schedule).observe(document.body);
draw();
const reveal = new IntersectionObserver(entries => {
  entries.forEach(entry=>{
    if (entry.isIntersecting) {
      entry.target.classList.add('in');
      reveal.unobserve(entry.target);
    }
  });
},{threshold:.12});
all('.reveal').forEach(item=>reveal.observe(item));

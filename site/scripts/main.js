// Kompi landing page: waitlist forms, the hero demo and a few reveal effects.
// Without JavaScript, or with reduced motion, the page shows static frames.

const motionOK = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (motionOK) document.documentElement.classList.add('motion');

/* ---------- Waitlist ---------- */

for (const form of document.querySelectorAll('[data-waitlist]')) {
  const status = form.querySelector('.waitlist__status');
  const button = form.querySelector('button');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    status.className = 'waitlist__status';
    status.textContent = '› saving…';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      if (!response.ok) throw new Error(`waitlist responded ${response.status}`);
      form.reset();
      status.textContent = '✓ you’re on the list. we’ll email you when it’s your turn.';
      status.classList.add('is-ok');
    } catch {
      status.textContent = '× couldn’t save that. try again in a minute.';
      status.classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  });
}

for (const link of document.querySelectorAll('[data-focus-email]')) {
  link.addEventListener('click', (event) => {
    const input = document.querySelector('#email-hero');
    event.preventDefault();
    input.closest('form').scrollIntoView({ behavior: motionOK ? 'smooth' : 'auto', block: 'center' });
    input.focus({ preventScroll: true });
  });
}

/* ---------- Reveal on scroll ---------- */

const revealed = new Map();
const revealObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('is-visible');
    revealed.get(entry.target)?.();
    revealObserver.unobserve(entry.target);
  }
}, { threshold: 0.35 });

for (const element of document.querySelectorAll('[data-reveal]')) revealObserver.observe(element);

// "Just talk" phrases type themselves in, one after another. The untyped rest keeps its
// space so nothing reflows while typing.
const phrases = document.querySelector('[data-phrases]');
if (motionOK && phrases) {
  const chips = [...phrases.querySelectorAll('li > span')].map((span) => {
    const text = span.textContent;
    const typed = document.createElement('span');
    const rest = document.createElement('span');
    rest.className = 'rest';
    rest.textContent = text;
    span.replaceChildren(typed, rest);
    return { text, typed, rest };
  });

  revealed.set(phrases, () => {
    chips.forEach((chip, index) => {
      let length = 0;
      const step = () => {
        length += 1;
        chip.typed.textContent = chip.text.slice(0, length);
        chip.rest.textContent = chip.text.slice(length);
        if (length < chip.text.length) setTimeout(step, 26);
      };
      setTimeout(step, index * 150);
    });
  });
}

/* ---------- Hero demo ---------- */

const demo = document.querySelector('#demo');
if (motionOK && demo) startDemo(demo);

function startDemo(figure) {
  const screen = figure.querySelector('.screen');
  const status = figure.querySelector('[data-status]');
  const mic = figure.querySelector('[data-mic]');
  const appName = figure.querySelector('[data-app-name]');
  const browser = figure.querySelector('[data-browser]');
  const url = figure.querySelector('[data-url]');
  const page = figure.querySelector('[data-page]');
  const scroller = figure.querySelector('[data-scroll]');
  const firefox = figure.querySelector('[data-target="firefox"]');
  const cursor = figure.querySelector('[data-cursor]');
  const toggle = figure.querySelector('[data-demo-toggle]');

  class Stopped extends Error {}
  let run = 0;
  let userPaused = false;
  let offscreen = true;

  const isPaused = () => userPaused || offscreen;

  // Waits `ms` of unpaused time. onFrame receives the elapsed milliseconds of each frame.
  const wait = (id, ms, onFrame) => new Promise((resolve, reject) => {
    let left = ms;
    let last = performance.now();
    const tick = (now) => {
      if (id !== run) return reject(new Stopped());
      const elapsed = Math.min(now - last, 100);
      last = now;
      if (!isPaused()) {
        left -= elapsed;
        onFrame?.(elapsed);
      }
      if (left <= 0) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  const say = (text, state = '') => {
    status.textContent = text;
    status.className = `kompi-pill__text ${state}`.trim();
  };

  const type = async (id, element, text, speed) => {
    element.classList.add('is-typing');
    for (let length = 1; length <= text.length; length += 1) {
      element.textContent = text.slice(0, length);
      await wait(id, speed);
    }
  };

  const setMic = (on) => {
    mic.textContent = on ? 'mic on' : 'mic off';
    mic.classList.toggle('is-off', !on);
  };

  const pointAt = (element, fx = 0.5, fy = 0.5) => {
    const frame = screen.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return [box.left - frame.left + box.width * fx, box.top - frame.top + box.height * fy];
  };

  const placeCursor = ([x, y], ms) => {
    screen.style.setProperty('--move', `${ms}ms`);
    screen.style.setProperty('--cx', `${x}px`);
    screen.style.setProperty('--cy', `${y}px`);
  };

  const glide = async (id, point, ms) => {
    screen.classList.add('is-moving');
    placeCursor(point, ms);
    await wait(id, ms + 160);
    screen.classList.remove('is-moving');
  };

  const click = async (id) => {
    cursor.classList.remove('is-clicking');
    void cursor.offsetWidth;
    cursor.classList.add('is-clicking');
    await wait(id, 240);
  };

  const reset = () => {
    const { width, height } = screen.getBoundingClientRect();
    placeCursor([width * 0.68, height * 0.6], 0);
    browser.classList.remove('is-open');
    page.classList.remove('is-loaded');
    firefox.classList.remove('is-hover', 'is-bounce');
    scroller.style.transform = '';
    url.textContent = '';
    url.classList.remove('is-typing');
    appName.textContent = 'Finder';
    setMic(false);
    say('› press ⌃⌥o and talk');
  };

  const play = async (id) => {
    reset();
    await wait(id, 1400);

    setMic(true);
    say('› listening', 'is-typing');
    await wait(id, 1200);
    await type(id, status, '› “abre firefox y pon youtube”', 42);
    await wait(id, 450);

    say('› opening youtube in firefox');
    await glide(id, pointAt(firefox, 0.5, 0.45), 650);
    firefox.classList.add('is-hover');
    await wait(id, 120);
    await click(id);
    firefox.classList.replace('is-hover', 'is-bounce');
    appName.textContent = 'Firefox';
    browser.classList.add('is-open');
    await wait(id, 460);

    await glide(id, pointAt(url.parentElement, 0.25, 0.5), 520);
    await click(id);
    await type(id, url, 'youtube.com', 45);
    url.classList.remove('is-typing');
    page.classList.add('is-loaded');
    await wait(id, 350);

    const { width, height } = screen.getBoundingClientRect();
    say('✓ done · 2.3s', 'is-ok');
    await glide(id, [width * 0.78, height * 0.56], 600);
    await wait(id, 1800);

    say('› listening', 'is-typing');
    await wait(id, 900);
    await type(id, status, '› “scroll down slowly”', 42);
    await wait(id, 300);

    say('› scrolling down slowly');
    let offset = 0;
    await wait(id, 2400, (elapsed) => {
      offset += elapsed * width * 0.0001;
      scroller.style.transform = `translateY(${-offset}px)`;
    });

    say('› “stop”');
    await wait(id, 260);
    say('■ stopped · nothing else runs', 'is-ok');
    await wait(id, 2200);
    setMic(false);
    say('› mic off');
    await wait(id, 1200);
  };

  const loop = async () => {
    const id = run;
    try {
      while (id === run) await play(id);
    } catch (error) {
      if (!(error instanceof Stopped)) throw error;
    }
  };

  const setUserPaused = (paused) => {
    userPaused = paused;
    figure.classList.toggle('is-paused', paused);
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.textContent = paused ? 'play demo' : 'pause demo';
  };

  const restart = () => {
    run += 1;
    setUserPaused(false);
    loop();
  };

  toggle.hidden = false;
  toggle.addEventListener('click', () => setUserPaused(!userPaused));

  new IntersectionObserver(([entry]) => {
    offscreen = !entry.isIntersecting;
  }).observe(screen);

  for (const link of document.querySelectorAll('[data-replay]')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      figure.scrollIntoView({ behavior: 'smooth', block: 'center' });
      figure.focus({ preventScroll: true });
      restart();
    });
  }

  restart();
}

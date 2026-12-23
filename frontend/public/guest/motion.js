const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)],
  reduce = matchMedia("(prefers-reduced-motion: reduce)"),
  home = $("#hero"),
  editor = $("#editor");
const title = $("#hero h1"),
  sky = $(".sky");
// The real title is also the loading mark. Never block navigation on image loading.
function opening() {
  const skip = () => home.removeAttribute("data-intro");
  if (reduce.matches || location.hash || scrollY > 0) {
    skip();
    return;
  }
  const controller = new AbortController();
  const finish = () => {
    skip();
    controller.abort();
  };
  const signal = controller.signal;
  for (const event of [
    "pointerdown",
    "wheel",
    "touchstart",
    "keydown",
    "scroll",
    "hashchange",
  ]) {
    addEventListener(event, finish, { passive: true, signal, once: true });
  }
  // CSS owns both phases, so slow script loading never replays the opening.
  const zoom = title
    .getAnimations?.()
    .find((a) => a.animationName === "settle");
  if (zoom) zoom.finished.then(finish, finish);
  else
    title.addEventListener(
      "animationend",
      (e) => {
        if (e.animationName === "settle") finish();
      },
      { signal },
    );
}
opening();
let mx = 0,
  my = 0,
  queued = false;
function restoreMotion() {
  if (reduce.matches) {
    home.removeAttribute("data-intro");
    sky.style.transform = "";
    title.style.translate = "";
  }
  queue();
}
reduce.addEventListener("change", restoreMotion);
function sync() {
  queued = false;
  const y = scrollY, h = editor.offsetTop, hdr = $("header");
  // Round the leading edge during the overlap and flatten it as it reaches the top.
  const remaining = Math.max(0, h - y);
  editor.style.setProperty("--overlap", Math.round(remaining * .45) + "px");
  home.inert = remaining <= 0;
  if (!reduce.matches && remaining > 0) {
    sky.style.transform = "translate3d(" + mx * 8 + "px," + my * 4 + "px,0) scale(1.018)";
    title.style.translate = -mx * 5 + "px " + -my * 3 + "px";
  }
  syncPrivacy();
  const guide = $("#guide").getBoundingClientRect().top;
  const bottom = y + innerHeight >= document.body.scrollHeight - 2;
  const tab =
    bottom || $("#why").getBoundingClientRect().top < innerHeight * 0.37
      ? 3
      : guide < innerHeight * 0.37
        ? 2
        : y > h * 0.62
          ? 1
          : 0;
  hdr.classList.toggle("paper", y > h - 46 && guide > 46);
  hdr.classList.toggle("ink", guide <= 46 || (y >= h - hdr.offsetHeight && y <= h - 46));
  $("nav i").style.transform = "translateX(" + tab * 100 + "%)";
  all("nav a").forEach((a, i) =>
    i == tab
      ? a.setAttribute("aria-current", "location")
      : a.removeAttribute("aria-current"),
  );
}
function queue() {
  if (!queued) {
    queued = true;
    requestAnimationFrame(sync);
  }
}
addEventListener("scroll", queue, { passive: true });
let resizeTimer;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    sync();
  }, 160);
});
addEventListener(
  "pointermove",
  (e) => {
    if (reduce.matches) return;
    let eyes = $(".eyes"),
      b = eyes.getBoundingClientRect(),
      x = e.clientX - b.left - b.width / 2,
      y = e.clientY - b.top - b.height / 2,
      l = Math.hypot(x, y) + 40;
    eyes.style.setProperty("--x", (3 * x) / l + "px");
    eyes.style.setProperty("--y", (4 * y) / l + "px");
    if (e.pointerType === "touch" || scrollY > 0) return;
    mx = e.clientX / innerWidth - 0.5;
    my = e.clientY / innerHeight - 0.5;
    queue();
  },
  { passive: true },
);
for (let button of all(".primary")) {
  let canv = button.querySelector("canvas"),
    ct = canv.getContext("2d"),
    id;
  function run(active) {
    cancelAnimationFrame(id);
    button.classList.toggle("active", active);
    if (reduce.matches) {
      button.style.background = active ? "#164fc5" : "";
      return;
    }
    let w = (canv.width = button.offsetWidth),
      h = (canv.height = button.offsetHeight),
      tiles = [];
    for (let x = 0; x < w; x += 5)
      for (let y = 0; y < h; y += 5)
        tiles.push([x, y, (x / w) * 0.44 + Math.random() * 0.56]);
    let st = performance.now();
    ct.fillStyle = "#164fc5";
    function draw(n) {
      let p = (n - st) / 340;
      ct.clearRect(0, 0, w, h);
      for (let [x, y, t] of tiles)
        if (active ? p >= t : p < t) ct.fillRect(x, y, 5, 5);
      if (p < 1) id = requestAnimationFrame(draw);
    }
    id = requestAnimationFrame(draw);
  }
  button.addEventListener("pointerenter", () => run(true));
  button.addEventListener("pointerleave", () => run(false));
  button.addEventListener("blur", () => run(false));
}
const sound = $("#sound");
let ac,
  gain,
  playing = false;
sound.onclick = () => {
  if (!ac) {
    ac = new AudioContext();
    gain = ac.createGain();
    gain.gain.value = 0;
    gain.connect(ac.destination);
    [110, 164.81, 220.32, 277.18, 329.68].forEach((hz, i) => {
      let o = ac.createOscillator(),
        v = ac.createGain(),
        l = ac.createOscillator(),
        m = ac.createGain();
      o.frequency.value = hz;
      l.frequency.value = 0.05 + i * 0.015;
      v.gain.value = 0.18 / (i + 1);
      m.gain.value = 0.12 / (i + 1);
      l.connect(m).connect(v.gain);
      o.connect(v).connect(gain);
      o.start();
      l.start();
    });
  }
  ac.resume();
  playing = !playing;
  gain.gain.setTargetAtTime(playing ? 0.25 : 0, ac.currentTime, 0.17);
  sound.setAttribute("aria-pressed", playing);
  sound.querySelector("span").textContent = playing ? "Sound on" : "Sound off";
};
document.addEventListener("visibilitychange", () => {
  if (ac && playing) document.hidden ? ac.suspend() : ac.resume();
});
const guide = $("#guide");
const slides = $("#slides");
const canvas = slides.querySelector("canvas");
const context = canvas.getContext("2d");
const strip = document.createElement("canvas");
const surface = strip.getContext("2d");
const notes = $(".guide-notes");
const steps = all(".guide-notes article");
const markers = all(".step-marker");
const playGuide = $("#play-guide");
const wrap = (index) => ((index % steps.length) + steps.length) % steps.length;
let position = 0;
let current = 0;
let pitch = 1;
let frame = 0, drag, transition, previousTime;
let elapsed = 0;
const dwell = 4400;
let visible = false;
let guidePlaying = !reduce.matches;
const artwork = steps.map((step) => {
  const image = new Image();
  image.onload = () => drawGuide();
  image.src = step.dataset.art;
  return image;
});

// Paint the three images as one continuous filmstrip, then bend its outer edges.
function drawGuide() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = Math.min(2, devicePixelRatio);
  const cardHeight = height - 88;
  const cardWidth = cardHeight * 16 / 9;
  pitch = cardWidth + width * .07;
  if (width === 0 || cardHeight <= 0) return;
  const pixels = Math.round(width * ratio);
  const rows = Math.round(height * ratio);
  if (canvas.width !== pixels || canvas.height !== rows) {
    canvas.width = strip.width = pixels;
    canvas.height = strip.height = rows;
  }
  surface.setTransform(ratio, 0, 0, ratio, 0, 0);
  surface.clearRect(0, 0, width, height);
  const middle = Math.round(position);
  const top = 52;
  markers.forEach((marker) => { marker.hidden = true; });
  for (let offset = -1; offset <= 2; offset++) {
    const index = wrap(middle + offset);
    const distance = middle + offset - position;
    const center = width / 2 + distance * pitch;
    const divider = center - pitch / 2;
    if (divider > 0 && divider < width) {
      const marker = markers[index];
      marker.hidden = false;
      marker.style.left = divider + "px";
      marker.style.opacity = Math.min(1, divider / 32, (width - divider) / 32);
    }
    const x = center - cardWidth / 2;
    if (x >= width || x + cardWidth <= 0) continue;
    const image = artwork[index];
    if (!image.naturalWidth) continue;
    surface.save();
    surface.beginPath();
    surface.roundRect(x, top, cardWidth, cardHeight, cardHeight / 2);
    surface.clip();
    const zoom = 1 + .12 * Math.min(1, Math.abs(distance));
    surface.drawImage(image, center - cardWidth * zoom / 2,
      top - cardHeight * (zoom - 1) / 2, cardWidth * zoom, cardHeight * zoom);
    surface.restore();
  }
  context.clearRect(0, 0, pixels, rows);
  const bend = reduce.matches ? 0 : Math.abs(Math.sin(position * Math.PI));
  if (bend < .01) {
    context.drawImage(strip, 0, 0);
    return;
  }
  const axis = (top + cardHeight / 2) * ratio;
  const stride = Math.ceil(pixels / 850);
  const maxBend = Math.min(.52, 70 / cardHeight);
  for (let x = 0; x < pixels; x += stride) {
    const edge = Math.abs(2 * x / pixels - 1);
    const stretch = 1 + bend * maxBend * edge ** 5;
    context.drawImage(strip, x, 0, stride, rows, x, axis * (1 - stretch), stride, rows * stretch);
  }
}
markers.forEach((marker, i) => {
  marker.dataset.label = "STEP " + String(i + 1).padStart(2, "0");
});
new ResizeObserver(drawGuide).observe(canvas);

// One playback clock for the pause between cards and the slide itself.
// Pausing preserves both the timer and the exact image position.
function stopFrame() {
  cancelAnimationFrame(frame);
  frame = 0;
  previousTime = undefined;
}
function scheduleSlide() {
  if (document.hidden || !visible || drag || (!guidePlaying && !transition?.manual)) {
    stopFrame();
  } else if (!frame) {
    frame = requestAnimationFrame(tick);
  }
}
function meter() {
  playGuide.style.setProperty("--elapsed", String(elapsed / dwell));
}
function updateCaption(index) {
  steps.forEach((step, i) => { step.inert = i !== wrap(index); });
}
function tick(time) {
  frame = 0;
  const delta = previousTime == null ? 0 : Math.min(100,time - previousTime);
  previousTime = time;
  if (transition) {
    const motion = transition;
    motion.age += delta;
    const t = Math.min(1, motion.age / 680);
    position = motion.from + (current - motion.from) * (.5 - .5 * Math.cos(t * Math.PI));
    if (t >= .5 && !motion.caption) {
      updateCaption(current);
      motion.caption = true;
    }
    if (t === 1) {
      position = current;
      transition = null;
    }
    drawGuide();
  } else if (guidePlaying) {
    elapsed += delta;
    if (elapsed >= dwell) showStep(current + 1);
    meter();
  }
  scheduleSlide();
}
function setPlaying(value) {
  guidePlaying = value;
  if (!guidePlaying && transition) transition.manual = false;
  const label = guidePlaying ? "Pause" : "Resume";
  playGuide.classList.toggle("paused", !guidePlaying);
  playGuide.querySelector("span").textContent = label;
  playGuide.setAttribute("aria-label", label + " guide");
  notes.setAttribute("aria-live", guidePlaying ? "off" : "polite");
  scheduleSlide();
}
setPlaying(guidePlaying);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  scheduleSlide();
}, { threshold: 0 }).observe(guide);
document.addEventListener("visibilitychange", scheduleSlide);
reduce.addEventListener("change", () => {
  setPlaying(false);
  showStep(current, true);
});
function showStep(target,manual=false) {
  elapsed = 0;
  meter();
  current = target;
  if (reduce.matches || target === position) {
    position = target;
    transition = null;
    updateCaption(target);
    drawGuide();
  } else {
    transition = {from: position, age: 0, manual};
  }
  scheduleSlide();
}
function navigateGuide(direction) {
  showStep(current + direction, true);
}
$("#prev").onclick = () => navigateGuide(-1);
$("#next").onclick = () => navigateGuide(1);
playGuide.onclick = () => setPlaying(!guidePlaying);
guide.addEventListener("focusin", event => {
  if (notes.contains(event.target) || (event.target === slides && slides.matches(":focus-visible"))) setPlaying(false);
});
guide.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  if (notes.contains(event.target)) slides.focus({preventScroll:true});
  navigateGuide(event.key === "ArrowRight" ? 1 : -1);
});
slides.onpointerdown = (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  drag = { id:event.pointerId, x:event.clientX, start:position };
  stopFrame();
  slides.setPointerCapture(event.pointerId);
};
slides.onpointermove = (event) => {
  if (drag?.id !== event.pointerId || reduce.matches) return;
  const delta = (drag.x - event.clientX) / pitch;
  if (Math.abs(delta * pitch) < 8) return;
  position = drag.start + Math.max(-1, Math.min(1, delta));
  drawGuide();
};
slides.onpointerup = (event) => {
  if (drag?.id !== event.pointerId) return;
  const dx = drag.x - event.clientX;
  const x = event.clientX - slides.getBoundingClientRect().left;
  const origin = Math.round(drag.start);
  position = Math.abs(dx) < 8 ? drag.start : position;
  drag = null;
  if (Math.abs(dx) > Math.min(45, pitch * .12)) {
    showStep(origin + Math.sign(dx), true);
  } else if (Math.abs(dx) < 8 && Math.abs(x - slides.clientWidth / 2) > pitch / 2) {
    navigateGuide(x < slides.clientWidth / 2 ? -1 : 1);
  } else if (Math.abs(dx) < 8) {
    drawGuide();
    scheduleSlide();
  } else showStep(current,true);
};
slides.onlostpointercapture = slides.onpointercancel = (event) => {
  if (drag?.id !== event.pointerId) return;
  position = drag.start;
  drag = null;
  drawGuide();
  scheduleSlide();
};
function replay(element, frames, duration) {
  if (reduce.matches || !element.animate) return;
  element
    .getAnimations()
    .filter((a) => a.id === "lesson")
    .forEach((a) => a.cancel());
  element.animate(frames, {
    id: "lesson",
    duration,
    easing: "cubic-bezier(.2,.78,.25,1)",
  });
}
for (const card of all(".monitor")) {
  card.addEventListener("pointermove", (e) => {
    if (reduce.matches || e.pointerType !== "mouse") return;
    const box = card.getBoundingClientRect();
    card.style.setProperty(
      "--spot-x",
      (100 * (e.clientX - box.left)) / box.width + "%",
    );
    card.style.setProperty(
      "--spot-y",
      (100 * (e.clientY - box.top)) / box.height + "%",
    );
  });
}
// Keep the examples independent of a visitor's text, including when returning to the editor.
const lessons = [
  {
    parts: ["I’m ", "Zoya Mir", ", a tutor at ", "Cedar College", "."],
    shorter: "I’m a tutor.",
  },
  {
    parts: ["Find a café near ", "12 Juniper Lane", ", Lahore."],
    shorter: "Find a café in Lahore.",
  },
  {
    parts: ["My password is ", "[fictional password]", ". I can’t log in."],
    shorter: "I can’t log in. What should I check?",
  },
];
const portrait = $(".monitor"),
  toggle = $("#hide-details"),
  text = $("#example-text"),
  choices = all(".story-options button");
let lesson = 0,
  hiddenDetails = false;
function renderLesson() {
  const item = lessons[lesson];
  choices.forEach((b, i) =>
    b.setAttribute("aria-pressed", String(i === lesson)),
  );
  $(".story-options").style.setProperty("--lesson", lesson);
  if (hiddenDetails) text.textContent = item.shorter;
  else
    text.replaceChildren(
      ...item.parts.map((s, i) => {
        if (i % 2 === 0) return s;
        const mark = document.createElement("mark");
        mark.textContent = s;
        return mark;
      }),
    );
  portrait.classList.toggle("shielded", hiddenDetails);
  toggle.textContent = hiddenDetails ? "Show original" : "Hide details";
  portrait.setAttribute(
    "aria-label",
    hiddenDetails ? "Show the original example" : "Hide details in the example",
  );
  replay(
    text,
    [
      { opacity: 0, transform: "translateY(50%)" },
      { opacity: 1, transform: "none", filter: "none" },
    ],
    360,
  );
}
const story = $(".privacy-story");
const privacy = $("#why");
let scrollLesson = -1;
function selectLesson(index) {
  if (index === lesson) return;
  lesson = index;
  hiddenDetails = false;
  renderLesson();
}
function syncPrivacy() {
  const bounds = privacy.getBoundingClientRect();
  if (bounds.top > innerHeight || bounds.bottom < 0) return;
  const padding = parseFloat(getComputedStyle(privacy).paddingTop);
  const travel = parseFloat(getComputedStyle(privacy, "::after").height);
  if (!travel || reduce.matches) {
    portrait.style.removeProperty("--reveal");
    return;
  }
  const distance = -bounds.top - padding;
  const reveal = Math.min(1,Math.max(0,(story.getBoundingClientRect().top / innerHeight - .1) * 1.35));
  portrait.style.setProperty("--reveal", reveal * 86 + "%");
  const index = Math.min(2,Math.max(0,Math.round(distance / travel * 2)));
  if (scrollLesson !== index) {
    scrollLesson = index;
    selectLesson(index);
  }
}
choices.forEach((button,i) => {
  button.onclick = () => selectLesson(i);
  button.onfocus = () => {
    if (button.matches(":focus-visible")) selectLesson(i);
  };
});
sync();
portrait.onclick = toggle.onclick = () => {
  hiddenDetails = !hiddenDetails;
  renderLesson();
};

const io = new IntersectionObserver(
  (entries) => {
    for (let e of entries)
      if (e.isIntersecting) {
        if (!reduce.matches)
          e.target.animate(
            [
              { opacity: 0, transform: "translateY(25px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 650, easing: "cubic-bezier(.18,.75,.25,1)" },
          );
        io.unobserve(e.target);
      }
  },
  { threshold: 0.16 },
);
all(
  ".guidehead,.chrome-row",
).forEach((el) => io.observe(el));

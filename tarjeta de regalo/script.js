const intro = document.querySelector("#intro");
const introControl = document.querySelector(".intro-control");
const startIntro = document.querySelector("#start-intro");
const audioStatus = document.querySelector("#audio-status");
const voice = document.querySelector("#audio-voz");
const catHead = document.querySelector(".cat-top");
const invitation = document.querySelector("#invitation");
const copyLocation = document.querySelector("#copy-location");
const locationStatus = document.querySelector("#location-status");
const button = document.querySelector("#confirm");
const outro = document.querySelector("#outro");
const confirmation = document.querySelector("#confirmation");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const mapsUrl = "https://maps.app.goo.gl/fndqtrE9hCGticX66";

let audioContext;
let analyser;
let samples;
let mouthFrame;
let watchdog;
let fallbackTimer;
let fallback = false;
let silenceSince = 0;
let mouthOpening = 0;
let previousMouthFrame = 0;
let phase = "idle";

function addConfetti(container, count) {
  const colors = ["#e77da4", "#e7bb67", "#f5bdd3", "#ffffff"];
  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement("span");
    piece.className = "confetti-piece";
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.backgroundColor = colors[i % colors.length];
    piece.style.setProperty("--size", `${3 + Math.random() * 4}px`);
    piece.style.setProperty("--duration", `${12 + Math.random() * 10}s`);
    piece.style.setProperty("--delay", `${-Math.random() * 20}s`);
    container.appendChild(piece);
  }
}

function setupAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;

  audioContext = new AudioContextClass();
  const audioAnalyser = audioContext.createAnalyser();
  audioAnalyser.fftSize = 1024;
  const source = audioContext.createMediaElementSource(voice);
  source.connect(audioAnalyser);
  audioAnalyser.connect(audioContext.destination);
  analyser = audioAnalyser;
  samples = new Float32Array(analyser.fftSize);
  audioContext.resume().catch(error => console.warn("No se pudo activar el analizador:", error));
}

function finishIntro() {
  if (phase !== "speaking") return;
  phase = "finished";
  window.clearInterval(watchdog);
  window.clearTimeout(fallbackTimer);
  window.cancelAnimationFrame(mouthFrame);
  mouthOpening = 0;
  catHead.style.transform = "";
  voice.pause();
  intro.classList.add("finished");
  intro.inert = true;
  invitation.inert = false;
}

function useFallback(reason) {
  if (phase !== "speaking" || fallback) return;
  fallback = true;
  console.warn("La voz no está disponible; continúa la animación:", reason);
  audioStatus.textContent = "La voz no está disponible; la invitación continuará.";
  window.clearInterval(watchdog);
  const duration = Number.isFinite(voice.duration) && voice.duration > 0 ? voice.duration : 24;
  const remaining = Math.min(60, Math.max(1, duration - voice.currentTime));
  voice.pause();
  fallbackTimer = window.setTimeout(finishIntro, remaining * 1000);
}

function animateMouth(now) {
  if (phase !== "speaking") return;
  let volume = 0;
  if (!fallback && analyser && audioContext.state === "running") {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    volume = Math.sqrt(sum / samples.length);
  }

  if (volume > 0.002) silenceSince = now;
  const noSignal = fallback || !analyser || now - silenceSince > 1500;
  const targetOpening = noSignal
    ? 0.2 + 0.5 * (1 + Math.sin(now / 230)) / 2
    : Math.min(1, Math.max(0, (volume - 0.012) / 0.12));
  const elapsed = Math.min(now - previousMouthFrame, 100);
  mouthOpening += (targetOpening - mouthOpening) * (1 - Math.exp(-elapsed / 55));
  if (targetOpening === 0 && mouthOpening < 0.01) mouthOpening = 0;
  previousMouthFrame = now;
  catHead.style.transform = `translateY(${-mouthOpening * 8}%)`;
  mouthFrame = window.requestAnimationFrame(animateMouth);
}

function beginSpeech() {
  if (phase !== "intro") return;
  phase = "speaking";
  intro.classList.add("speaking");
  silenceSince = performance.now();
  previousMouthFrame = silenceSince;
  if (!reducedMotion) mouthFrame = window.requestAnimationFrame(animateMouth);

  let lastPosition = voice.currentTime;
  let lastProgress = performance.now();
  watchdog = window.setInterval(() => {
    if (voice.currentTime > lastPosition + 0.01) {
      lastPosition = voice.currentTime;
      lastProgress = performance.now();
    }
    if (performance.now() - lastProgress > 5000 ||
        (analyser && audioContext.state !== "running" && performance.now() - silenceSince > 5000)) {
      useFallback("Reproducción bloqueada o interrumpida");
    }
  }, 1000);

  try {
    voice.muted = false;
    const playback = voice.play();
    if (playback) {
      playback.then(() => {
        if (fallback || phase === "finished") voice.pause();
      }).catch(error => useFallback(error));
    }
  } catch (error) {
    useFallback(error);
  }
}

startIntro.addEventListener("click", () => {
  if (phase !== "idle") return;
  phase = "intro";
  startIntro.disabled = true;
  introControl.hidden = true;

  try {
    setupAudio();
  } catch (error) {
    console.warn("No se pudo activar el analizador:", error);
  }

  try {
    voice.muted = true;
    const unlock = voice.play();
    if (unlock) {
      unlock.then(() => {
        if (phase === "intro") {
          voice.pause();
          voice.currentTime = 0;
          voice.muted = false;
        }
      }).catch(error => console.warn("No se pudo preparar la voz:", error));
    }
  } catch (error) {
    console.warn("No se pudo preparar la voz:", error);
  }

  if (reducedMotion) {
    intro.classList.add("approaching", "turning", "opening");
    beginSpeech();
    return;
  }

  window.setTimeout(() => intro.classList.add("approaching"), 700);
  window.setTimeout(() => intro.classList.add("turning"), 6000);
  window.setTimeout(() => intro.classList.add("opening"), 7600);
  window.setTimeout(beginSpeech, 11000);
});

voice.addEventListener("ended", () => {
  if (phase === "speaking" && !fallback) finishIntro();
});
voice.addEventListener("error", () => useFallback("Error al cargar el audio"));
voice.addEventListener("pause", () => {
  if (phase === "speaking" && !voice.ended && !fallback) {
    useFallback("La reproducción se pausó");
  }
});

copyLocation.addEventListener("click", async () => {
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("Portapapeles no disponible");
    await navigator.clipboard.writeText(mapsUrl);
  } catch (error) {
    console.warn("Se usará el método alternativo para copiar:", error);
    const field = document.createElement("textarea");
    field.value = mapsUrl;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.left = "-9999px";
    document.body.appendChild(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (copyError) {
      console.error("No se pudo copiar la ubicación:", copyError);
    } finally {
      field.remove();
      copyLocation.focus();
    }
    if (!copied) {
      locationStatus.textContent = "No se pudo copiar la ubicación. Inténtalo de nuevo.";
      return;
    }
  }
  locationStatus.textContent = "¡Ubicación copiada! Pégala donde quieras.";
});

invitation.inert = true;
if (!reducedMotion) {
  addConfetti(document.querySelector("#card-confetti"), 24);
  addConfetti(document.querySelector("#reveal-confetti"), 68);
  addConfetti(document.querySelector("#final-confetti"), 60);
}

button.addEventListener("click", () => {
  button.disabled = true;
  invitation.inert = true;
  outro.classList.add("active");
  outro.removeAttribute("aria-hidden");

  if (reducedMotion) {
    outro.classList.add("closing-doors", "celebrating");
    confirmation.textContent = "¡Asistencia confirmada!";
    return;
  }

  window.setTimeout(() => outro.classList.add("closing-doors"), 1800);
  window.setTimeout(() => {
    outro.classList.add("celebrating");
    confirmation.textContent = "¡Asistencia confirmada!";
  }, 5200);
});

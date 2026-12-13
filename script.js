(function () {
  "use strict";

  const startScreen = document.getElementById("start-screen");
  const startBtn = document.getElementById("start-btn");
  const mainScene = document.getElementById("main-scene");
  const photoFrame = document.getElementById("photo-frame");
  const mainPhoto = document.getElementById("main-photo");
  const photoPlaceholder = document.getElementById("photo-placeholder");
  const bgMusic = document.getElementById("bg-music");
  const muteBtn = document.getElementById("mute-btn");
  const mediaAlert = document.getElementById("media-alert");
  const canvas = document.getElementById("particles-canvas");

  let hasStarted = false;
  let photoMissing = false;
  let audioMissing = false;
  let isMuted = false;
  let fadeAnimationId = null;

  /* =========================================================
     Detección de archivos faltantes (foto.jpg / cancion.mp3)
     ========================================================= */
  function renderMediaAlert() {
    if (!hasStarted) {
      return;
    }

    const messages = [];
    if (photoMissing && audioMissing) {
      messages.push("No se encontraron foto.jpg ni cancion.mp3 en la misma carpeta.");
    } else if (photoMissing) {
      messages.push("No se encontró foto.jpg en la misma carpeta.");
    } else if (audioMissing) {
      messages.push("No se encontró cancion.mp3 en la misma carpeta o no se pudo reproducir.");
    }

    if (messages.length > 0) {
      mediaAlert.textContent = messages.join(" ");
      mediaAlert.hidden = false;
    } else {
      mediaAlert.textContent = "";
      mediaAlert.hidden = true;
    }
  }

  function markPhotoMissing() {
    if (photoMissing) {
      return;
    }
    photoMissing = true;
    mainPhoto.hidden = true;
    photoPlaceholder.hidden = false;
    renderMediaAlert();
  }

  function markPhotoLoaded() {
    photoMissing = false;
    mainPhoto.hidden = false;
    photoPlaceholder.hidden = true;
    renderMediaAlert();
  }

  function markAudioMissing() {
    if (audioMissing) {
      return;
    }
    audioMissing = true;
    muteBtn.hidden = true;
    renderMediaAlert();
  }

  mainPhoto.addEventListener("error", markPhotoMissing);
  mainPhoto.addEventListener("load", function () {
    if (mainPhoto.naturalWidth === 0) {
      markPhotoMissing();
    } else {
      markPhotoLoaded();
    }
  });

  if (mainPhoto.complete && mainPhoto.naturalWidth === 0) {
    markPhotoMissing();
  }

  bgMusic.addEventListener("error", markAudioMissing);
  if (bgMusic.error) {
    markAudioMissing();
  }

  /* =========================================================
     Música de fondo con entrada gradual y botón de silencio
     ========================================================= */
  function fadeInMusic() {
    if (fadeAnimationId !== null) {
      cancelAnimationFrame(fadeAnimationId);
      fadeAnimationId = null;
    }

    const targetVolume = 0.72;
    const durationMs = 3600;
    const startTime = performance.now();

    function step(now) {
      if (audioMissing || bgMusic.paused) {
        fadeAnimationId = null;
        return;
      }

      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 2);

      try {
        bgMusic.volume = Math.max(0.01, Math.min(targetVolume, targetVolume * eased));
      } catch (err) {
        // En algunos navegadores móviles (como iOS Safari) volume es de solo lectura
        fadeAnimationId = null;
        return;
      }

      if (progress < 1) {
        fadeAnimationId = requestAnimationFrame(step);
      } else {
        fadeAnimationId = null;
      }
    }

    fadeAnimationId = requestAnimationFrame(step);
  }

  function startBackgroundMusic() {
    if (audioMissing || bgMusic.error) {
      markAudioMissing();
      return;
    }

    bgMusic.loop = true;
    bgMusic.muted = false;

    try {
      bgMusic.volume = 0.02;
    } catch (err) {
      // Ignorar si volume es de solo lectura
    }

    const playPromise = bgMusic.play();
    muteBtn.hidden = false;

    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(function () {
          fadeInMusic();
        })
        .catch(function (err) {
          if (err && err.name === "NotAllowedError") {
            return;
          }
          markAudioMissing();
        });
    } else {
      fadeInMusic();
    }
  }

  muteBtn.addEventListener("click", function () {
    if (audioMissing) {
      return;
    }

    isMuted = !isMuted;
    bgMusic.muted = isMuted;
    muteBtn.classList.toggle("is-muted", isMuted);
    muteBtn.setAttribute("aria-pressed", String(isMuted));
    muteBtn.setAttribute("aria-label", isMuted ? "Activar música" : "Silenciar música");
  });

  /* =========================================================
     Inicio simultáneo: música + escena principal
     ========================================================= */
  function startExperience() {
    if (hasStarted) {
      return;
    }
    hasStarted = true;

    startBackgroundMusic();

    startScreen.classList.add("is-hidden");
    startScreen.setAttribute("aria-hidden", "true");

    mainScene.setAttribute("aria-hidden", "false");
    requestAnimationFrame(function () {
      mainScene.classList.add("is-active");
      photoFrame.classList.add("animate-in");
      renderMediaAlert();
    });
  }

  startBtn.addEventListener("click", startExperience);

  /* =========================================================
     Partículas rosas flotantes (corazones, pétalos y destellos)
     ========================================================= */
  function initParticles() {
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cores = navigator.hardwareConcurrency || 6;
    const memory = navigator.deviceMemory || 6;
    const isLowPower = cores <= 4 || memory <= 3;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, isLowPower ? 1.25 : 1.75);
    let particles = [];
    let animId = null;
    let lastTime = performance.now();
    let slowFrames = 0;
    let hasTrimmedForPerf = false;

    const palette = [
      "#fff0f6",
      "#ffd6e7",
      "#ffb8d2",
      "#ff96bc",
      "#ff74a6",
      "#e84a7f"
    ];

    function getTargetCount() {
      if (reducedMotion) {
        return 10;
      }
      const isSmallScreen = width < 640 || height < 520;
      if (isSmallScreen && isLowPower) {
        return 16;
      }
      if (isSmallScreen || isLowPower) {
        return 24;
      }
      return 42;
    }

    function resizeCanvas() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, isLowPower ? 1.25 : 1.75);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function createParticle(randomY) {
      const layerRand = Math.random();
      const layer = layerRand < 0.36 ? 0 : layerRand < 0.74 ? 1 : 2;
      const typeRand = Math.random();
      const type = typeRand < 0.36 ? "heart" : typeRand < 0.74 ? "petal" : "sparkle";

      const depthScale = layer === 0 ? 0.58 : layer === 1 ? 0.9 : 1.26;
      const depthSpeed = layer === 0 ? 0.55 : layer === 1 ? 0.88 : 1.18;
      const baseAlpha = layer === 0 ? 0.25 + Math.random() * 0.16 : layer === 1 ? 0.42 + Math.random() * 0.22 : 0.65 + Math.random() * 0.24;

      const baseSize = type === "sparkle" ? 5 + Math.random() * 5.5 : 8 + Math.random() * 8;

      return {
        type: type,
        layer: layer,
        x: Math.random() * width,
        y: randomY ? Math.random() * height : height + 24 + Math.random() * 40,
        size: baseSize * depthScale,
        speedY: (11 + Math.random() * 14) * depthSpeed * (reducedMotion ? 0.35 : 1),
        driftX: (Math.random() - 0.5) * 9 * depthSpeed,
        swayAmp: (8 + Math.random() * 14) * depthScale,
        swayFreq: 0.45 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.42,
        flipPhase: Math.random() * Math.PI * 2,
        flipSpeed: 0.7 + Math.random() * 0.9,
        alpha: baseAlpha,
        color: palette[Math.floor(Math.random() * palette.length)]
      };
    }

    function populateParticles() {
      const count = getTargetCount();
      particles = [];
      for (let i = 0; i < count; i += 1) {
        particles.push(createParticle(true));
      }
      particles.sort(function (a, b) {
        return a.layer - b.layer;
      });
    }

    function drawHeart(size) {
      const s = size * 0.55;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.9);
      ctx.bezierCurveTo(-s * 1.4, s * 0.1, -s * 1.1, -s * 1.1, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 1.1, -s * 1.1, s * 1.4, s * 0.1, 0, s * 0.9);
      ctx.closePath();
      ctx.fill();
    }

    function drawPetal(size, flipScale) {
      const w = size * 0.52 * flipScale;
      const h = size * 0.85;
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.bezierCurveTo(w * 1.35, -h * 0.45, w * 1.2, h * 0.55, 0, h);
      ctx.bezierCurveTo(-w * 1.2, h * 0.55, -w * 1.35, -h * 0.45, 0, -h);
      ctx.closePath();
      ctx.fill();
    }

    function drawSparkle(size, twinkle) {
      const outer = size * (0.85 + 0.3 * twinkle);
      const inner = outer * 0.22;
      ctx.beginPath();
      ctx.moveTo(0, -outer);
      ctx.lineTo(inner, -inner);
      ctx.lineTo(outer, 0);
      ctx.lineTo(inner, inner);
      ctx.lineTo(0, outer);
      ctx.lineTo(-inner, inner);
      ctx.lineTo(-outer, 0);
      ctx.lineTo(-inner, -inner);
      ctx.closePath();
      ctx.fill();
    }

    function tick(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;

      if (!hasTrimmedForPerf && dt > 0.045) {
        slowFrames += 1;
        if (slowFrames >= 12 && particles.length > 14) {
          hasTrimmedForPerf = true;
          particles = particles.slice(Math.floor(particles.length * 0.25));
        }
      } else {
        slowFrames = 0;
      }

      ctx.clearRect(0, 0, width, height);
      const t = now * 0.001;

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.y -= p.speedY * dt;
        p.x += p.driftX * dt;
        p.rotation += p.rotSpeed * dt;
        p.flipPhase += p.flipSpeed * dt;

        const swayX = Math.sin(t * p.swayFreq + p.phase) * p.swayAmp;
        const drawX = p.x + swayX;
        const drawY = p.y;

        if (p.y < -36) {
          const refreshed = createParticle(false);
          refreshed.layer = p.layer;
          particles[i] = refreshed;
          continue;
        }

        if (drawX < -40) {
          p.x = width + 30;
        } else if (drawX > width + 40) {
          p.x = -30;
        }

        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.type === "sparkle") {
          const twinkle = 0.5 + 0.5 * Math.sin(t * 2.4 + p.phase);
          ctx.globalAlpha = p.alpha * (0.45 + 0.55 * twinkle);
          drawSparkle(p.size, twinkle);
        } else if (p.type === "petal") {
          const flipScale = 0.45 + 0.55 * Math.abs(Math.cos(p.flipPhase));
          ctx.globalAlpha = p.alpha;
          drawPetal(p.size, flipScale);
        } else {
          ctx.globalAlpha = p.alpha;
          drawHeart(p.size);
        }

        ctx.restore();
      }

      animId = requestAnimationFrame(tick);
    }

    function handleResize() {
      const prevSmall = width < 640;
      resizeCanvas();
      const nowSmall = width < 640;
      if (prevSmall !== nowSmall) {
        populateParticles();
      }
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        if (animId !== null) {
          cancelAnimationFrame(animId);
          animId = null;
        }
      } else if (animId === null) {
        lastTime = performance.now();
        animId = requestAnimationFrame(tick);
      }
    });

    window.addEventListener("resize", handleResize);

    resizeCanvas();
    populateParticles();
    animId = requestAnimationFrame(tick);
  }

  initParticles();
})();

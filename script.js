(function () {
  var $ = function (id) { return document.getElementById(id); };
  var duration = 10, count = 0, startAt = 0, state = "idle", raf = 0, audio = null;
  var sound = true;

  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var bests = load("sc_best", {});
  var hist = load("sc_hist", []);
  sound = load("sc_sound", false);
  var theme = load("sc_theme", window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", theme);
    $("themeBtn").textContent = theme === "dark" ? "Light mode" : "Dark mode";
  }
  function applySound() {
    $("soundBtn").textContent = "Sound: " + (sound ? "on" : "off");
    $("soundBtn").setAttribute("aria-pressed", String(sound));
  }

  function beep() {
    if (!sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var o = audio.createOscillator(), g = audio.createGain();
      o.type = "square"; o.frequency.value = 520;
      g.gain.value = 0.04;
      o.connect(g); g.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + 0.03);
    } catch (e) {}
  }

  function rankFor(cps) {
    if (cps < 3) return "Beginner";
    if (cps < 5) return "Average";
    if (cps < 7) return "Fast";
    if (cps < 9) return "Pro";
    return "Legend";
  }

  function render(left) {
    $("count").textContent = count;
    $("time").textContent = Math.max(0, left).toFixed(1);
    var elapsed = state === "running" ? (performance.now() - startAt) / 1000 : duration;
    var shown = state === "idle" ? 0 : count / Math.max(elapsed, 0.1);
    $("cps").textContent = shown.toFixed(1);
  }

  function tick() {
    var left = duration - (performance.now() - startAt) / 1000;
    if (left <= 0) return finish();
    render(left);
    raf = requestAnimationFrame(tick);
  }

  function press() {
    if (state === "done" || state === "paused") return;
    if (state === "idle") {
      state = "running";
      startAt = performance.now();
      raf = requestAnimationFrame(tick);
      updateButtons();
    }
    count++;
    beep();
    var p = $("pad");
    p.classList.add("hit");
    setTimeout(function () { p.classList.remove("hit"); }, 60);
    $("count").textContent = count;
  }

  function updateButtons() {
    var paused = state === "paused";
    $("stop").disabled = state !== "running" && !paused;
    $("stop").textContent = paused ? "Continue" : "Stop";
    $("stop").classList.toggle("resume", paused);
    $("again").disabled = state !== "done" && !paused;
  }

  var pausedAt = 0;
  function pause() {
    cancelAnimationFrame(raf);
    pausedAt = performance.now();
    state = "paused";
    $("pad").textContent = "Paused. Press Continue to keep going";
    updateButtons();
  }
  function resume() {
    startAt += performance.now() - pausedAt;
    state = "running";
    $("pad").textContent = "Press SPACE or tap here";
    raf = requestAnimationFrame(tick);
    updateButtons();
  }

  function finish(stopped) {
    cancelAnimationFrame(raf);
    var elapsed = stopped ? Math.max((performance.now() - startAt) / 1000, 0.1) : duration;
    state = "done";
    var cps = count / elapsed;
    $("count").textContent = count;
    $("time").textContent = stopped ? Math.max(0, duration - elapsed).toFixed(1) : "0.0";
    $("cps").textContent = cps.toFixed(1);
    $("pad").classList.add("done");
    $("pad").textContent = stopped ? "Stopped. Press Try again or Reset" : "Time's up. Press Try again or Reset";

    var key = String(duration);
    var isBest = !stopped && (!bests[key] || cps > bests[key]);
    if (isBest) { bests[key] = cps; save("sc_best", bests); }
    $("best").textContent = (bests[key] || 0).toFixed(1);

    $("resText").textContent = count + " presses in " + (stopped ? elapsed.toFixed(1) : duration) + " seconds = " + cps.toFixed(2) + " CPS" + (isBest ? " (new best!)" : "") + (stopped ? " (stopped early, so this score is not saved)" : "");
    $("rank").textContent = "Level: " + rankFor(cps);
    $("result").hidden = false;

    if (!stopped) {
      hist.unshift({ t: duration, n: count, c: +cps.toFixed(2) });
      hist = hist.slice(0, 10);
      save("sc_hist", hist);
      drawHist();
    }
    updateButtons();
  }

  function reset() {
    cancelAnimationFrame(raf);
    state = "idle"; count = 0;
    $("pad").classList.remove("done");
    $("pad").textContent = "Press SPACE or tap here";
    $("result").hidden = true;
    $("best").textContent = (bests[String(duration)] || 0).toFixed(1);
    render(duration);
    updateButtons();
  }

  function setDuration(s) {
    if (!(s >= 1 && s <= 600)) return;
    duration = s;
    var matched = false;
    document.querySelectorAll("#modes button").forEach(function (b) {
      var on = +b.dataset.t === s;
      b.classList.toggle("on", on);
      if (on) matched = true;
    });
    if (matched) $("custom").value = "";
    reset();
  }

  function drawHist() {
    var ul = $("hist");
    ul.innerHTML = "";
    if (!hist.length) {
      var li = document.createElement("li");
      li.className = "empty";
      li.textContent = "No tests yet. Press the spacebar to start.";
      ul.appendChild(li);
      return;
    }
    hist.forEach(function (h) {
      var li = document.createElement("li");
      li.innerHTML = "<span>" + h.t + "s test</span><span>" + h.n + " presses, " + h.c.toFixed(2) + " CPS</span>";
      ul.appendChild(li);
    });
  }

  // Keyboard: count only fresh presses (holding the key is ignored)
  document.addEventListener("keydown", function (e) {
    if (e.code !== "Space" && e.key !== " ") return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT") return;
    e.preventDefault();
    if (e.repeat) return;
    press();
  });

  // Touch / mouse on the pad
  $("pad").addEventListener("pointerdown", function (e) { e.preventDefault(); press(); });
  $("pad").addEventListener("keydown", function (e) { if (e.code === "Space" || e.key === "Enter") e.preventDefault(); });
  $("pad").addEventListener("keyup", function (e) { if (e.code === "Space") e.preventDefault(); });

  $("reset").addEventListener("click", function () { setDuration(10); $("reset").blur(); });
  $("again").addEventListener("click", function () { reset(); $("again").blur(); });
  $("stop").addEventListener("click", function () {
    if (state === "running") pause(); else if (state === "paused") resume();
    $("stop").blur();
  });
  document.querySelectorAll("#modes button").forEach(function (b) {
    b.addEventListener("click", function () { setDuration(+b.dataset.t); b.blur(); });
  });
  $("custom").addEventListener("change", function () {
    var v = parseInt(this.value, 10);
    if (v >= 1 && v <= 600) {
      document.querySelectorAll("#modes button").forEach(function (b) { b.classList.remove("on"); });
      duration = v; reset();
    }
  });

  $("themeBtn").addEventListener("click", function () { theme = theme === "dark" ? "light" : "dark"; save("sc_theme", theme); applyTheme(); this.blur(); });
  $("soundBtn").addEventListener("click", function () { sound = !sound; save("sc_sound", sound); applySound(); this.blur(); });
  $("clearHist").addEventListener("click", function () { hist = []; save("sc_hist", hist); drawHist(); });

  $("share").addEventListener("click", function () {
    var text = "Spacebar Counter: " + $("resText").textContent + ". " + $("rank").textContent + " " + location.href;
    var btn = this;
    function ok() { btn.textContent = "Copied!"; setTimeout(function () { btn.textContent = "Copy result"; }, 1500); }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, function () {});
    else ok();
  });

  $("year").textContent = new Date().getFullYear();
  applyTheme(); applySound(); drawHist(); reset();
})();

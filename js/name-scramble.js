/*
 * Binary text scramble for the main name heading.
 *
 * The heading starts as randomly flickering 0/1 digits and decodes into the
 * real letters, roughly left to right, in about 1.5s. It plays once when the
 * page loads and replays on hover.
 *
 * Nothing moves while it runs: every character is measured in its real glyph
 * first and then pinned to that width, so swapping a letter for a digit can
 * never reflow the line. Font, size, weight, alignment and colour all come
 * from the existing .name rule, and the finished state is the plain text node
 * again. Honours prefers-reduced-motion.
 *
 * Loaded synchronously from <head> on purpose. It arms the heading (hidden via
 * the .sc-arming class) before the first paint, so the first thing on screen
 * is binary rather than the finished name. The arming always clears itself,
 * even if this script then fails, so the name cannot get stuck invisible.
 */
(function () {
  "use strict";

  var SELECTOR = ".js-scramble";
  var ARMED = "sc-arming";
  var DURATION = 1500; // whole run, ms
  var NOISE_SHARE = 0.32; // share of the run that is pure binary noise
  var FLICKER = 55; // ms between re-rolling the undecoded digits
  var FAILSAFE = 2000; // ms after which arming is dropped no matter what

  var reduceMotion = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false };

  var root = document.documentElement;

  function disarm() {
    if (root.classList) root.classList.remove(ARMED);
    else root.className = root.className.replace(/(^|\s)sc-arming(\s|$)/g, " ");
  }

  function bit() {
    return Math.random() < 0.5 ? "0" : "1";
  }

  function Scrambler(el) {
    this.el = el;
    this.text = (el.textContent || "").replace(/\s+/g, " ").trim();
    this.running = false;
  }

  // Split the name into one fixed-width slot per character, plus an offscreen
  // copy of the real text so screen readers never hear the digits.
  Scrambler.prototype.build = function () {
    var text = this.text;
    var slots = [];
    var i, ch, span;

    var label = document.createElement("span");
    label.className = "sc-sr";
    label.textContent = text;

    var stage = document.createElement("span");
    stage.className = "sc-stage";
    stage.setAttribute("aria-hidden", "true");

    for (i = 0; i < text.length; i++) {
      ch = text.charAt(i);
      span = document.createElement("span");
      span.className = "sc-ch";
      span.textContent = ch;
      stage.appendChild(span);
      slots.push({ el: span, ch: ch, blank: ch === " ", done: false });
    }

    this.el.textContent = "";
    this.el.appendChild(label);
    this.el.appendChild(stage);

    // Measure every slot before pinning any of them, so one write cannot
    // disturb the next measurement.
    for (i = 0; i < slots.length; i++) {
      slots[i].w = slots[i].el.getBoundingClientRect().width;
    }
    for (i = 0; i < slots.length; i++) {
      slots[i].el.style.width = slots[i].w + "px";
      if (!slots[i].blank) {
        // Lay down the first noise frame in this same task, so the real
        // letters are never painted sitting in their slots.
        slots[i].el.textContent = bit();
        slots[i].el.className = "sc-ch sc-ch--bit";
      }
    }

    return slots;
  };

  Scrambler.prototype.restore = function () {
    this.el.textContent = this.text;
    this.running = false;
  };

  Scrambler.prototype.play = function () {
    if (this.running || !this.text || reduceMotion.matches) return;
    this.running = true;

    var self = this;
    var slots = this.build();
    var n = slots.length;
    var decodeAt = [];
    var i, p;

    // Mostly left to right, with a little jitter so the sweep does not read
    // as a mechanical wipe.
    for (i = 0; i < n; i++) {
      p = n > 1 ? i / (n - 1) : 1;
      decodeAt.push(NOISE_SHARE + (1 - NOISE_SHARE) * (0.72 * p + 0.28 * Math.random()));
    }

    var start = null;
    var lastTick = -1;

    function frame(now) {
      if (start === null) start = now;

      var elapsed = now - start;
      var t = Math.min(1, elapsed / DURATION);
      var tick = Math.floor(elapsed / FLICKER);
      var reroll = tick !== lastTick;
      lastTick = tick;

      for (var i = 0; i < n; i++) {
        var slot = slots[i];
        if (slot.blank || slot.done) continue;

        if (t >= decodeAt[i]) {
          slot.done = true;
          slot.el.textContent = slot.ch;
          slot.el.className = "sc-ch sc-ch--on";
        } else if (reroll) {
          slot.el.textContent = bit();
          slot.el.className = "sc-ch sc-ch--bit";
        }
      }

      if (t < 1) {
        window.requestAnimationFrame(frame);
      } else {
        self.restore();
      }
    }

    window.requestAnimationFrame(frame);
  };

  function init() {
    var nodes = document.querySelectorAll(SELECTOR);
    var found = 0;
    var i;

    for (i = 0; i < nodes.length; i++) {
      (function (el) {
        found++;
        if (el.getAttribute("data-sc-bound")) return;
        el.setAttribute("data-sc-bound", "1");

        var scrambler = new Scrambler(el);

        el.addEventListener("mouseenter", function () {
          scrambler.play();
        });

        scrambler.play();
      })(nodes[i]);
    }

    // Reveal only once the first binary frame is already in the DOM.
    if (found) disarm();
    return found;
  }

  function start() {
    try {
      init();
    } catch (e) {
      disarm();
      if (window.console && console.error) console.error("name-scramble:", e);
    }
  }

  if (!window.requestAnimationFrame || !document.querySelectorAll || !document.addEventListener) {
    return;
  }

  if (!reduceMotion.matches) {
    if (root.classList) root.classList.add(ARMED);
    else root.className += " " + ARMED;
    window.setTimeout(disarm, FAILSAFE);
  }

  if (document.readyState !== "loading") {
    start();
    return;
  }

  // Begin the moment the heading is parsed rather than at DOMContentLoaded,
  // which on this page lands well after the first paint.
  if (window.MutationObserver) {
    var watcher = new MutationObserver(function () {
      if (document.querySelector(SELECTOR)) {
        watcher.disconnect();
        start();
      }
    });
    watcher.observe(root, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", function () {
      watcher.disconnect();
      start();
    });
  } else {
    document.addEventListener("DOMContentLoaded", start);
  }
})();

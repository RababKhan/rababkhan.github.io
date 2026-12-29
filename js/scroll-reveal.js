/*
 * Gentle fade-up for headings, publications and entries as they scroll into
 * view. Each one plays once.
 *
 * Only this script hides anything, and only elements that start below the
 * fold, so the page stays fully readable without JavaScript, without
 * IntersectionObserver, if this file fails, or with prefers-reduced-motion.
 * Printing always shows everything (see the .sr-* rules in stylesheet.css).
 */
(function () {
  "use strict";

  // Publication rows animate per cell; the news box scrolls on its own, so
  // its items are left alone.
  var SELECTOR = "h2, #publications h3, .pub > td, section > div";
  var HIDDEN = "sr-hide";
  var SHOWN = "sr-show";
  var CLEANUP = 600; // ms, a little longer than the CSS transition

  if (!("IntersectionObserver" in window)) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var pending = [];

  function show(el) {
    el.classList.add(SHOWN);
    el.classList.remove(HIDDEN);
    window.setTimeout(function () {
      el.classList.remove(SHOWN);
    }, CLEANUP);
  }

  try {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        show(entry.target);
      });
    }, { rootMargin: "0px 0px -6% 0px" });

    // Read every position first, then hide, to avoid repeated layout.
    pending = Array.prototype.filter.call(document.querySelectorAll(SELECTOR), function (el) {
      return el.getBoundingClientRect().top > window.innerHeight;
    });
    pending.forEach(function (el) {
      el.classList.add(HIDDEN);
      observer.observe(el);
    });
  } catch (e) {
    pending.forEach(function (el) { el.classList.remove(HIDDEN); });
    if (window.console && console.error) console.error("scroll-reveal:", e);
  }
})();

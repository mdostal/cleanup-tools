/*
 * Theme switching (Ledger / Sonar / Tide) + the dashboard's canvas chart.
 *
 * The FOUC-avoiding part of theme switching -- reading localStorage and
 * stamping `data-theme` onto <html> before first paint -- runs as an
 * inline <script> at the very top of base.html's <head>, so it executes
 * before this file (and before any CSS) even loads. This file only needs
 * to handle what can safely wait until after the page is interactive:
 *
 *   1. Sync the nav's #theme-select <select> to whatever theme is
 *      currently active (so the dropdown reflects reality on first load,
 *      including the "ledger" default before any explicit user choice).
 *   2. On change, apply the new theme (data-theme attribute, with the motion
 *      kit's ripple from the switcher when motion is allowed) and persist
 *      it to localStorage under "cleanup-tools-theme", so it survives
 *      the next page navigation (every route re-renders base.html fresh,
 *      and the inline head script picks the stored value back up).
 *   3. Draw the dashboard's "size by group" donut chart onto
 *      #dashboard-chart from the JSON data dashboard.html renders inline
 *      into #dashboard-chart-data -- and redraw it whenever the theme
 *      changes, since its colors are read live from the active theme's
 *      CSS custom properties. This is a no-op on any page that doesn't
 *      have that canvas (i.e. every page except the dashboard).
 *
 * Deliberately vanilla JS with no build step or dependency, consistent
 * with keyboard.js and plan-trigger.js.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "cleanup-tools-theme";
  var VALID_THEMES = ["ledger", "sonar", "tide"];

  function currentTheme() {
    var attr = document.documentElement.getAttribute("data-theme");
    return VALID_THEMES.indexOf(attr) !== -1 ? attr : "ledger";
  }

  function applyTheme(theme, persist) {
    if (VALID_THEMES.indexOf(theme) === -1) {
      theme = "ledger";
    }
    document.documentElement.setAttribute("data-theme", theme);
    if (persist) {
      try {
        window.localStorage.setItem(STORAGE_KEY, theme);
      } catch (e) {
        // localStorage may be unavailable (private browsing, storage
        // disabled, ...) -- the theme still applies for this page view,
        // it just won't be remembered on the next navigation.
      }
    }
    drawDashboardChart();
  }

  // The motion kit (static/motion-kit.js, copied from dostal-tools) spreads the
  // new theme from the switcher like ink (themeWipe). It loads lazily and once;
  // if it can't load, or the person prefers reduced motion, the theme simply
  // changes -- the kit checks both prefers-reduced-motion and
  // <html data-motion="reduce">.
  var kit = null;
  function loadKit() {
    if (!kit) {
      kit = import("./motion-kit.js").catch(function () {
        return null;
      });
    }
    return kit;
  }

  function initSwitcher() {
    var select = document.getElementById("theme-select");
    if (!select) {
      return;
    }
    select.value = currentTheme();
    loadKit();
    select.addEventListener("change", function () {
      var theme = select.value;
      var apply = function () {
        applyTheme(theme, true);
      };
      loadKit().then(function (m) {
        if (m) {
          m.themeWipe(apply, { from: select });
        } else {
          apply();
        }
      });
    });
  }

  // -------------------------------------------------------------------
  // Dashboard chart.
  // -------------------------------------------------------------------

  function readChartData() {
    var el = document.getElementById("dashboard-chart-data");
    if (!el) {
      return null;
    }
    try {
      var data = JSON.parse(el.textContent);
      return Array.isArray(data) ? data : null;
    } catch (e) {
      return null;
    }
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // Logical (CSS-pixel) side length of the chart -- kept separate from the
  // canvas element's actual drawing-buffer resolution (see below) so the
  // geometry math and the display size can each be reasoned about on their
  // own terms.
  var CHART_SIZE = 160;

  function drawDashboardChart() {
    var canvas = document.getElementById("dashboard-chart");
    if (!canvas || !canvas.getContext) {
      return;
    }

    // A <canvas> has two independent sizes: the `width`/`height` HTML
    // attributes (the actual drawing-buffer resolution) and the CSS
    // width/height (the on-screen display size). Setting only one of them
    // desyncs the two, which is exactly what produced the "wheel getting
    // cut off" bug this function used to have (see below). Here, both are
    // driven from the same `size`/`dpr` values every draw, so they can
    // never disagree: the CSS size is fixed at CHART_SIZE regardless of
    // display density, and the backing buffer is scaled up by
    // devicePixelRatio for crisp rendering on retina/high-DPI screens.
    var size = CHART_SIZE;
    var dpr = window.devicePixelRatio || 1;
    canvas.style.width = size + "px";
    canvas.style.height = size + "px";
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    var ctx = canvas.getContext("2d");
    // All drawing below is expressed in CSS-pixel coordinates (0..size);
    // this transform maps that 1:1 onto the (possibly larger) backing
    // buffer instead of every coordinate needing its own *dpr.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var cx = size / 2;
    var cy = size / 2;
    // The stroke is centered ON the arc path, so its OUTER edge sits at
    // `radius + thickness / 2` -- previously this could exceed the
    // canvas's half-size (e.g. radius 80 + thickness/2 13.6 = 93.6, inside
    // a 180x180 canvas whose usable half-size was only 90), clipping the
    // ring flat against the canvas edge. `maxOuterRadius` is the hard cap
    // on that outer edge, and `radius` is solved backwards from it so the
    // full ring -- including its outer edge -- always stays within bounds.
    var padding = 12;
    var maxOuterRadius = size / 2 - padding;
    var thickness = Math.max(10, maxOuterRadius * 0.34);
    var radius = maxOuterRadius - thickness / 2;

    ctx.clearRect(0, 0, size, size);

    var data = readChartData();
    var legend = document.getElementById("dashboard-chart-legend");
    if (legend) {
      legend.innerHTML = "";
    }
    if (!data || data.length === 0) {
      return;
    }

    var total = data.reduce(function (sum, d) {
      return sum + (typeof d.value === "number" ? d.value : 0);
    }, 0);

    var palette = [
      cssVar("--accent"),
      cssVar("--good"),
      cssVar("--pending"),
      cssVar("--ink-soft"),
      cssVar("--line-strong"), "#417aa3", "#946799", "#b6574b", "#738d45"
    ].filter(function (c) {
      return !!c;
    });
    if (palette.length === 0) {
      palette = ["#8a3b2b"];
    }

    ctx.lineWidth = thickness;
    ctx.lineCap = "butt";

    if (total <= 0) {
      ctx.strokeStyle = cssVar("--line") || "#ccc";
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Small angular gaps between slices (rather than one continuous
      // ring) so adjacent same-color-cycled slices stay visually
      // distinct -- a purely cosmetic touch, not load-bearing.
      var gap = data.length > 1 ? 0.02 : 0;
      var start = -Math.PI / 2;
      data.forEach(function (d, i) {
        var value = typeof d.value === "number" ? d.value : 0;
        var slice = (value / total) * (Math.PI * 2);
        if (slice <= 0) {
          return;
        }
        var end = start + Math.max(slice - gap, slice * 0.5);
        ctx.strokeStyle = palette[i % palette.length];
        ctx.beginPath();
        ctx.arc(cx, cy, radius, start, end);
        ctx.stroke();
        start += slice;
      });
    }

    if (legend) {
      data.forEach(function (d, i) {
        var row = document.createElement("div");

        var swatch = document.createElement("span");
        swatch.className = "swatch";
        swatch.style.background = palette[i % palette.length];
        row.appendChild(swatch);

        var label = document.createElement("span");
        label.className = "label";
        var pct = total > 0 ? Math.round(((d.value || 0) / total) * 100) : 0;
        var bytes = d.value || 0;
        var size = bytes < 1024 ? bytes + " B" :
          bytes < 1048576 ? Math.round(bytes / 1024) + " KiB" :
          bytes < 1073741824 ? (bytes / 1048576).toFixed(1) + " MiB" :
          (bytes / 1073741824).toFixed(1) + " GiB";
        label.textContent = (d.label || "ungrouped") + " — " + pct + "% · " + size;
        row.appendChild(label);

        legend.appendChild(row);
      });
    }
  }

  function init() {
    initSwitcher();
    drawDashboardChart();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// Runs before unfold's page script: puts the blueprint of the chosen view into
// #blueprint-data, which the page reads once. The view comes from ?view=.
(function () {
  "use strict";
  var meta = JSON.parse(document.getElementById("bp-preview-meta").textContent);
  var q = new URLSearchParams(location.search);
  var view = q.get("view") || "current";
  if (meta.same || meta.views.indexOf(view) < 0) view = "current";
  var src = document.getElementById("bp-blueprint-" + view);
  if (view !== "current" && src) document.getElementById("blueprint-data").textContent = src.textContent;
  document.documentElement.setAttribute("data-bp-view", view);
  var theme = q.get("theme");
  if (theme === "dark" || theme === "light") document.documentElement.setAttribute("data-theme", theme);
})();

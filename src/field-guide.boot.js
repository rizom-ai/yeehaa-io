// Enhance the builder's HTML. Navigation, contact and the SVG map also work without JS.
(() => {
  const atlas = document.querySelector("[data-atlas]");
  for (const link of document.querySelectorAll("header.sticky .nav-link")) {
    if (link.pathname === location.pathname) link.setAttribute("aria-current", "page");
    else if (location.pathname.startsWith(link.pathname + "/")) link.setAttribute("aria-current", "location");
  }

  // Move a standalone invitation into the masthead. Leave any authored contact
  // note or conversation starters together with their link in the opening.
  const menu = document.querySelector("header.sticky #mobile-menu-button");
  const invitation = atlas?.querySelector(".atlas__contact:only-child");
  if (menu && (invitation || (!atlas && location.pathname !== "/contact"))) {
    const contact = invitation || document.createElement("a");
    if (!invitation) {
      contact.href = "/contact";
      contact.textContent = "Let’s talk";
    }
    contact.classList.add("contact-link");
    menu.before(contact);
    // The private form doesn't run the site's theme script.
    const url = new URL(contact.href);
    function carryTheme() {
      url.searchParams.set("theme", document.documentElement.dataset.theme || "light");
      contact.href = url.href;
    }
    carryTheme();
    new MutationObserver(carryTheme).observe(document.documentElement, { attributeFilter: ["data-theme"] });
  }
  if (!atlas) return;

  const field = atlas.querySelector("[data-atlas-field]");
  const legend = atlas.querySelector(".atlas__legend");
  const marks = [...atlas.querySelectorAll("[data-atlas-mark]")];
  if (!field || !legend || !marks.length) return;

  // Move the legend's latest shortcut beside the opening. Keep the atlas's
  // own link so hovering or tapping it still identifies the matching mark.
  const latest = atlas.querySelector(".atlas__mark--latest a");
  const title = latest?.querySelector("[data-atlas-tip] b")?.textContent;
  if (title) {
    const key = legend.querySelector("[data-atlas-latest]") || latest.cloneNode(false);
    key.textContent = title;
    const line = document.createElement("p");
    line.className = "latest-work";
    line.append("Latest", key);
    atlas.querySelector(".atlas__talk").append(line);
  }

  // Put the shortcuts before the individual links in keyboard order.
  field.before(legend);
  const topics = placeConstellations();
  addIndex(legend, marks, topics);
  setupMap(legend);
  setupChat(atlas.querySelector("[data-ask-box]"));
  drawRelief(field, marks);

  // Leave the north-west corner for the introduction. In this projection the
  // names belong beside their pieces, not at the old terrain's contour edges.
  function placeConstellations() {
    const topics = new Map();
    for (const mark of marks) {
      const x = parseFloat(mark.style.left), y = parseFloat(mark.style.top);
      const shift = Math.max(0, 50 - x) * .76 * Math.max(0, Math.min(1, (65 - y) / 31));
      mark.style.left = `${x + shift}%`;
      mark.style.top = `${y + Math.max(0, 1 - x / 50) * 8}%`;
      mark.classList.toggle("atlas__mark--east", x + shift < 31);
      const topic = mark.querySelector("[data-atlas-tip] em")?.textContent;
      if (!topic) continue;
      if (!topics.has(topic)) topics.set(topic, []);
      topics.get(topic).push(mark);
    }
    for (const label of field.querySelectorAll("[data-atlas-zone]")) {
      const group = topics.get(label.textContent);
      if (!group) continue;
      const mean = key => group.reduce((sum, m) => sum + parseFloat(m.style[key]), 0) / group.length;
      const x = mean("left"), y = mean("top");
      const above = y < 50 || (x < 50 && y < 62);
      label.style.left = `${x}%`;
      label.style.top = `${Math.max(6, Math.min(97, y + (above ? -16 : 16)))}%`;
    }
    return topics;
  }

  function setupMap(legend) {
    // Spotlight a medium without making the rest of the map unreachable.
    const keys = legend.querySelectorAll("span[class^='atlas__key--']");
    for (const key of keys) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = key.className;
      button.title = `Highlight ${key.textContent.toLowerCase()}s`;
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-pressed", "false");
      button.append(...key.childNodes);
      key.replaceWith(button);
      button.addEventListener("click", () => {
        const active = button.getAttribute("aria-pressed") === "true";
        legend.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
        button.setAttribute("aria-pressed", String(!active));
      });
    }
    const faqs = document.querySelector("[data-atlas-faqs]");
    if (faqs) {
      faqs.id = "questions";
      const down = document.createElement("a");
      down.className = "to-questions";
      down.href = "#questions";
      down.setAttribute("aria-label", faqs.querySelector("h2")?.textContent || "Questions");
      down.textContent = "↓";
      legend.append(down);
    }
  }

  // Keep the existing Ask host, citation events and mobile sheet intact. On
  // larger screens the dock opens into a reading column beside the work.
  function setupChat(host) {
    if (!host) return;
    const phone = matchMedia("(max-width: 47.99rem)");
    const back = document.createElement("button");
    back.className = "back-to-map";
    back.type = "button";
    back.textContent = "← Back to map";
    host.before(back);
    function open() {
      if (phone.matches || atlas.hasAttribute("data-reading")) return;
      atlas.setAttribute("data-reading", "");
      window.dispatchEvent(new Event("resize"));
      legend.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
    }
    function close() {
      if (!atlas.hasAttribute("data-reading")) return;
      atlas.removeAttribute("data-reading");
      window.dispatchEvent(new Event("resize"));
      if (!phone.matches) legend.querySelector(".browse-work")?.focus({ preventScroll: true });
    }
    host.addEventListener("focusin", event => {
      if (event.target.matches("textarea")) open();
    });
    host.addEventListener("click", open);
    back.addEventListener("click", close);
    phone.addEventListener("change", close);
    host.addEventListener("keydown", event => {
      if (event.key === "Escape" && !phone.matches) close();
    });
  }

  function addIndex(legend, marks, topics) {
    const index = document.createElement("dialog");
    if (!index.showModal) return;
    index.className = "work-index";
    index.setAttribute("aria-labelledby", "work-title");
    index.innerHTML = `
      <div class="work-head">
        <h2 id="work-title">Work index</h2>
        <form method="dialog"><button aria-label="Close index">×</button></form>
      </div>
      <input type="search" autofocus aria-label="Search work" placeholder="Search by title, topic, type or year…">
      <p role="status"></p>
      <ul></ul>`;
    const list = index.querySelector("ul");
    const search = index.querySelector("input");
    const status = index.querySelector("[role=status]");
    const entries = [];
    for (const mark of marks) {
      const source = mark.querySelector("a");
      const tip = mark.querySelector("[data-atlas-tip]");
      const name = tip?.querySelector("b")?.textContent;
      if (!source || !name) continue;
      const meta = tip.querySelector("span")?.textContent ?? "";
      const topic = tip.querySelector("em")?.textContent ?? "";
      const row = document.createElement("li");
      const link = source.cloneNode(false);
      const label = document.createElement("small");
      label.textContent = meta;
      row.className = "atlas__key--" + mark.dataset.atlasKey.split(":")[0];
      link.append(document.createElement("i"), name, label);
      row.append(link);
      entries.push({ name, row, terms: `${name} ${meta} ${topic}`.toLowerCase() });
    }
    if (!entries.length) return;
    entries.sort((a, b) => a.name.localeCompare(b.name, "en"));
    list.append(...entries.map(entry => entry.row));
    function filter() {
      const query = search.value.trim().toLowerCase();
      let count = 0;
      for (const { row, terms } of entries) {
        row.hidden = !terms.includes(query);
        if (!row.hidden) count++;
      }
      status.textContent = count ? `${count} of ${entries.length} works` : "No matches. Try another title or topic.";
      list.scrollTop = 0;
    }
    search.addEventListener("input", filter);
    function show(query) {
      search.value = query;
      filter();
      index.showModal();
    }
    for (const label of field.querySelectorAll("[data-atlas-zone]")) {
      const name = label.textContent;
      const group = topics.get(name);
      if (!group) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name;
      button.setAttribute("aria-haspopup", "dialog");
      button.addEventListener("click", event => {
        // A topic is not a tap on the nearest individual piece.
        event.stopPropagation();
        show(name);
      });
      function light(active) {
        for (const mark of group) mark.toggleAttribute("data-near", active);
      }
      button.addEventListener("pointerenter", () => light(true));
      button.addEventListener("pointerleave", () => light(false));
      button.addEventListener("focus", () => light(true));
      button.addEventListener("blur", () => light(false));
      label.removeAttribute("aria-hidden");
      label.replaceChildren(button);
    }
    const browse = document.createElement("button");
    browse.type = "button";
    browse.className = "browse-work";
    browse.setAttribute("aria-haspopup", "dialog");
    browse.textContent = "Work index";
    const count = document.createElement("small");
    count.textContent = entries.length;
    browse.append(count);
    browse.addEventListener("click", () => show(""));
    index.setAttribute("closedby", "any");
    document.body.append(index);
    legend.append(browse);
  }

  // Draw a single exposure beneath the interactive marks. Twenty percent
  // bleed on every side keeps the edge of the image outside the map.
  function drawRelief(field, marks) {
    if (!window.Worker || !field.clientWidth || !field.clientHeight) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = Math.min(3000, Math.ceil(field.clientWidth * 2.8));
    const height = Math.min(1800, Math.ceil(field.clientHeight * 2.8));
    const points = marks.map(({ style }) => [parseFloat(style.left), parseFloat(style.top)]);
    const worker = new Worker("/scripts/relief.js");
    worker.onmessage = ({ data }) => {
      canvas.className = "relief";
      canvas.setAttribute("aria-hidden", "true");
      canvas.width = width;
      canvas.height = height;
      ctx.putImageData(data, 0, 0);
      field.prepend(canvas);
    };
    worker.postMessage({ width, height, points });
  }
})();

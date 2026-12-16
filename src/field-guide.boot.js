// Enhance the builder's HTML. Navigation, contact and the SVG map also work without JS.
(() => {
  const atlas = document.querySelector("[data-atlas]");
  for (const link of document.querySelectorAll("header.sticky .nav-link")) {
    if (link.pathname === location.pathname) link.setAttribute("aria-current", "page");
    else if (location.pathname.startsWith(link.pathname + "/")) link.setAttribute("aria-current", "location");
  }

  // Move a standalone invitation into the masthead. Leave any authored contact
  // note or conversation starters together with their link in the opening.
  const header = document.querySelector("header.sticky");
  const menu = header?.querySelector("#mobile-menu-button");
  const invitation = atlas?.querySelector(".atlas__contact:only-child");
  const noteLink = menu && invitation ? document.createElement("a") : null;
  if (menu && (invitation || (!atlas && location.pathname !== "/contact"))) {
    const contact = invitation || document.createElement("a");
    contact.classList.add("contact-link");
    menu.before(contact);
    // Reading pages have no composer. Carry only the intent, never a draft.
    if (!atlas) {
      contact.textContent = "Let’s talk";
      contact.href = "/#note";
    } else {
      const url = new URL(contact.href);
      function carryTheme() {
        url.searchParams.set("theme", document.documentElement.dataset.theme || "light");
        contact.href = url.href;
        noteLink.href = url.href;
      }
      carryTheme();
      new MutationObserver(carryTheme).observe(document.documentElement, { attributeFilter: ["data-theme"] });
    }
  }

  // Only published work belongs in the index. Keep the builder's labels
  // and order; other destinations such as Agents remain in the footer.
  function compactHeader(work, sections, tools) {
    const nav = header?.querySelector("nav:not(#mobile-menu)");
    const about = nav?.querySelector('a[href="/about"]');
    if (!nav || !about) return false;
    const collections = [...nav.querySelectorAll("a")].filter(link =>
      ["/essays", "/projects", "/presentations"].includes(link.pathname.replace(/\/$/, "")),
    );
    if (collections.some(link => link.hasAttribute("aria-current"))) work.setAttribute("aria-current", "location");
    work.classList.add("nav-link");
    work.textContent = "Work";
    sections?.append(...collections);
    nav.replaceChildren(work, about);
    nav.classList.add("primary-links");
    const theme = header.querySelector("[data-theme-toggle]");
    if (theme && tools) tools.append(theme);
    menu?.remove();
    header.querySelector("#mobile-menu")?.remove();
    header.classList.add("compact-header");
    return true;
  }
  if (!atlas) {
    const work = document.createElement("a");
    work.href = "/#work";
    compactHeader(work);
    return;
  }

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
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "key-toggle";
    toggle.textContent = "Key";
    toggle.setAttribute("aria-label", "Map key");
    toggle.setAttribute("aria-expanded", "false");
    const group = document.createElement("span");
    group.className = "map-keys";
    group.id = "map-keys";
    toggle.setAttribute("aria-controls", group.id);
    if (keys.length) legend.prepend(toggle, group);
    const expanded = () => toggle.getAttribute("aria-expanded") === "true";
    toggle.addEventListener("click", () => toggle.setAttribute("aria-expanded", String(!expanded())));
    function dismiss(event) {
      if (expanded() && !toggle.contains(event.target) && !group.contains(event.target)) {
        toggle.setAttribute("aria-expanded", "false");
      }
    }
    document.addEventListener("click", dismiss);
    document.addEventListener("focusin", dismiss);
    legend.addEventListener("keydown", event => {
      if (event.key === "Escape" && expanded()) {
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
    for (const key of keys) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = key.className;
      button.title = `Highlight ${key.textContent.toLowerCase()}s`;
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-pressed", "false");
      button.append(...key.childNodes);
      key.remove();
      group.append(button);
      const glyph = button.querySelector("i")?.cloneNode();
      if (glyph) {
        glyph.className = key.className;
        toggle.insertBefore(glyph, toggle.lastChild);
      }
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

  // Let replies grow above the composer without moving the map.
  function setupChat(host) {
    if (!host) return;
    const phone = matchMedia("(max-width: 47.99rem)");
    const returnFocus = noteLink || document.querySelector(".browse-work");
    function launch() {
      const draft = host.querySelector(".private-note textarea") || host.querySelector("textarea");
      if (!phone.matches) draft?.scrollIntoView({ block: "nearest", behavior: "instant" });
      draft?.focus({ preventScroll: true });
    }
    // The masthead keeps its ordinary fallback URL until the dock is ready.
    function ready() {
      if (!host.hasAttribute("data-ask-ready")) return;
      waiting.disconnect();
      if (noteLink) setupNote(host, noteLink, open, close, phone);
      const note = location.hash === "#note" && noteLink;
      if (note || location.hash === "#ask") {
        history.replaceState(history.state, "", location.pathname + location.search);
        if (note) invitation.click();
        else launch();
      }
    }
    const waiting = new MutationObserver(ready);
    waiting.observe(host, { attributeFilter: ["data-ask-ready"] });
    new MutationObserver(() => {
      if (!host.hasAttribute("data-ask-sheet")) {
        requestAnimationFrame(() => returnFocus?.focus({ preventScroll: true }));
      }
    }).observe(host, { attributeFilter: ["data-ask-sheet"] });
    // Reveal the input before the site's question shortcuts populate the draft.
    document.addEventListener("click", event => {
      if (event.target.closest("[data-ask-fill], [data-atlas-fill]") && host.hasAttribute("data-ask-ready")) launch();
    }, true);
    const head = document.createElement("div");
    head.className = "ask-head";
    head.innerHTML = `<span>Ask AI</span><button type="button" aria-label="Minimize conversation">×</button>`;
    let folding;
    function open() {
      if (phone.matches) return;
      if (folding) {
        folding = null;
        host.removeAttribute("data-minimizing");
      }
      atlas.setAttribute("data-reading", "");
      if (!head.isConnected) host.prepend(head);
    }
    function close(restore = true, after) {
      if (!atlas.hasAttribute("data-reading")) return;
      if (folding && !phone.matches) return;
      function finish() {
        folding = null;
        atlas.removeAttribute("data-reading");
        host.removeAttribute("data-minimizing");
        head.remove();
        if (restore && !phone.matches) returnFocus?.focus({ preventScroll: true });
        after?.();
      }
      host.setAttribute("data-minimizing", "");
      const motion = host.getAnimations?.().find(a => a.animationName === "fold-dock");
      if (!motion) return finish();
      folding = motion;
      // A new interaction can reopen the dock before the exit completes.
      const settled = () => { if (folding === motion) finish(); };
      motion.finished.then(settled, settled);
    }
    host.addEventListener("focusin", event => {
      if (event.target.matches("textarea") && host.querySelector(".guest-message, .brain-box-notice")) open();
    });
    host.addEventListener("submit", event => {
      if (event.target.querySelector(".prompt-row")) open();
    }, true);
    host.addEventListener("click", event => {
      if (event.target.closest("[data-ask-send]") && host.querySelector("textarea").value.trim()) open();
    });
    head.querySelector("button").addEventListener("click", () => close());
    phone.addEventListener("change", () => close(false));
    function minimizeOutside(event) {
      if (!host.contains(event.target) && !invitation?.contains(event.target)) close(false);
    }
    document.addEventListener("pointerdown", minimizeOutside);
    document.addEventListener("focusin", minimizeOutside);
    // The lazy chat mount replaces the initial field, including a heading
    // opened by a question sent while it was loading.
    new MutationObserver(() => {
      if (atlas.hasAttribute("data-reading") && !head.isConnected) open();
    }).observe(host, { childList: true });
    host.addEventListener("keydown", event => {
      if (event.key !== "Escape" || phone.matches) return;
      if (atlas.hasAttribute("data-reading")) close();
      else returnFocus?.focus({ preventScroll: true });
    });
    ready();
  }

  // Offer private delivery alongside Ask, not in a menu before writing.
  // The chat replaces its initial composer on first focus. Keep the real
  // contact link available even if that replacement fails to load.
  function setupNote(host, contact, open, close, phone) {
    contact.className = "write-note";
    contact.title = "Send a private note to Yeehaa";
    contact.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></svg><span>Send to Yeehaa</span>`;
    function attach() {
      const row = host.querySelector(".prompt-row, .atlas__composer");
      if (!row || row.contains(contact)) return;
      const send = row.querySelector(".send, [data-ask-send]");
      if (!send) return;
      const input = row.querySelector("textarea");
      // A draft may be personal. Enter adds a line; only an explicit choice
      // of Ask AI should hand it to the chat client for submission.
      input.addEventListener("keydown", event => {
        if (event.key === "Enter") event.stopPropagation();
      }, true);
      send.title = "Ask AI";
      send.setAttribute("aria-label", send.title);
      send.before(contact);
      // A chat mount already underway may have replaced the desktop dock.
      if (atlas.hasAttribute("data-reading") && panel.parentNode === null && showing) host.append(panel);
    }
    // Outside an active conversation, opening a private note must not focus
    // Ask, start a guest session, or briefly show its loading screen.
    const sheet = document.createElement("dialog");
    sheet.className = "note-sheet";
    sheet.setAttribute("aria-label", "Private note to Yeehaa");
    sheet.innerHTML = `<button type="button" class="brain-box-close" aria-label="Close private note">✕</button>`;
    sheet.querySelector("button").addEventListener("click", () => sheet.close());
    sheet.addEventListener("close", async () => {
      // Keep the form painted while the browser fades the dialog out.
      await Promise.allSettled((sheet.getAnimations?.() || []).map(a => a.finished));
      if (!sheet.open && sheet.contains(panel)) leave();
    });
    phone.addEventListener("change", () => { if (sheet.open) sheet.close(); });
    const panel = document.createElement("section");
    panel.className = "private-note";
    panel.innerHTML = `<button type="button">← Back to Ask</button><h2>Private note to Yeehaa</h2><p role="status"></p>`;
    const back = panel.querySelector("button");
    const status = panel.querySelector("p");
    let original, message, showing = false;
    new MutationObserver(attach).observe(host, { childList: true });
    attach();
    // Web Chat tracks the keyboard only for its own input.
    const viewport = window.visualViewport;
    function fitNote(event) {
      if (!viewport || !(sheet.open || host.hasAttribute("data-ask-sheet"))) return;
      const surface = sheet.open ? sheet : host;
      surface.style.setProperty("--note-top", `${viewport.offsetTop}px`);
      surface.style.setProperty("--note-height", `${viewport.height}px`);
      // The keyboard may finish opening after the browser has focused a field.
      const field = document.activeElement;
      if (event?.type === "resize" && panel.contains(field) && field.matches("input, textarea")) {
        field.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    }
    function leave() {
      showing = false;
      if (sheet.open) sheet.close();
      sheet.remove();
      viewport?.removeEventListener("resize", fitNote);
      viewport?.removeEventListener("scroll", fitNote);
      host.style.removeProperty("--note-top");
      host.style.removeProperty("--note-height");
      panel.remove();
      contact.title = message && message.value !== original ? "Resume private note" : "Send a private note to Yeehaa";
      contact.querySelector("span").textContent = contact.title;
    }
    back.addEventListener("click", () => {
      function resume() {
        // Let the outgoing dialog cover the incoming chat during the handoff.
        if (sheet.open) sheet.close();
        else leave();
        host.querySelector("textarea")?.focus({ preventScroll: true });
      }
      if (!phone.matches && !host.querySelector(".guest-message, .brain-box-notice")) close(false, resume);
      else resume();
    });
    panel.addEventListener("keydown", event => {
      if (event.key === "Escape" && !sheet.open) {
        event.stopPropagation();
        back.click();
      }
    });
    new MutationObserver(() => {
      if (!panel.isConnected || sheet.contains(panel)) return;
      if (host.hasAttribute("data-ask-sheet")) fitNote();
      else if (!atlas.hasAttribute("data-reading")) leave();
    }).observe(atlas, { subtree: true, attributeFilter: ["data-reading", "data-ask-sheet"] });

    // Both entrances use one form and one draft. Keep the server's validation,
    // token and honeypot, and show its confirmation without leaving the map.
    panel.addEventListener("submit", async event => {
      event.preventDefault();
      if (panel.hasAttribute("aria-busy")) return;
      const form = event.target;
      const data = new URLSearchParams(new FormData(form));
      panel.setAttribute("aria-busy", "true");
      form.inert = true;
      status.textContent = "Sending your note…";
      try {
        const response = await fetch(contact.href, { method: "POST", mode: "same-origin", body: data });
        const page = new DOMParser().parseFromString(await response.text(), "text/html");
        const result = page.querySelector('[data-form="contact"]');
        if (response.ok && response.redirected && new URL(response.url).pathname === contact.pathname + "/thanks" && result) {
          form.remove();
          status.textContent = result.querySelector(".form__intro")?.textContent || "Your private note was saved.";
          // Clear only the copy that was handed off, not a new Ask draft.
          const input = host.querySelector(".prompt-row textarea, .atlas__composer textarea");
          if (input && original && input.value === original) {
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(input, "");
            input.dispatchEvent(new Event("input", { bubbles: true }));
          }
          message = original = undefined;
        } else {
          const errors = [...(result?.querySelectorAll('[role="alert"], .form__error') || [])];
          if (!errors.length) throw new Error();
          status.textContent = errors.map(error => error.textContent).join(" ");
        }
      } catch {
        status.textContent = "Couldn’t confirm delivery. Your draft is still here.";
      } finally {
        form.inert = false;
        panel.removeAttribute("aria-busy");
        if (panel.isConnected) back.focus();
      }
    });

    invitation.addEventListener("click", write);
    contact.addEventListener("click", write);
    async function write(event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (panel.isConnected) {
        if (sheet.contains(panel) && !sheet.open) sheet.showModal();
        else if (!phone.matches) open();
        (message || back).focus();
        return;
      }
      if (panel.hasAttribute("aria-busy")) return;
      const draft = host.querySelector("textarea").value;
      // Only the unsent question crosses over. Never pass the transcript,
      // reply address or private edits back to the chat client.
      if (!message) {
        panel.setAttribute("aria-busy", "true");
        contact.setAttribute("aria-busy", "true");
        invitation.setAttribute("aria-busy", "true");
        try {
          const response = await fetch(contact.href, { mode: "same-origin", redirect: "error", cache: "no-store" });
          if (!response.ok) throw new Error();
          const page = new DOMParser().parseFromString(await response.text(), "text/html");
          const form = page.querySelector('[data-form="contact"] form[method="post"]');
          if (!form?.querySelector('textarea[name="message"]') || !form.querySelector('input[name="token"]')) throw new Error();
          // Keep the native action as a fallback.
          form.action = contact.href;
          status.textContent = page.querySelector('[data-form="contact"] .form__intro')?.textContent || "Only Yeehaa receives this note.";
          panel.append(form);
          message = form.querySelector('textarea[name="message"]');
        } catch {
          const link = document.createElement("a");
          link.href = contact.href;
          link.textContent = "Open the contact page";
          status.replaceChildren("Couldn’t load the form. Your question is still in Ask. ", link);
        } finally {
          contact.removeAttribute("aria-busy");
          invitation.removeAttribute("aria-busy");
          panel.removeAttribute("aria-busy");
        }
      }
      if (message && (original === undefined || message.value === original)) message.value = original = draft;
      // Present the complete form in one paint. Reuse the chat sheet only
      // when the visitor already has it open.
      showing = true;
      if (phone.matches && !host.hasAttribute("data-ask-sheet")) {
        sheet.append(panel);
        atlas.append(sheet);
        sheet.showModal();
      } else {
        open();
        host.append(panel);
        if (!phone.matches && atlas.getBoundingClientRect().top < 0) {
          atlas.scrollIntoView({ block: "end", behavior: "instant" });
        }
      }
      viewport?.addEventListener("resize", fitNote);
      viewport?.addEventListener("scroll", fitNote);
      fitNote();
      panel.scrollTop = 0;
      const target = !phone.matches && message && (message.value ? message.form.elements.namedItem("name") : message);
      (target || back).focus({ preventScroll: true });
    }
  }

  function addIndex(legend, marks, topics) {
    const index = document.createElement("dialog");
    if (!index.showModal) return;
    index.className = "work-index";
    index.setAttribute("aria-labelledby", "work-title");
    index.innerHTML = `
      <div class="work-controls">
        <div class="work-head">
          <h2 id="work-title">Work index</h2>
          <form method="dialog"><button aria-label="Close index">×</button></form>
        </div>
        <nav class="work-sections" aria-label="Work collections"></nav>
        <input type="search" autofocus aria-label="Search work" placeholder="Search by title, topic, type or year…">
        <p role="status"></p>
      </div>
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
      index.scrollTop = 0;
    }
    search.addEventListener("input", filter);
    function show(query) {
      search.value = query;
      index.showModal();
      filter();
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
    browse.addEventListener("click", () => show(""));
    index.setAttribute("closedby", "any");
    document.body.append(index);
    if (!compactHeader(browse, index.querySelector(".work-sections"), legend)) {
      browse.textContent = "Work index";
      legend.append(browse);
    }
    if (location.hash === "#work") {
      history.replaceState(history.state, "", location.pathname + location.search);
      browse.focus({ preventScroll: true });
      show("");
    }
  }

  // Draw a single exposure beneath the interactive marks. Twenty percent
  // bleed on every side keeps the edge of the image outside the map.
  function drawRelief(field, marks) {
    if (!window.Worker || !field.clientWidth || !field.clientHeight) return;
    const width = Math.min(3000, Math.ceil(field.clientWidth * 2.8));
    const height = Math.min(1800, Math.ceil(field.clientHeight * 2.8));
    const points = marks.map(({ style }) => [parseFloat(style.left), parseFloat(style.top)]);
    const worker = new Worker("/scripts/relief.js?v=depth");
    worker.onmessage = ({ data }) => {
      const image = data.image ?? data;
      function surface() {
        const canvas = document.createElement("canvas");
        canvas.className = "relief";
        canvas.setAttribute("aria-hidden", "true");
        canvas.width = width;
        canvas.height = height;
        return canvas;
      }
      const canvas = surface();
      const draw = data.image && weave(canvas, image, points);
      function still() {
        const fallback = surface();
        const ctx = fallback.getContext("2d");
        if (!ctx) return;
        // The worker kept the unwarped exposure in alpha. Restore its tint.
        for (let i = 0; i < image.data.length; i += 4) {
          image.data[i] = 245;
          image.data[i + 1] = 240;
        }
        ctx.putImageData(image, 0, 0);
        field.prepend(fallback);
      }
      if (!draw) return still();
      field.prepend(canvas);
      playRelief(canvas, draw, still);
    };
    worker.postMessage({ width, height, points, depth: true });
  }

  // The exposure itself is the fabric. Pin it around each link, letting the
  // fibres between them bend independently. Only the mesh moves each frame.
  function weave(canvas, image, points) {
    const gl = canvas.getContext("webgl", { antialias: false, depth: false });
    if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(image.width, image.height)) return;
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, `
      attribute vec3 knot;
      uniform float time;
      uniform vec2 size;
      uniform vec4 brush;
      varying vec2 threadAt;
      varying vec2 hazeAt;
      void main() {
        vec2 p = knot.xy * vec2(11., 7.);
        float tide = sin(p.x * 1.6 + p.y - time * .54);
        float eddy = cos(p.y * 2.4 - p.x + time * .39);
        vec2 drift = vec2(eddy, tide);
        vec2 curl = vec2(
          sin(p.x * 3. + time * .65 + tide),
          cos(p.x * 3.2 - p.y * 2. + time * .81 + eddy)
        );
        // The pointer combs the close strands; the distant grain barely stirs.
        vec2 d = (knot.xy - brush.xy) * size / 140.;
        vec2 pull = brush.zw * exp(-dot(d,d));
        float slack = knot.z * smoothstep(0., 1.7, time);
        threadAt = knot.xy + slack * (vec2(.006, .011) * (drift + .62 * curl) - pull);
        hazeAt = knot.xy + slack * (vec2(.003, .006) * (drift - .5 * curl) - .18 * pull);
        gl_Position = vec4((knot.xy - .5) * vec2(2., -2.), 0., 1.);
      }`);
    attach(gl.FRAGMENT_SHADER, `
      precision highp float;
      uniform sampler2D exposure;
      varying vec2 threadAt;
      varying vec2 hazeAt;
      void main() {
        float a = texture2D(exposure, threadAt).r;
        float b = texture2D(exposure, hazeAt).g;
        // Add the two exposures before tone mapping: f(x) = x / (x + .58).
        float alpha = 1. - (1. - a) * (1. - b) / max(1. - a * b, .0001);
        gl_FragColor = vec4(vec3(245., 240., 229.) / 255. * alpha, alpha);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    // Apply the same bleed as the worker. Measure in image space so each
    // anchor holds a small circular neighbourhood even on tall screens.
    const pins = points.map(([x, y]) => [(x + 20) / 140, (y + 20) / 140]);
    const mesh = [];
    const radius = .04 * Math.sqrt(image.width * image.height);
    const cols = 160, rows = 96;
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        const x = col / cols, y = row / rows;
        let free = 1;
        for (const [u, v] of pins) {
          const dx = (x - u) * image.width, dy = (y - v) * image.height;
          const d = (dx * dx + dy * dy) / (radius * radius);
          if (d < 1) free *= d * (2 - d);
        }
        mesh.push(x, y, free);
      }
    }
    const indices = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const a = row * (cols + 1) + col, b = a + cols + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
    const knot = gl.getAttribLocation(program, "knot");
    gl.enableVertexAttribArray(knot);
    gl.vertexAttribPointer(knot, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    if (gl.getError() !== gl.NO_ERROR) return;
    const time = gl.getUniformLocation(program, "time");
    const size = gl.getUniformLocation(program, "size");
    const brush = gl.getUniformLocation(program, "brush");
    const count = indices.length;
    return (seconds, hand) => {
      gl.uniform1f(time, seconds);
      gl.uniform2f(size, hand.width, hand.height);
      gl.uniform4f(brush, hand.x, hand.y, hand.dx, hand.dy);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    };
  }

  function playRelief(canvas, draw, still) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "atlas-motion";
    legend.insertBefore(toggle, legend.querySelector("[data-theme-toggle], .browse-work, .to-questions"));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const index = document.querySelector(".work-index");
    let paused = false, visible = false, frame = 0, last = 0, elapsed = 0;
    try { paused = localStorage.getItem("atlas-motion") === "paused"; } catch {}

    // A little drag, not a lens: follow a moving hand and relax back into
    // the ambient current when it stops. No touch tracking or scroll capture.
    const hand = { x: 0, y: 0, dx: 0, dy: 0, width: 1, height: 1 };
    let aim = null;
    function point(event) {
      if (!frame || event.pointerType === "touch") return;
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      hand.width = box.width;
      hand.height = box.height;
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      if (!aim) { hand.x = x; hand.y = y; }
      aim = { x, y };
    }
    function release() { aim = null; }
    field.addEventListener("pointermove", point);
    field.addEventListener("pointerleave", release);

    function tick(now) {
      frame = requestAnimationFrame(tick);
      if (now - last < 32) return;
      const dt = Math.min(80, now - last) / 1000;
      elapsed += dt;
      last = now;
      const dx = aim ? aim.x - hand.x : 0, dy = aim ? aim.y - hand.y : 0;
      const follow = 1 - Math.exp(-dt * 12);
      hand.x += dx * follow;
      hand.y += dy * follow;
      // Ease small sweeps into the grain; even a flick moves it at most 22px.
      const pull = 22 / (50 + Math.hypot(dx * hand.width, dy * hand.height));
      const ease = 1 - Math.exp(-dt * 5.5);
      hand.dx += (dx * pull - hand.dx) * ease;
      hand.dy += (dy * pull - hand.dy) * ease;
      draw(elapsed, hand);
    }
    function sync() {
      cancelAnimationFrame(frame);
      frame = 0;
      release();
      toggle.title = paused ? "Play map animation" : "Pause map animation";
      toggle.setAttribute("aria-label", toggle.title);
      toggle.toggleAttribute("data-paused", paused);
      if (paused || !visible || document.hidden || reduced.matches ||
          atlas.hasAttribute("data-reading") || field.closest("[data-ask-sheet]")) return;
      // Dialogs lose `open` before their exit is painted. Avoid competing
      // with that last transition for GPU time on the full-size canvas.
      for (const dialog of [index, atlas.querySelector(".note-sheet")]) {
        if (dialog?.open) return;
        const exit = dialog?.getAnimations?.().find(a => a.transitionProperty === "opacity" && a.playState === "running");
        if (exit) {
          exit.finished.then(sync, sync);
          return;
        }
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    toggle.addEventListener("click", () => {
      paused = !paused;
      sync();
      try { localStorage.setItem("atlas-motion", paused ? "paused" : "playing"); } catch {}
    });
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    watch.observe(field);
    const activity = new MutationObserver(sync);
    activity.observe(atlas, { subtree: true, attributeFilter: ["data-reading", "data-ask-sheet", "open"] });
    if (index) activity.observe(index, { attributeFilter: ["open"] });
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    canvas.addEventListener("webglcontextlost", () => {
      cancelAnimationFrame(frame);
      field.removeEventListener("pointermove", point);
      field.removeEventListener("pointerleave", release);
      watch.disconnect();
      activity.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
      toggle.remove();
      canvas.remove();
      still();
    }, { once: true });
    draw(0, hand);
    sync();
  }
})();

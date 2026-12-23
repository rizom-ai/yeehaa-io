import { describe, expect, it } from "bun:test";
import site from "../src/site";

// Keep the builder's routes available in one navigation row.
describe("yeehaa site chrome", () => {
  const css = site.themeOverride;

  it("keeps the public Projects navigation and paths for case studies", () => {
    expect(site.entityDisplay["case-study"]).toMatchObject({
      label: "Project", pluralName: "projects", navigation: { priority: 20 },
    });
    expect(site.entityDisplay).not.toHaveProperty("project");
    expect(css).toContain(".atlas__mark--case-study");
  });

  it("sets the header menu and footer labels in the body face, not spaced capitals", () => {
    expect(css).toMatch(/\.nav-link \{[^}]*font-family: var\(--font-body\)/);
    expect(css).toMatch(/\.nav-link \{[^}]*text-transform: none/);
    expect(css).toMatch(
      /footer \.font-mono\.uppercase \{[^}]*text-transform: none/,
    );
  });

  it("keeps the phone header slim", () => {
    const phone = css.slice(css.indexOf("@media (max-width: 47.99rem)"));
    expect(phone).toMatch(/header\.sticky \{[^}]*padding-block: \.6rem/);
  });
});

// Run without a Brain or network. A hidden field leaves the drawing worker
// offline and exercises the list as an independent way to reach the work.
const chrome =
  process.env.BUN_CHROME_PATH ||
  Bun.which("google-chrome-stable") ||
  Bun.which("google-chrome") ||
  Bun.which("chromium");

it.skipIf(!chrome)("indexes the atlas links and preserves the contact invitation", async () => {
  await using view = new Bun.WebView({
    backend: { type: "chrome", path: chrome! },
    width: 1024,
    height: 768,
  });
  const page = `<!doctype html><html data-theme="light"><head>
    <base href="https://example.org/">
    <style>
      * { box-sizing: border-box; margin: 0; }
      header.sticky { position: sticky; top: 0; z-index: 50; }
      .atlas, .atlas__legend { position: relative; }
      .prompt-row { display: flex; }
      ${site.themeOverride}
      .work-index li { min-height: 65vh; }
    </style>
    </head><body>
    <header class="sticky"><div><div>
      <a href="/" class="text-logo">Yeehaa</a>
      <nav aria-label="Main navigation">
        <a href="/essays" class="nav-link">Essays</a>
        <a href="/projects" class="nav-link">Projects</a>
        <a href="/presentations" class="nav-link">Presentations</a>
        <a href="/agents" class="nav-link">Agents</a>
        <a href="/about" class="nav-link">About</a>
      </nav>
      <div><button data-theme-toggle aria-label="Change theme"></button></div>
      <button id="mobile-menu-button"></button>
    </div></div><nav id="mobile-menu"></nav></header>
    <section class="atlas" data-atlas>
      <div class="atlas__talk">
        <h1>New <em>work</em></h1>
        <div class="atlas__ask" data-ask-box><div class="prompt-row"><textarea rows="1" placeholder="Ask…"></textarea><button class="send">↑</button></div></div>
        <div class="atlas__door"><a class="atlas__contact" href="/contact">Write to me</a></div>
      </div>
      <div data-atlas-field hidden>
        <span data-atlas-zone aria-hidden="true">memory</span>
        <div data-atlas-mark data-atlas-key="case-study:z" style="left:25%;top:30%">
          <a href="/projects/z"><span data-atlas-tip><b>Zine</b><span>Project, 2024</span></span></a>
        </div>
        <div data-atlas-mark data-atlas-key="post:a" class="atlas__mark--latest" style="left:60%;top:80%">
          <a href="/essays/a"><span data-atlas-tip><b>Archive</b><em>memory</em></span></a>
        </div>
      </div>
      <p class="atlas__legend"><span class="atlas__key--post">Essay</span></p>
    </section>
    <script>${site.staticAssets["/scripts/field-guide.js"]}</script></body></html>`;
  await view.navigate(`data:text/html,${encodeURIComponent(page)}`);
  const query = (selector: string, property: string) =>
    view.evaluate(`document.querySelector('${selector}').${property}`);
  // Wait for the specific surface, not the map's ambient motion or a timer.
  const settled = (selector: string) => view.evaluate(
    `Promise.allSettled(document.querySelector('${selector}').getAnimations().map(a => a.finished)).then(() => true)`,
  );
  expect(await query("h1 em", "textContent")).toBe("work");
  expect(await query(".latest-work a", "pathname")).toBe("/essays/a");
  expect(await view.evaluate(`Array.from(document.querySelectorAll('header a,header button'), el => el.textContent)`)).toEqual(["Yeehaa", "Work", "About", "Write to me"]);
  expect(await view.evaluate(`document.querySelector('#mobile-menu, #mobile-menu-button') === null`)).toBe(true);
  expect(await view.evaluate(`document.querySelector('.atlas__legend [data-theme-toggle]') !== null`)).toBe(true);
  await view.evaluate('document.documentElement.dataset.theme = "dark"');
  expect(await query("header .contact-link", "search")).toBe("?theme=dark");

  // Keep the real URL as a fallback. Once ready both entrances use the dock.
  expect(await query(".contact-link", "pathname")).toBe("/contact");
  await view.evaluate(`(() => {
    window.fetch = async (url, options) => {
      window.request = [url, options.method || 'GET', options.body?.get('message') ?? null];
      if (options.method === 'POST') return {
        ok: true, redirected: true, url: 'https://example.org/contact/thanks',
        text: async () => '<div data-form="contact"><p class="form__intro">Note saved</p></div>',
      };
      return new Response('<div data-form="contact"><form method="post"><input name="token" type="hidden"><input name="name"><textarea name="message"></textarea><button type="submit">Send</button></form></div>');
    };
    document.querySelector('[data-ask-box]').setAttribute('data-ask-ready', '');
  })()`);
  expect(await query("header a.contact-link", "pathname")).toBe("/contact");
  expect(await query("header a.contact-link", "href")).toBe(await query(".write-note", "href"));
  // The dock is usable without a launch click. Writing doesn't move the map.
  await view.click(".prompt-row textarea");
  expect(await view.evaluate("document.activeElement.tagName")).toBe("TEXTAREA");
  expect(await query(".atlas", 'hasAttribute("data-reading")')).toBe(false);
  const dockBottom = () => view.evaluate('document.querySelector(".atlas__ask").getBoundingClientRect().bottom + scrollY');
  const resting = await dockBottom();
  await view.type("An unsent question");
  await view.click(".prompt-row .write-note");
  await view.click(".private-note textarea");
  expect(await query(".atlas", 'hasAttribute("data-reading")')).toBe(true);
  expect(await dockBottom()).toBe(resting);
  expect(await query("h1", "offsetHeight")).toBeGreaterThan(0);
  expect(await view.evaluate("window.request")).toEqual(["https://example.org/contact?theme=dark", "GET", null]);
  expect(await query(".private-note textarea", "value")).toBe("An unsent question");
  expect(await query(".private-note form", "action")).toBe("https://example.org/contact?theme=dark");
  await view.evaluate('document.querySelector(".private-note textarea").value = "Private edit"');
  await view.click(".private-note > button");
  await settled(".atlas__ask");
  expect(await query(".prompt-row textarea", "value")).toBe("An unsent question");
  expect(await query(".atlas", 'hasAttribute("data-reading")')).toBe(false);
  await view.click("header a.contact-link");
  expect(await query(".private-note textarea", "value")).toBe("Private edit");
  await view.click(".private-note form button");
  expect(await view.evaluate("window.request")).toEqual(["https://example.org/contact?theme=dark", "POST", "Private edit"]);
  expect(await query(".private-note [role=status]", "textContent")).toBe("Note saved");
  await view.click(".private-note > button");
  await settled(".atlas__ask");
  expect(await query(".prompt-row textarea", "value")).toBe("");
  await view.press("Escape");
  expect(await view.evaluate('document.activeElement.matches(".write-note")')).toBe(true);

  if (await query(".key-toggle", "offsetWidth")) await view.click(".key-toggle");
  await view.click(".atlas__key--post");
  expect(await query(".atlas__key--post", "ariaPressed")).toBe("true");
  await view.evaluate('document.querySelector("[data-atlas-zone] button").click()');
  expect(await query("dialog input", "value")).toBe("memory");
  expect(await query("dialog [role=status]", "textContent")).toBe("1 of 2 works");
  await view.click("dialog button");
  await settled("dialog");

  await view.click("header .browse-work");
  await settled("dialog");
  expect(await view.evaluate(`Array.from(document.querySelectorAll('.work-sections a'), a => a.pathname)`)).toEqual([
    "/essays", "/projects", "/presentations",
  ]);
  expect(await query("dialog input", "value")).toBe("");
  const links = await view.evaluate(
    `Array.from(document.querySelectorAll('dialog li a'), a => a.pathname)`,
  );
  expect(links).toEqual(["/essays/a", "/projects/z"]);

  // Center the index and let the whole panel own the scrollbar.
  expect(await view.evaluate(`(() => {
    const rect = document.querySelector('dialog').getBoundingClientRect();
    return Math.abs(rect.left + rect.width / 2 - innerWidth / 2);
  })()`)).toBeLessThan(1);
  const searchTop = await query("dialog input", "getBoundingClientRect().top");
  await view.evaluate('document.querySelector("dialog").scrollTop = 120');
  expect(await query("dialog", "scrollTop")).toBe(120);
  expect(await query("dialog input", "getBoundingClientRect().top")).toBe(searchTop);
  await view.type("MEMORY");
  expect(await query("dialog", "scrollTop")).toBe(0);
  expect(await query("dialog li:not([hidden]) a", "pathname")).toBe("/essays/a");
  expect(await query("dialog li[hidden] a", "pathname")).toBe("/projects/z");
  await view.click("dialog button");
  expect(await query("dialog", "open")).toBe(false);
  await settled("dialog");

  // An open marker can still be present while the phone sheet rises, before
  // the guest bundle hides the page. The sheet must own hits from frame one.
  await view.resize(390, 667);
  await view.evaluate(`(() => {
    const mark = document.createElement('button');
    mark.style.cssText = 'position:fixed;inset:50% auto auto 0;width:40px;height:40px;z-index:4';
    document.querySelector('.atlas').append(mark);
    document.querySelector('[data-ask-box]').setAttribute('data-ask-sheet', '');
  })()`);
  expect(await view.evaluate('document.querySelector("[data-ask-sheet]").contains(document.elementFromPoint(10, 350))')).toBe(true);
  await view.evaluate('document.querySelector(".write-note").click()');
  await view.click(".private-note textarea");
  await settled(".atlas__ask");
  await settled(".private-note");
  await view.evaluate(`(() => {
    Object.defineProperty(visualViewport, 'height', { value: 320 });
    visualViewport.dispatchEvent(new Event('resize'));
  })()`);
  expect(await query(".atlas__ask", "offsetHeight")).toBe(320);
  expect(await query(".private-note textarea", "getBoundingClientRect().bottom")).toBeLessThanOrEqual(320);

  // On a cold page, focusing the initial Ask field starts a guest session
  // and paints the chat loading sheet. A private note must bypass it.
  await view.evaluate(`(() => {
    const host = document.querySelector('[data-ask-box]');
    host.removeAttribute('data-ask-sheet');
    host.querySelector('.prompt-row').outerHTML = '<div class="atlas__composer"><textarea></textarea><button data-ask-send></button></div>';
    window.chatOpened = false;
    host.querySelector('textarea').addEventListener('focus', () => { window.chatOpened = true; });
  })()`);
  await view.click("header a.contact-link");
  expect(await view.evaluate("window.chatOpened")).toBe(false);
  expect(await query(".note-sheet", "open")).toBe(true);
  expect(await query(".note-sheet textarea", "value")).toBe("");
}, 30_000); // Allow for a cold Chrome launch on a hosted CI runner.

import { describe, expect, it } from "bun:test";
import site from "../src/site";

// Keep the default layout's navigation and mobile controls.
describe("yeehaa site chrome", () => {
  const css = site.themeOverride;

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
  });
  const page = `<!doctype html><html data-theme="light"><head>
    <base href="https://example.org/">
    </head><body>
    <header class="sticky"><button id="mobile-menu-button"></button></header>
    <section data-atlas>
      <div class="atlas__talk">
        <h1>New <em>work</em></h1>
        <div class="atlas__door"><a class="atlas__contact" href="/contact">Write to me</a></div>
      </div>
      <div data-atlas-field hidden>
        <span data-atlas-zone aria-hidden="true">memory</span>
        <div data-atlas-mark data-atlas-key="project:z" style="left:25%;top:30%">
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
  expect(await query("h1 em", "textContent")).toBe("work");
  expect(await query(".latest-work a", "pathname")).toBe("/essays/a");
  expect(await query("header a", "textContent")).toBe("Write to me");
  await view.evaluate('document.documentElement.dataset.theme = "dark"');
  expect(await query("header a", "search")).toBe("?theme=dark");

  await view.click(".atlas__key--post");
  expect(await query(".atlas__key--post", "ariaPressed")).toBe("true");
  await view.evaluate('document.querySelector("[data-atlas-zone] button").click()');
  expect(await query("dialog input", "value")).toBe("memory");
  expect(await query("dialog [role=status]", "textContent")).toBe("1 of 2 works");
  await view.click("dialog button");

  await view.click(".browse-work");
  expect(await query("dialog input", "value")).toBe("");
  const links = await view.evaluate(
    `Array.from(document.querySelectorAll('dialog li a'), a => a.pathname)`,
  );
  expect(links).toEqual(["/essays/a", "/projects/z"]);
  await view.type("MEMORY");
  expect(await query("dialog li:not([hidden]) a", "pathname")).toBe("/essays/a");
  expect(await query("dialog li[hidden] a", "pathname")).toBe("/projects/z");
  await view.click("dialog button");
  expect(await query("dialog", "open")).toBe(false);
}, 30_000); // Allow for a cold Chrome launch on a hosted CI runner.

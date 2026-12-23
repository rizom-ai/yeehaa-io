import type { SiteDefinitionOverrides } from "@rizom/site";
import theme from "./field-guide.css" with { type: "text" };
import guide from "./field-guide.boot.js" with { type: "text" };
import relief from "./relief.worker.js" with { type: "text" };
import mark from "./mark.svg" with { type: "text" };

const guidePath = "/scripts/field-guide.js";

/**
 * Local yeehaa site.
 *
 * Layers Yeehaa's entity labels and navigation order over the explicit
 * `@brains/site-default` base selected in brain.yaml. The base continues to
 * own the professional routes and layout.
 */
const site = {
  entityDisplay: {
    // Primary nav order. Entity nav items default to priority 40 and would
    // otherwise fall back to registration order; Agents stays at the default
    // and About sits at 90.
    post: {
      label: "Essay",
      navigation: { priority: 10 },
    },
    "case-study": {
      label: "Project",
      pluralName: "projects",
      navigation: { priority: 20 },
    },
    deck: {
      label: "Presentation",
      navigation: { priority: 30 },
    },
    series: {
      label: "Series",
      navigation: { slot: "secondary" },
    },
    topic: {
      label: "Topic",
      navigation: { slot: "secondary" },
    },
    link: {
      label: "Link",
      navigation: { slot: "secondary" },
    },
    base: {
      label: "Note",
      navigation: { show: false },
    },
    "social-post": {
      label: "Social Post",
      pluralName: "social-posts",
      navigation: { slot: "secondary" },
    },
    newsletter: {
      label: "Newsletter",
      navigation: { slot: "secondary" },
    },
  },
  // The authored opening: the atlas homepage and its contact door.
  pluginConfig: { homepageOpening: true },
  themeOverride: theme,
  headScripts: [
    // Start the atlas at night without overriding a visitor's theme choice.
    `<script>if (!localStorage.getItem('theme')) document.documentElement.dataset.theme = 'dark';</script>`,
    `<script src="${guidePath}" defer></script>`,
  ],
  staticAssets: {
    [guidePath]: guide,
    "/scripts/relief.js": relief,
    "/favicon.svg": mark,
  },
} satisfies SiteDefinitionOverrides & {
  pluginConfig: { homepageOpening: boolean };
};

export default site;

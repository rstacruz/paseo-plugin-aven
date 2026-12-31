import { strict as assert } from "node:assert";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(file: string) {
  return readFileSync(path.join(root, file), "utf8");
}

function exists(file: string) {
  const full = path.join(root, file);
  return existsSync(full) && statSync(full).size > 1000;
}

describe("publishing metadata", () => {
  const manifest = JSON.parse(read("paseo-plugin.json")) as {
    description?: string;
    icon?: string;
    media?: string[];
  };
  const pkg = JSON.parse(read("package.json")) as {
    name?: string;
    description?: string;
    files?: string[];
    license?: string;
    repository?: { url?: string };
  };
  const readme = read("README.md");
  const overview = read("OVERVIEW.md");

  it("declares a description, icon, media, license and repository", () => {
    assert.equal(typeof manifest.description, "string");
    assert.ok((manifest.description ?? "").length > 0, "manifest description is set");
    assert.equal(manifest.description, pkg.description);
    assert.equal(pkg.name, "@rstacruz/paseo-aven");
    assert.equal(manifest.icon, "assets/icon.png");
    assert.equal(pkg.license, "MIT");
    assert.ok(pkg.repository?.url?.includes("paseo-plugin-aven"), "repository points at the GitHub repo");
    assert.ok(read("LICENSE").includes("MIT License"), "LICENSE file is present");
  });

  it("ships existing icon and screenshot assets referenced by the listing", () => {
    assert.ok(manifest.icon !== undefined && exists(manifest.icon), "icon file exists");
    assert.ok(Array.isArray(manifest.media) && manifest.media.length >= 5, "media lists the screenshots");
    for (const file of manifest.media ?? []) {
      assert.ok(exists(file), `media file exists: ${file}`);
      assert.ok(readme.includes(file), `README references ${file}`);
      assert.ok(overview.includes(file), `OVERVIEW references ${file}`);
    }
    assert.ok(exists("demo/aven-demo.png"), "demo PNG exists");
    assert.ok(readme.includes("demo/aven-demo.png"), "README shows the demo image");
    assert.ok(overview.includes("demo/aven-demo.png"), "OVERVIEW shows the demo image");
    assert.ok(exists("demo/aven-demo.html"), "demo HTML exists");
    assert.ok(exists("demo/catalogue.html"), "catalogue HTML exists");
  });

  it("includes docs and assets in the published files", () => {
    for (const entry of ["paseo-plugin.json", "README.md", "CHANGELOG.md", "OVERVIEW.md", "OVERVIEW.*.md", "assets/", "demo/aven-demo.png"]) {
      assert.ok(pkg.files?.includes(entry), `package files include ${entry}`);
    }
  });

  it("keeps the overview free of install commands and reviewer guidance", () => {
    assert.ok(!/\bpaseo plugin add\b/.test(overview), "OVERVIEW must not contain paseo plugin add");
    assert.ok(!/\bnpm install\b/.test(overview), "OVERVIEW must not contain npm install");
    assert.ok(!/\bnpm i\b/.test(overview), "OVERVIEW must not contain npm i");
    assert.ok(!/<callout\b/i.test(overview), "OVERVIEW has no callout tags");
    assert.ok(!overview.includes("—"), "OVERVIEW has no em dashes");
    assert.ok(!overview.startsWith("# Aven —"), "OVERVIEW title has no em dash");
  });

  it("keeps both docs concise and free of single-bullet or bold lead-in lists", () => {
    for (const [name, text] of [
      ["README.md", readme],
      ["OVERVIEW.md", overview],
    ]) {
      const sections = text.split(/^## /m).slice(1);
      for (const section of sections) {
        const title = section.split("\n")[0];
        const words = section.trim().split(/\s+/).length;
        assert.ok(words <= 200, `${name} section "${title}" has ${words} words`);
      }
      assert.ok(!/^\*\*[^*]+\*\*$/m.test(text), `${name} has no standalone bold lead-in lines`);
      let run = 0;
      for (const line of text.split("\n")) {
        if (/^[-*] /.test(line)) {
          run += 1;
        } else {
          assert.notEqual(run, 1, `${name} has a single-bullet list`);
          run = 0;
        }
      }
      assert.notEqual(run, 1, `${name} has a single-bullet list`);
    }
  });
});

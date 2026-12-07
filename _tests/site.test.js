const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const script = fs.readFileSync(path.join(__dirname, "../assets/gallery.js"), "utf8");
const albums = require("../_data/gallery.json").albums;

function buildSite(t) {
  const root = path.resolve(__dirname, "..");
  const destination = fs.mkdtempSync(path.join(os.tmpdir(), "jsg-site-test-"));
  t.after(() => fs.rmSync(destination, { recursive: true, force: true }));
  const build = spawnSync("bundle", [
    "exec", "jekyll", "build", "--baseurl", "/preview", "--destination", destination,
  ], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, BUNDLE_PATH: path.join(root, "vendor/bundle"), BUNDLE_FROZEN: "true" },
  });
  assert.equal(build.status, 0, build.error?.message || `${build.stdout}\n${build.stderr}`);
  return destination;
}

function findHtmlFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return findHtmlFiles(file);
    return entry.isFile() && entry.name.endsWith(".html") ? [file] : [];
  });
}

function galleryControls() {
  const listeners = {};
  let selected = 1;
  let focused;
  const choices = [0, 1, 2].map((index) => ({
    click: () => { selected = index; },
    focus: () => { focused = index; },
    set checked(value) { if (value) selected = index; },
  }));
  const dialog = {
    matches: (selector) => selector === ".photo-viewer",
    closest: () => ({ id: "album-2020-01-01" }),
    querySelector: (selector) => {
      if (selector === ".viewer-choice[checked]") return choices[1];
      assert.equal(selector, ".viewer-choice:checked");
      return choices[selected];
    },
    querySelectorAll: (selector) => {
      assert.equal(selector, ".viewer-choice");
      return choices;
    },
  };
  vm.runInNewContext(script, {
    document: {
      addEventListener: (type, handler, capture) => {
        if (type === "close") assert.equal(capture, true);
        (listeners[type] ||= []).push(handler);
      },
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    window: {
      location: new URL("https://jericho.example/gallery/"),
      history: { replaceState: () => assert.fail("The hash should not change") },
      addEventListener: () => {},
    },
  });

  function key(key, control = null, modifiers = {}) {
    let prevented = false;
    listeners.keydown[0]({
      key,
      target: { closest: (selector) => selector === ".photo-viewer[open]" ? dialog : control },
      preventDefault: () => { prevented = true; },
      ...modifiers,
    });
    return prevented;
  }
  return {
    choices,
    key,
    close: () => listeners.close.forEach((handler) => handler({ target: dialog })),
    selected: () => selected,
    focused: () => focused,
  };
}

test("gallery arrow keys move between photos without wrapping", () => {
  const gallery = galleryControls();
  assert.equal(gallery.key("ArrowRight"), true);
  assert.equal(gallery.selected(), 2);
  assert.equal(gallery.focused(), 2);
  gallery.key("ArrowRight");
  assert.equal(gallery.selected(), 2);
  assert.equal(gallery.key("ArrowDown"), true);
  assert.equal(gallery.selected(), 2);
  gallery.key("ArrowUp");
  assert.equal(gallery.selected(), 1);
  assert.equal(gallery.focused(), 1);
  gallery.key("ArrowLeft");
  gallery.key("ArrowLeft");
  assert.equal(gallery.selected(), 0);
  assert.equal(gallery.key("ArrowUp"), true);
  assert.equal(gallery.selected(), 0);
  assert.equal(gallery.key("ArrowDown"), true);
  assert.equal(gallery.selected(), 1);
  assert.equal(gallery.key("ArrowRight", null, { altKey: true }), false);
  assert.equal(gallery.selected(), 1);
  assert.equal(gallery.key("ArrowRight", null, { target: { closest: () => null } }), false);
  assert.equal(gallery.selected(), 1);
});

test("closing the gallery viewer resets its initial photo", () => {
  const gallery = galleryControls();
  gallery.key("ArrowRight");
  gallery.key("ArrowLeft");
  gallery.key("ArrowLeft");
  assert.equal(gallery.selected(), 0);
  gallery.close();
  assert.equal(gallery.selected(), 1);
});

function galleryPage(hash) {
  const listeners = {};
  const queuedCloses = [];
  const location = new URL(`https://jericho.example/gallery/${hash}`);
  const elements = {};
  const filter = { value: "2019" };
  const dispatch = (type, target) => (listeners[type] || []).forEach((handler) => handler({ target }));

  function makeAlbum(key, year, photoCount) {
    const album = {
      id: `album-${key}`,
      dataset: { year },
      open: false,
      matches: (selector) => selector === ".album-card",
      closest: (selector) => selector === ".album-card" ? album : null,
      scrollIntoView: () => {},
    };
    elements[album.id] = album;
    album.viewers = Array.from({ length: photoCount }, (_, initial) => {
      let checked = initial;
      const viewer = {
        open: false,
        matches: (selector) => selector === ".photo-viewer" || (selector === ".photo-viewer[open]" && viewer.open),
        closest: (selector) => ({ ".album-card": album, ".photo-viewer[open]": viewer.open ? viewer : null })[selector],
        querySelector: (selector) => selector === ".viewer-choice:checked" ? choices[checked] : choices[initial],
        querySelectorAll: () => choices,
        showModal: () => {
          viewer.open = true;
          dispatch("toggle", viewer);
        },
        close: () => {
          viewer.open = false;
          queuedCloses.push(viewer);
        },
        select: (index) => {
          checked = index;
          dispatch("change", choices[index]);
        },
      };
      const choices = Array.from({ length: photoCount }, (_, index) => ({
        get checked() { return checked === index; },
        set checked(value) { if (value) checked = index; },
        matches: (selector) => selector === ".viewer-choice",
        closest: (selector) => viewer.closest(selector),
      }));
      const photo = {
        id: `${album.id}-photo-${initial + 1}`,
        matches: (selector) => selector === ".gallery-photo",
        closest: album.closest,
        querySelector: () => viewer,
      };
      elements[photo.id] = photo;
      return viewer;
    });
    return album;
  }

  const albumA = makeAlbum("2020-01-01", "2020", 2);
  const albumB = makeAlbum("2019-01-01", "2019", 1);
  const viewers = [...albumA.viewers, ...albumB.viewers];
  vm.runInNewContext(script, {
    document: {
      addEventListener: (type, handler) => { (listeners[type] ||= []).push(handler); },
      getElementById: (id) => id === "gallery-year" ? filter : elements[id] || null,
      querySelector: (selector) => {
        assert.equal(selector, ".photo-viewer[open]");
        return viewers.find((viewer) => viewer.open) || null;
      },
      querySelectorAll: (selector) => {
        assert.equal(selector, ".photo-viewer[open]");
        return viewers.filter((viewer) => viewer.open);
      },
    },
    window: {
      location,
      history: { replaceState: (state, title, url) => { location.href = new URL(url, location).href; } },
      addEventListener: (type, handler) => { (listeners[type] ||= []).push(handler); },
    },
  });

  return {
    albumA,
    albumB,
    filter,
    location,
    navigate: (fragment) => {
      location.hash = fragment;
      dispatch("hashchange");
      while (queuedCloses.length) dispatch("close", queuedCloses.shift());
    },
    close: (viewer) => {
      viewer.close();
      while (queuedCloses.length) dispatch("close", queuedCloses.shift());
    },
  };
}

test("gallery direct links open albums and photos and keep the hash in sync", () => {
  const page = galleryPage("#album-2020-01-01-photo-2");
  const [first, second] = page.albumA.viewers;
  assert.equal(page.filter.value, "all");
  assert.equal(page.albumA.open, true);
  assert.equal(first.open, false);
  assert.equal(second.open, true);

  second.select(0);
  assert.equal(page.location.hash, "#album-2020-01-01-photo-1");
  page.close(second);
  assert.equal(page.location.hash, "#album-2020-01-01");

  page.navigate("#album-2020-01-01-photo-1");
  page.navigate("#album-2020-01-01-photo-2");
  assert.equal(first.open, false);
  assert.equal(second.open, true);
  assert.equal(page.location.hash, "#album-2020-01-01-photo-2");

  page.navigate("#album-2019-01-01");
  assert.equal(second.open, false);
  assert.equal(page.albumB.open, true);
  assert.equal(page.location.hash, "#album-2019-01-01");

  page.navigate("#album-2020-01-01-photo-1");
  page.navigate("");
  assert.equal(first.open, false);
  assert.equal(page.location.hash, "");
});

test("gallery albums have valid dates in newest-first order", () => {
  for (const [index, album] of albums.entries()) {
    assert.match(album.date, /^\d{4}-\d{2}-\d{2}$/, album.title);
    const date = new Date(`${album.date}T00:00:00Z`);
    assert.ok(Number.isFinite(date.getTime()), album.title);
    assert.equal(date.toISOString().slice(0, 10), album.date, album.title);
    assert.equal(album.key, album.date, album.title);
    assert.equal(album.year, album.date.slice(0, 4), album.title);
    if (index > 0) {
      assert.ok(albums[index - 1].date >= album.date, `${album.title} is out of order`);
    }
  }

  for (const [title, date] of [["May 8, 2022", "2022-05-08"], ["May 9, 2021", "2021-05-09"]]) {
    assert.equal(albums.find((album) => album.title === title)?.date, date);
  }
});

test("gallery photos do not inherit the following album's heading", () => {
  for (const [title, filename] of [
    ["April 2023", "IMG_3085-768x1024.jpg"],
    ["March 2023", "IMG_2950-768x1024.jpg"],
    ["February 2023", "IMG_2844-768x1024.jpg"],
  ]) {
    const photo = albums.find((album) => album.title === title)?.photos.find((item) => item.thumb.endsWith(filename));
    assert.ok(photo, `Missing photo ${filename}`);
    assert.equal(photo.alt, title);
    assert.equal(photo.caption, "");
  }
});

test("rendered pages provide static cards and gallery controls", (t) => {
  const destination = buildSite(t);
  const gallery = fs.readFileSync(path.join(destination, "gallery/index.html"), "utf8");
  const cards = [...gallery.matchAll(/<details class="album-card" id="([^"]+)"[^>]*>([\s\S]*?)<\/details>/g)];
  assert.equal(cards.length, albums.length);

  for (const [index, [, albumId, cardHtml]] of cards.entries()) {
    const album = albums[index];
    assert.equal(albumId, `album-${album.key}`);
    const photoIds = [...cardHtml.matchAll(/<div class="gallery-photo" id="([^"]+)">/g)].map((match) => match[1]);
    assert.deepEqual(photoIds, album.photos.map((photo, position) => `${albumId}-photo-${position + 1}`));
    const buttons = [...cardHtml.matchAll(/<button class="photo-button"[^>]*>/g)].map((match) => match[0]);
    const labels = buttons.map((button) => button.match(/\baria-label="([^"]*)"/)[1]);
    const originals = [...cardHtml.matchAll(/<a class="photo-original"[^>]*>/g)].map((match) => match[0]);
    const dialogs = [...cardHtml.matchAll(/<dialog class="photo-viewer" id="([^"]+)"[^>]*>([\s\S]*?)<\/dialog>/g)];
    assert.equal(labels.length, album.photos.length, album.title);
    assert.equal(originals.length, album.photos.length, album.title);
    originals.forEach((original) => assert.match(original, /\baria-label="Open image:/));
    assert.equal(dialogs.length, album.photos.length, album.title);
    assert.equal(new Set(labels).size, labels.length, albums[index].title);
    labels.forEach((label, position) => {
      assert.match(label, new RegExp(`^View photo ${position + 1} of ${labels.length}: `));
      const viewer = `viewer-${album.key}-${position + 1}`;
      assert.ok(buttons[position].includes(`command="show-modal" commandfor="${viewer}"`));
      assert.ok(originals[position].includes(`href="/preview${album.photos[position].full}"`));
      assert.equal(dialogs[position][1], viewer);
      const choices = [...dialogs[position][2].matchAll(/<input class="viewer-choice"[^>]*>/g)].map((match) => match[0]);
      assert.equal([...dialogs[position][2].matchAll(/class="viewer-slide"/g)].length, album.photos.length, viewer);
      assert.equal(choices.length, album.photos.length, viewer);
      const checked = choices.filter((choice) => /\schecked(?:=|\s|>)/.test(choice));
      assert.equal(checked.length, 1, viewer);
      assert.match(checked[0], /\sautofocus(?:=|\s|>)/);
      assert.ok(checked[0].includes(`id="slide-${album.key}-${position + 1}-${position + 1}"`));
      const images = [...dialogs[position][2].matchAll(/<img class="viewer-image"[^>]*>/g)].map((match) => match[0]);
      assert.equal(images.length, album.photos.length, viewer);
      assert.ok(images[position].includes(`src="/preview${album.photos[position].full}"`));
      assert.ok(images[position].includes(`width="${album.photos[position].width}"`));
      assert.ok(images[position].includes(`height="${album.photos[position].height}"`));
      const choiceIds = new Set(choices.map((choice) => choice.match(/\bid="([^"]+)"/)[1]));
      const controls = [...dialogs[position][2].matchAll(/<label class="viewer-(prev|next)" for="([^"]+)"([^>]*)>/g)];
      assert.equal(controls.length, Math.max(0, (album.photos.length - 1) * 2), viewer);
      for (const [, , targetId, attributes] of controls) {
        assert.ok(choiceIds.has(targetId), `${viewer}: missing slide ${targetId}`);
        assert.doesNotMatch(attributes, /\b(?:role|tabindex)=/, `${viewer}: labels must not imitate buttons`);
      }
      for (let slide = 0; slide < album.photos.length; slide++) {
        const nextLabel = dialogs[position][2].match(new RegExp(`<label class="viewer-next" for="slide-${album.key}-${position + 1}-${slide + 2}"`));
        const previousLabel = dialogs[position][2].match(new RegExp(`<label class="viewer-prev" for="slide-${album.key}-${position + 1}-${slide}"`));
        assert.equal(Boolean(previousLabel), slide > 0, `${viewer}: previous control for slide ${slide + 1}`);
        assert.equal(Boolean(nextLabel), slide < album.photos.length - 1, `${viewer}: next control for slide ${slide + 1}`);
      }
    });
  }

  for (const year of new Set(albums.map((album) => album.year))) {
    const count = albums.filter((album) => album.year === year).length;
    assert.ok(gallery.includes(`.gallery:has(#gallery-year option[value="${year}"]:checked) .album-card:not([data-year="${year}"])`));
    assert.ok(gallery.includes(`<option value="${year}">${year} (${count} album${count === 1 ? "" : "s"})</option>`));
    assert.equal([...gallery.matchAll(new RegExp(`<details class="album-card" id="album-\\d{4}-\\d{2}-\\d{2}" data-year="${year}">`, "g"))].length, count);
  }
  assert.ok(gallery.includes('src="/preview/assets/gallery.js"'));
  const styles = fs.readFileSync(path.join(destination, "styles.css"), "utf8");
  assert.match(styles, /\.photo-viewer \[role="radiogroup"\][\s\S]*?scroll-snap-type:\s*x mandatory;/);

  const homepage = fs.readFileSync(path.join(destination, "index.html"), "utf8");
  const images = [...homepage.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);
  for (const source of [
    "/assets/website/2026/01/jsg-1024x768.jpg",
    "/assets/website/2026/09/IMG_1050-1024x768.jpg",
  ]) {
    const image = images.find((tag) => tag.includes(`/preview${source}`));
    assert.ok(image, `Missing homepage photo ${source}`);
    assert.match(image, /\bwidth="1024"/);
    assert.match(image, /\bheight="768"/);
    assert.match(image, /\balt="[^"]+"/);
    assert.ok(fs.existsSync(path.join(destination, source.slice(1))), `Missing asset ${source}`);
  }

  const nativePlants = fs.readFileSync(path.join(destination, "native-plants/index.html"), "utf8");
  assert.match(nativePlants, /<a href="http:\/\/linnet\.geog\.ubc\.ca\/Atlas\/Atlas\.aspx\?sciname=Populus%20balsamifera"[^>]*>[\s\S]*?<img src="\/preview\/assets\/website\/2015\/08\/blackcottonwood-150x150\.jpg"[^>]*>[\s\S]*?<figcaption>Black Cottonwood<\/figcaption>/);
  const invasivePlants = fs.readFileSync(path.join(destination, "invasive-plants/index.html"), "utf8");
  assert.match(invasivePlants, /<figcaption>Japanese Knotweed\*<\/figcaption>/);
  const directors = fs.readFileSync(path.join(destination, "board-of-directors/index.html"), "utf8");
  const directorCards = [...directors.matchAll(/<section class="director-card">([\s\S]*?)<\/section>/g)].map((match) => match[1]);
  assert.equal(directorCards.length, 9);
  assert.match(directorCards[0], /<h2[^>]*>Susan Fisher<\/h2>/);
  assert.match(directorCards[0], /third-generation Vancouverite/);

  for (const [page, source, className, pattern] of [
    ["native-plants/index.html", "native-plants.md", "plant-card", /\{% include plant-card\.html\b/g],
    ["invasive-plants/index.html", "invasive-plants.md", "plant-card", /\{% include plant-card\.html\b/g],
    ["board-of-directors/index.html", "board-of-directors.md", "director-card", /<section class="director-card"/g],
  ]) {
    const html = fs.readFileSync(path.join(destination, page), "utf8");
    const markdown = fs.readFileSync(path.join(__dirname, "..", source), "utf8");
    const count = [...markdown.matchAll(pattern)].length;
    assert.ok(count > 0, source);
    assert.equal([...html.matchAll(new RegExp(`class="${className}"`, "g"))].length, count, page);
    assert.doesNotMatch(html, /assets\/gallery\.js/);
    assert.doesNotMatch(html, /page-content--(?:plants|team)/);
  }

  const config = fs.readFileSync(path.join(__dirname, "../_config.yml"), "utf8");
  const siteOrigin = new URL(config.match(/^url:\s*(\S+)/m)[1]).origin;
  const pages = findHtmlFiles(destination);
  assert.ok(pages.length > 0);
  for (const file of pages) {
    const html = fs.readFileSync(file, "utf8");
    for (const [tag] of html.matchAll(/<a\b[^>]*>/g)) {
      const href = tag.match(/\bhref="(https?:\/\/[^"]*)"/)?.[1];
      if (!href || new URL(href.replaceAll("&amp;", "&")).origin === siteOrigin) continue;
      assert.match(tag, /\btarget="_blank"/, file);
      assert.match(tag, /\brel="[^"]*\bnoopener\b/, file);
    }
  }
});

test("the favicon is available on site pages under a base URL", (t) => {
  const destination = buildSite(t);

  let faviconUrl;
  for (const page of ["index.html", "wildlife/index.html"]) {
    const html = fs.readFileSync(path.join(destination, page), "utf8");
    const link = html.match(/<link\b(?=[^>]*\brel=["']icon["'])[^>]*\bhref=["']([^"']+)["'][^>]*>/i);
    assert.ok(link, `Missing favicon on ${page}`);
    assert.ok(link[1].startsWith("/preview/"), `Favicon does not use the base URL on ${page}`);
    if (faviconUrl) assert.equal(link[1], faviconUrl);
    faviconUrl = link[1];
  }

  const icon = fs.readFileSync(path.join(destination, faviconUrl.slice("/preview/".length)));
  assert.equal(icon.readUInt16LE(0), 0);
  assert.equal(icon.readUInt16LE(2), 1);
  const sizes = new Set(Array.from({ length: icon.readUInt16LE(4) }, (_, index) =>
    `${icon.readUInt8(6 + index * 16)}x${icon.readUInt8(7 + index * 16)}`));
  assert.ok(sizes.has("16x16"));
  assert.ok(sizes.has("32x32"));
});

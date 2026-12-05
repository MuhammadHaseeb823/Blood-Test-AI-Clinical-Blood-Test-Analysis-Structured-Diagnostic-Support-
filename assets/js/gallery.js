/* Microscopy reference gallery. Pictures are NOT generated or fetched by an AI model: they are (a) the user's own images,
   (b) openly licensed images found through the Wikimedia Commons search, or (c) images from a dataset whose licence allows it.
   Every entry carries finding, source, licence and attribution; labels are marked unverified until a person confirms them.
   Storage: IndexedDB in this browser (own uploads are stored as resized JPEG; Commons results are stored as links). */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const DB = "bti-gallery", ST = "imgs";
  let mem = [], idb = null;
  const open = () => new Promise(res => {
    if (idb) return res(idb);
    try { const rq = indexedDB.open(DB, 1); rq.onupgradeneeded = () => rq.result.createObjectStore(ST, { keyPath: "id" }); rq.onsuccess = () => res(idb = rq.result); rq.onerror = () => res(null); } catch (e) { res(null); }
  });
  const tx = async (mode, fn) => { const d = await open(); if (!d) return null; return new Promise(res => { const t = d.transaction(ST, mode), r = fn(t.objectStore(ST)); t.oncomplete = () => res(r && r.result !== undefined ? r.result : true); t.onerror = () => res(null); }); };
  const LICENCES = ["Own image (I hold the rights)", "CC0 / public domain", "CC BY", "CC BY-SA", "Other — written permission", "Other"];

  BTI.gallery = {
    LICENCES,
    async list(finding) { const d = await open(); const all = d ? (await tx("readonly", s => s.getAll())) || [] : mem; return (finding ? all.filter(i => i.finding === finding) : all).sort((a, b) => b.added - a.added); },
    async add(rec) {
      rec = Object.assign({ id: BTI.db.uid("g"), added: Date.now(), verified: false }, rec);
      if (!rec.source || !rec.licence) throw new Error("Source and licence are required for every image.");
      if (!rec.finding) throw new Error("Choose which morphology finding this shows.");
      if (!(await open())) mem.push(rec); else await tx("readwrite", s => s.put(rec));
      BTI.audit("gallery.add", rec.finding + " — " + rec.licence); return rec;
    },
    async remove(id) { if (!(await open())) mem = mem.filter(x => x.id !== id); else await tx("readwrite", s => s.delete(id)); BTI.audit("gallery.remove", id); },
    async setVerified(id, v) { const all = await this.list(); const r = all.find(x => x.id === id); if (r) { r.verified = v; if (!(await open())) return; await tx("readwrite", s => s.put(r)); } },
    /* Wikimedia Commons search (CORS-enabled public API). Returns openly licensed candidates with licence + author. */
    async searchCommons(term) {
      const u = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=18&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=360&format=json&origin=*&gsrsearch=" + encodeURIComponent(term + " blood smear");
      BTI.net.guard(u, "Wikimedia Commons image search"); const r = await fetch(u); if (!r.ok) throw new Error("Wikimedia Commons returned " + r.status);
      const j = await r.json(), pages = Object.values((j.query && j.query.pages) || {}), strip = h => String(h || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();
      return pages.map(p => { const ii = (p.imageinfo || [])[0]; if (!ii) return null; const m = ii.extmetadata || {}; return { title: String(p.title || "").replace(/^File:/, ""), thumb: ii.thumburl || ii.url, url: ii.url, page: ii.descriptionurl, licence: strip((m.LicenseShortName || {}).value) || "unknown", author: strip((m.Artist || {}).value) || strip((m.Credit || {}).value), attribution: (m.AttributionRequired || {}).value === "true" }; }).filter(x => x && /\.(jpe?g|png|webp)$/i.test(x.url));
    },
    /* thumbnails under a finding on the manual morphology page */
    async strip(host, finding) {
      const el = host.querySelector("[data-mreal]"); if (!el) return;
      const items = await this.list(finding), esc = BTI.esc;
      el.innerHTML = `<h5>Real microscopy images ${items.length ? "(" + items.length + ")" : ""}</h5>` + (items.length ? `<div class="g-strip">${items.slice(0, 6).map(i => `<figure><a href="${esc(i.page || i.url || i.dataUrl)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(i.dataUrl || i.thumb)}" alt="${esc(i.title || finding)}"></a><figcaption class="mini">${esc(i.licence)}${i.verified ? " · verified" : " · unverified"}<br>${esc(i.source)}</figcaption></figure>`).join("")}</div>` : `<p class="mini">None yet. Add your own or openly licensed images in the <a href="#/gallery" data-go="gallery">Image gallery</a>. The pictures above are schematic teaching illustrations.</p>`);
    }
  };

  /* ------------------------------ page ------------------------------ */
  const S = { finding: "", term: "", results: null, busy: false, err: "", items: [] };
  const $ = (q, r) => (r || document).querySelector(q);
  function fileToJpeg(file) {
    return new Promise((res, rej) => { const url = URL.createObjectURL(file), img = new Image(); img.onload = () => { const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.88)); }; img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Couldn't read that picture (use JPG, PNG or WebP).")); }; img.src = url; });
  }
  async function page(el) {
    const esc = BTI.esc; S.items = await BTI.gallery.list(S.finding || undefined);
    const fopts = sel => `<option value="">— choose finding —</option>` + BTI.MORPH.map(m => `<option value="${m.id}" ${sel === m.id ? "selected" : ""}>${esc(m.group)} · ${esc(m.label)}</option>`).join("");
    el.innerHTML = `<div class="page-head"><div><h2>Image gallery</h2><p class="sub">Real microscopy pictures with their licence and source. AI chat models cannot hand you pictures of their own, so this page keeps images you add yourself or find as openly licensed.</p></div></div>
      <div class="card"><h3 class="card-title">Add your own image</h3>
        <div class="grid g3"><div class="field"><label>Finding shown</label><select id="gFind">${fopts(S.finding)}</select></div><div class="field"><label>Title / description</label><input id="gTitle" placeholder="e.g. Target cells, 100× oil, May-Grünwald-Giemsa"></div><div class="field"><label>Picture</label><input id="gFile" type="file" accept="image/*"></div>
        <div class="field"><label>Source / credit <small>(required)</small></label><input id="gSrc" placeholder="Your laboratory, or dataset name + DOI"></div><div class="field"><label>Licence <small>(required)</small></label><select id="gLic">${BTI.gallery.LICENCES.map(l => `<option>${esc(l)}</option>`).join("")}</select></div><div class="field"><label>Attribution text</label><input id="gAttr" placeholder="Author, year, link"></div></div>
        <label class="row" style="margin:6px 0"><input type="checkbox" id="gRight"> I have the right to use and store this image, and it contains no patient-identifying information.</label>
        <label class="row" style="margin:6px 0"><input type="checkbox" id="gVer"> A trained morphologist has confirmed that it shows this finding.</label>
        <button class="btn primary" id="gAdd">Add to gallery</button> <span class="mini" id="gMsg"></span></div>
      <div class="card"><h3 class="card-title">Find openly licensed images <span class="mini">Wikimedia Commons</span></h3>
        <div class="row" style="gap:8px"><input id="gTerm" style="flex:1" placeholder="e.g. target cells, spherocytes, schistocytes, rouleaux" value="${esc(S.term)}"><button class="btn" id="gSearch" ${S.busy ? "disabled" : ""}>Search</button></div>
        <p class="mini">Results show their licence and author; the picture stays hosted by Commons (linked, not copied). Titles are written by contributors, so <b>check each picture yourself</b> before you rely on it. Choose the finding above first, then add.</p>
        ${S.err ? `<div class="alert warn"><b>Search failed</b>${esc(S.err)}</div>` : ""}${S.busy ? `<p class="mini">Searching…</p>` : ""}
        ${S.results ? (S.results.length ? `<div class="g-grid">${S.results.map((r, i) => `<figure class="g-card"><img loading="lazy" src="${esc(r.thumb)}" alt="${esc(r.title)}"><figcaption class="mini"><b>${esc(r.title.slice(0, 60))}</b><br>${esc(r.licence)}${r.author ? " · " + esc(r.author.slice(0, 50)) : ""}<br><a href="${esc(r.page)}" target="_blank" rel="noopener">source page</a></figcaption><button class="btn sm" data-gcadd="${i}">Add to gallery</button></figure>`).join("")}</div>` : `<p class="mini">No openly licensed pictures found for that term.</p>`) : ""}</div>
      <div class="card"><div class="card-head"><h3 class="card-title">Your gallery <span class="mini">${S.items.length} image(s)</span></h3><select id="gFilter"><option value="">All findings</option>${BTI.MORPH.map(m => `<option value="${m.id}" ${S.finding === m.id ? "selected" : ""}>${esc(m.label)}</option>`).join("")}</select></div>
        ${S.items.length ? `<div class="g-grid">${S.items.map(i => `<figure class="g-card"><img src="${esc(i.dataUrl || i.thumb)}" alt="${esc(i.title)}"><figcaption class="mini"><b>${esc((BTI.MORPH_BY_ID[i.finding] || {}).label || i.finding)}</b>${i.title ? "<br>" + esc(i.title) : ""}<br>${esc(i.licence)} · ${esc(i.source)}${i.attribution ? "<br>" + esc(i.attribution) : ""}<br>${i.page ? `<a href="${esc(i.page)}" target="_blank" rel="noopener">source page</a> · ` : ""}<label><input type="checkbox" data-gver="${i.id}" ${i.verified ? "checked" : ""}> verified by a morphologist</label></figcaption><button class="btn sm ghost" data-gdel="${i.id}">Remove</button></figure>`).join("")}</div>` : `<p class="mini">Nothing here yet.</p>`}</div>`;
    const msg = t => { $("#gMsg", el).textContent = t; };
    $("#gFilter", el).onchange = e => { S.finding = e.target.value; page(el); };
    $("#gAdd", el).onclick = async () => {
      try {
        const f = $("#gFile", el).files[0]; if (!f) throw new Error("Choose a picture.");
        if (!$("#gRight", el).checked) throw new Error("Confirm you have the right to use the image and that it has no patient identifiers.");
        const dataUrl = await fileToJpeg(f);
        await BTI.gallery.add({ finding: $("#gFind", el).value, title: $("#gTitle", el).value.trim(), source: $("#gSrc", el).value.trim(), licence: $("#gLic", el).value, attribution: $("#gAttr", el).value.trim(), verified: $("#gVer", el).checked, dataUrl });
        S.finding = $("#gFind", el).value; page(el);
      } catch (e) { msg(e.message); }
    };
    $("#gSearch", el).onclick = async () => {
      const t = $("#gTerm", el).value.trim() || ((BTI.MORPH_BY_ID[$("#gFind", el).value] || {}).label || ""); if (!t) return; S.term = t; S.busy = true; S.err = ""; S.results = null; page(el);
      try { S.results = await BTI.gallery.searchCommons(t); } catch (e) { S.err = String(e.message || e) + " — the browser may be offline or blocking the request."; } S.busy = false; page(el);
    };
    el.querySelectorAll("[data-gcadd]").forEach(b => b.onclick = async () => {
      const r = S.results[+b.dataset.gcadd], f = $("#gFind", el).value; if (!f) return alert("Choose the finding these pictures show (top of the page) before adding.");
      await BTI.gallery.add({ finding: f, title: r.title, source: "Wikimedia Commons", licence: r.licence, attribution: [r.author, r.attribution ? "(attribution required)" : ""].filter(Boolean).join(" "), thumb: r.thumb, url: r.url, page: r.page, verified: false }); S.finding = f; page(el);
    });
    el.querySelectorAll("[data-gdel]").forEach(b => b.onclick = async () => { if (confirm("Remove this image from the gallery?")) { await BTI.gallery.remove(b.dataset.gdel); page(el); } });
    el.querySelectorAll("[data-gver]").forEach(b => b.onchange = async () => { await BTI.gallery.setVerified(b.dataset.gver, b.checked); });
  }
  if (typeof document !== "undefined" && BTI.registerPage) BTI.registerPage("gallery", "Image gallery", page);
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);

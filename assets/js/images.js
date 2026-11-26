/* Blood-film / morphology image attachments (kept in memory; resized to keep payloads small). */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const MAX = 12, MAX_SIDE = 1600;

  BTI.MORPH_TAGS = ["Pencil cells", "Hypochromic", "Target cells", "Macro-ovalocytes", "Hypersegmented neutrophils", "Toxic granulation", "Left shift", "Spherocytes", "Schistocytes", "Polychromasia", "Rouleaux", "Platelet clumps", "Reactive lymphocytes", "Blasts", "Malaria parasites", "Basophilic stippling"];

  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { res({ img, url }); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(`Couldn't read “${file.name}”. Use JPG, PNG or WebP (HEIC photos need converting first).`)); };
      img.src = url;
    });
  }

  BTI.images = {
    list: [],
    max: MAX,
    async add(files) {
      const errors = [];
      for (const f of Array.from(files || [])) {
        if (this.list.length >= MAX) { errors.push(`Limit of ${MAX} images reached.`); break; }
        if (!/^image\//.test(f.type)) { errors.push(`“${f.name}” isn't an image.`); continue; }
        try {
          const { img, url } = await loadImage(f);
          const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
          const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
          const c = document.createElement("canvas"); c.width = w; c.height = h;
          c.getContext("2d").drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          this.list.push({ id: "img" + Date.now() + Math.random().toString(36).slice(2, 6), name: f.name, dataUrl: c.toDataURL("image/jpeg", 0.86), mime: "image/jpeg", w, h, caption: "", tags: [] });
        } catch (e) { errors.push(e.message); }
      }
      BTI.emit("images:changed", this.list);
      return errors;
    },
    remove(id) { this.list = this.list.filter(i => i.id !== id); BTI.emit("images:changed", this.list); },
    caption(id, text) { const i = this.list.find(x => x.id === id); if (i) i.caption = text; },
    toggleTag(id, tag) {
      const i = this.list.find(x => x.id === id); if (!i) return;
      i.tags = i.tags.includes(tag) ? i.tags.filter(t => t !== tag) : i.tags.concat(tag);
      BTI.emit("images:changed", this.list);
    },
    clear() { this.list = []; BTI.emit("images:changed", this.list); },
    /* tags selected on images feed the engines as extra morphology text */
    tagText() { return Array.from(new Set(this.list.flatMap(i => i.tags))).join(", "); },
    notes() { return this.list.map((i, n) => `Image ${n + 1} (${i.name})${i.tags.length ? " tags: " + i.tags.join(", ") : ""}${i.caption ? " — " + i.caption : ""}`); },
    dataUrls() { return this.list.map(i => i.dataUrl); }
  };
})(typeof window !== "undefined" ? window : globalThis);

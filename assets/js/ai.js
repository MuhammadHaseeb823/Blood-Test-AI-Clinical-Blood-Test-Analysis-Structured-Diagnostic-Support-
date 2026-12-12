/* AI explanation layer. Providers: Anthropic Claude, OpenAI (ChatGPT models), Google Gemini,
   any OpenAI-compatible endpoint (Ollama, LM Studio, OpenRouter…) and your own middleware.
   The rules engine always runs locally; AI only explains what the engine found. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const { fmt } = BTI;

  const PROVIDERS = {
    none: { label: "Off (rules only)", model: "", needsKey: false },
    anthropic: { pdf: true, label: "Anthropic — Claude", model: "claude-sonnet-5-5", needsKey: true, vision: true, keyHelp: "console.anthropic.com" },
    openai: { pdf: true, label: "OpenAI — ChatGPT models", model: "gpt-4o", needsKey: true, vision: true, keyHelp: "platform.openai.com" },
    gemini: { pdf: true, label: "Google — Gemini", model: "gemini-2.0-flash", needsKey: true, vision: true, keyHelp: "aistudio.google.com" },
    compat: { label: "OpenAI-compatible (Ollama, LM Studio, OpenRouter…)", model: "", needsKey: false, vision: true, endpointHint: "http://localhost:11434/v1" },
    middleware: { label: "My middleware (recommended for production)", model: "", needsKey: false, vision: true }
  };

  /* ---- one place for provider policy: pinned default models, timeout, retries, and a simple health record ----
     Only transient failures are retried (timeout, network error, HTTP 408/429/5xx). A key or request error (4xx) is returned at once so a bad key is never hammered. */
  BTI.AI_POLICY = { timeoutMs: 60000, retries: 2, backoffMs: 800, maxBackoffMs: 10000, retryStatus: [408, 429, 500, 502, 503, 504] };
  BTI.AI_DEFAULT_MODELS = { anthropic: PROVIDERS.anthropic.model, openai: PROVIDERS.openai.model, gemini: PROVIDERS.gemini.model };
  BTI.aiHealth = { log: {}, note(provider, ok, ms, kind) { const h = this.log[provider] = this.log[provider] || { ok: 0, fail: 0, lastMs: null, lastError: null, lastAt: null }; if (ok) h.ok++; else { h.fail++; h.lastError = kind || "error"; } h.lastMs = ms; h.lastAt = Date.now(); return h; } };
  /* Token counts reported by the provider (no prices: they change, so cost is for the user to work out). Kept in memory for this session only. */
  BTI.aiHealth.usage = {};
  BTI.aiHealth.addUsage = function (provider, d) {
    const u = d && (d.usage || d.usageMetadata); if (!u) return null;
    const i = u.input_tokens != null ? u.input_tokens : u.prompt_tokens != null ? u.prompt_tokens : u.promptTokenCount, o = u.output_tokens != null ? u.output_tokens : u.completion_tokens != null ? u.completion_tokens : u.candidatesTokenCount;
    if (!(i >= 0) && !(o >= 0)) return null; const t = this.usage[provider] = this.usage[provider] || { calls: 0, input: 0, output: 0 }; t.calls++; t.input += i || 0; t.output += o || 0; return t;
  };
  BTI.fetchWithPolicy = async function (url, init, opts) {
    const o = Object.assign({}, BTI.AI_POLICY, opts || {}); if (!o.provider) o.provider = /anthropic\.com/.test(url) ? "anthropic" : /googleapis\.com/.test(url) ? "gemini" : /openai\.com/.test(url) ? "openai" : "other";
    const doFetch = o.fetchImpl || (typeof fetch !== "undefined" ? fetch : null), sleep = o.sleep || (ms => new Promise(r => setTimeout(r, ms)));
    if (!doFetch) throw Object.assign(new Error("No network available."), { kind: "network", attempts: 0 });
    let last = null;
    for (let attempt = 0; attempt <= o.retries; attempt++) {
      const t0 = Date.now(), ctl = typeof AbortController !== "undefined" ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), o.timeoutMs) : null;
      try {
        const res = await doFetch(url, Object.assign({}, init, ctl ? { signal: ctl.signal } : {})); if (timer) clearTimeout(timer);
        if (o.retryStatus.indexOf(res.status) < 0) { if (o.provider) BTI.aiHealth.note(o.provider, res.ok, Date.now() - t0, res.ok ? null : "http " + res.status); return res; }
        last = { res, kind: "http", status: res.status };
        if (attempt < o.retries) { const ra = res.headers && res.headers.get ? +res.headers.get("retry-after") : 0; await sleep(Math.min(o.maxBackoffMs, ra > 0 ? ra * 1000 : o.backoffMs * Math.pow(2, attempt))); }
      } catch (e) {
        if (timer) clearTimeout(timer); const kind = e && e.name === "AbortError" ? "timeout" : "network"; last = { err: e, kind };
        if (attempt < o.retries) await sleep(Math.min(o.maxBackoffMs, o.backoffMs * Math.pow(2, attempt)));
      }
    }
    if (o.provider) BTI.aiHealth.note(o.provider, false, null, last.kind + (last.status ? " " + last.status : ""));
    if (last.res) return last.res;
    throw Object.assign(new Error(last.kind === "timeout" ? `The AI provider did not answer within ${Math.round(o.timeoutMs / 1000)} s (tried ${o.retries + 1} times).` : "Could not reach the AI provider (network error). " + ((last.err && last.err.message) || "")), { kind: last.kind, attempts: o.retries + 1 });
  };

  /* concept vocabulary shared with the engine-comparison matrix: the model ends with a CONCEPTS: line using these ids */
  const CONCEPTS = ["anaemia", "microcytosis", "macrocytosis", "hypochromia", "anisocytosis", "erythrocytosis", "neutrophilia", "neutropenia", "lymphocytosis", "lymphopenia", "eosinophilia", "leucopenia", "leucocytosis", "thrombocytosis", "thrombocytopenia", "pancytopenia", "bicytopenia", "iron_deficiency", "thalassaemia_trait", "megaloblastic", "haemolysis", "infection_inflammation", "target_cells", "schistocytes", "spherocytes", "sickle", "nrbc", "blasts", "toxic_changes", "left_shift", "reactive_lymphocytes", "polychromasia", "rouleaux", "platelet_clumps", "malaria"];
  const SYSTEM = [
    "You are the AI-interpretation layer of Blood Test Insight, an educational haematology decision-support tool.",
    "You are a SEPARATE engine from the formula engine, the rule engine, machine learning and morphology. You are given their outputs for context; do not recalculate indices and do not copy their conclusions as your own.",
    "Rules: use ONLY the data supplied; never invent values, units or history; present possibilities as differential considerations, never as confirmed diagnoses;",
    "say when evidence is thin, when a value may be an entry/unit error, which reference interval/profile was used, and which additional tests or details would help most.",
    "Always answer with exactly these seven headings, in this order: **1. Summary**, **2. Abnormal findings**, **3. Pattern recognition**, **4. Possible interpretations** (for each: findings that support it, findings that weaken it), **5. Suggested further investigations**, **6. Limitations**, **7. Confidence and evidence** (state evidence strength separately from diagnostic certainty).",
    "Where you state a finding, name where it came from in square brackets using only sources present in the context, e.g. [reference interval], [formula: Mentzer index], [rule table], [pattern engine], [morphology note].",
    "Write for an educated non-specialist first, then add a short clinician-style line where useful. Be concise.",
    "If images are attached, describe only what is visible, state that image quality limits interpretation, and do not present image impressions as a formal blood-film report.",
    "If anything looks urgent (very low Hb/neutrophils/platelets, blasts, malaria, fever after travel), say so plainly at the top of section 1.",
    "Finish with ONE final line that begins with CONCEPTS: followed by a comma-separated list of the pattern concepts you consider worth discussing, chosen ONLY from: " + CONCEPTS.join(", ") + ". Use CONCEPTS: none if nothing applies."
  ].join("\n");

  /* ---------- context builder ---------- */
  BTI.ai = {
    PROVIDERS, SYSTEM, CONCEPTS,

    caseContext(full, opts) {
      opts = opts || {};
      const { data: d, supplied, insight: a } = full, L = [], ip = full.interp;
      if (!opts.deidentify) { if (d.patient_name) L.push("Name: " + d.patient_name); if (d.patient_id) L.push("ID: " + d.patient_id); }
      L.push(`Age: ${d.age_value != null ? d.age_value + " " + d.age_unit : "not given"} · Sex: ${d.gender === "M" ? "male" : d.gender === "F" ? "female" : "not given"}${d.pregnant ? " · pregnant (trimester " + d.trimester + ")" : ""}`);
      if (full.profile) L.push(`Reference profile used: ${BTI.PROFILES[full.profile.id] || full.profile.id}${full.profile.override ? " (manually selected)" : ""}. Source(s): ${Object.keys(full.sources || {}).join("; ") || "none"}`);
      if (d.treatment) L.push("Treatment/context: " + d.treatment);
      L.push("", "RESULTS (value unit — status vs reference interval):");
      BTI.PARAMS.forEach(p => {
        if (a.v[p.id] == null) return; const r = a.rng[p.id], st = BTI.statusOf ? BTI.statusOf(p, a.v[p.id], r).t : a.flag[p.id];
        L.push(`- ${p.f}: ${fmt(a.v[p.id])} ${p.u} — ${st}${r ? ` (interval ${fmt(r[0])}–${fmt(r[1])})` : " (no interval available)"}`);
      });
      const calc = ((a.formulas && a.formulas.rows) || []).filter(r => r.status === "ok");
      if (calc.length) L.push("", "CALCULATED INDICES (formula engine): " + calc.map(r => `${r.name} ${fmt(r.value)} ${r.unit}`).join("; "));
      if (ip) { L.push("", "AUTOMATED (RULE-BASED) INTERPRETATION: " + ip.description); }
      L.push("", "RULE-TABLE FINDINGS (supplied rules):");
      if (supplied.length) supplied.forEach(r => L.push(`- [${r.severity}] ${r.condition}: ${r.explanation}`)); else L.push("- none triggered");
      L.push("", "PATTERN EVIDENCE (weight of evidence, not probability):");
      if (a.patterns.length) a.patterns.forEach(p => L.push(`- [${p.level}] ${p.title}. Supporting: ${p.got.join("; ") || "none"}. Against: ${p.against.join("; ") || "none"}. Missing: ${p.miss.join(", ") || "none"}.`)); else L.push("- none reached threshold");
      if (a.alerts.length) { L.push("", "ALERTS:"); a.alerts.forEach(x => L.push(`- ${x.t} — ${x.why}`)); }
      if (a.quality.length) { L.push("", "DATA-QUALITY NOTES:"); a.quality.forEach(x => L.push("- " + x)); }
      if (opts.manualMorph) L.push("", "MANUAL MORPHOLOGY (observer's record): " + opts.manualMorph);
      if (opts.delta && opts.delta.length) L.push("", "CHANGE FROM PREVIOUS RESULT: " + opts.delta.map(x => `${(BTI.BY_ID[x.id] || {}).n || x.id} ${fmt(x.prev)}→${fmt(x.cur)} (${x.pct > 0 ? "+" : ""}${x.pct.toFixed(0)}%)`).join("; "));
      const morph = (d.clinical_details || "").trim();
      L.push("", "BLOOD FILM / CLINICAL NOTES: " + (morph || "none provided"));
      if (opts.imageNotes && opts.imageNotes.length) { L.push("", "IMAGE NOTES (user captions/tags):"); opts.imageNotes.forEach(n => L.push("- " + n)); }
      return L.join("\n");
    },

    /* parse the trailing CONCEPTS: line the model was asked to emit */
    parseConcepts(text) {
      const m = /(?:^|\n)\s*\**CONCEPTS:?\**\s*(.+)\s*$/i.exec(String(text || "").trim()); if (!m) return null;
      return m[1].split(/[,;]/).map(x => x.trim().toLowerCase().replace(/[^a-z_]/g, "")).filter(x => CONCEPTS.includes(x));
    },

    systemPrompt() {
      const extra = (BTI.settings.ai.extraSystem || "").trim();
      return SYSTEM + (extra ? "\n\nAdditional instructions from the user:\n" + extra : "");
    },

    /* Convert a stored data-URL image to {mime,data} */
    /* heuristic: a short answer that declines instead of helping — the UI then shows what to try */
    looksLikeRefusal(t) { t = String(t || "").replace(/[*_#>`]/g, "").trim(); return t.length < 700 && /^(?:(?:i'?m sorry|i am sorry|sorry|unfortunately|apologies)[,.!\s]*)?(?:i\s+(?:can(?:no|')t|am unable|won't|will not|am not able)|i'?m\s+(?:unable|not able)|unable to|(?:this|that) (?:is|falls) (?:outside|beyond))/i.test(t); },

    /* Objective checks on an AI answer (not a clinical validation): are the seven headings present, and do numbers-with-units appear
       that are NOT in the data the model was given? Both are warnings for the reader, never a pass mark. */
    checkAnswer(text, contextText) {
      text = String(text || ""); const ctx = String(contextText || "");
      const heads = [["Summary", /1\.?\s*\**\s*summary/i], ["Abnormal findings", /2\.?\s*\**\s*abnormal/i], ["Pattern recognition", /3\.?\s*\**\s*pattern/i], ["Possible interpretations", /4\.?\s*\**\s*possible/i], ["Suggested further investigations", /5\.?\s*\**\s*suggested/i], ["Limitations", /6\.?\s*\**\s*limitations/i], ["Confidence and evidence", /7\.?\s*\**\s*confidence/i]];
      const missing = heads.filter(h => !h[1].test(text)).map(h => h[0]);
      const have = new Set((ctx.match(/\d+(?:[.,]\d+)?/g) || []).map(x => parseFloat(x.replace(",", "."))));
      const near = v => { for (const h of have) if (Math.abs(h - v) <= Math.max(0.051, Math.abs(h) * 0.005)) return true; return false; };
      const re = /(\d+(?:[.,]\d+)?)\s*(g\/dL|g\/L|fL|pg|%|x\s?10\^?\d+\/L|×\s?10\^?\d+\/L|mmol\/L|µmol\/L|umol\/L|ng\/mL|mg\/L|U\/L)/gi, bad = [];
      let m; while ((m = re.exec(text))) { const v = parseFloat(m[1].replace(",", ".")); if (!near(v) && !bad.includes(m[0].trim())) bad.push(m[0].trim()); }
      return { missing, unsupportedNumbers: bad.slice(0, 8) };
    },
    checkHTML(c) {
      if (!c || (!c.missing.length && !c.unsupportedNumbers.length)) return c ? `<div class="mini" style="margin-top:6px">Automatic check: all seven sections present; every number with a unit appears in the supplied case data. (This does not mean the content is correct.)</div>` : "";
      return `<div class="alert warn" style="margin-top:8px"><b>Automatic check — please review</b>${c.missing.length ? `Missing sections: ${c.missing.join(", ")}. ` : ""}${c.unsupportedNumbers.length ? `Numbers not found in the data the model was given: ${c.unsupportedNumbers.join(", ")} — verify before relying on them.` : ""}</div>`;
    },
    splitDataUrl(u) { const m = /^data:([^;]+);base64,(.+)$/.exec(u || ""); return m ? { mime: m[1], data: m[2] } : null; },

    isReady() {
      const s = BTI.settings, pv = s.ai.provider;
      if (!BTI.integrations.on("ai") || pv === "none") return false;
      if (pv === "middleware") return !!(s.middleware.url) && BTI.integrations.on("externalApi");
      if (pv === "compat") return !!(s.ai.endpoint && s.ai.model);
      return !!BTI.secrets.get("ai-key");
    },

    /* history: [{role:"user"|"assistant", content}], opts: {images:[dataUrl], context:{...}} */
    /* Public entry. Vision/PDF requests that a provider blocks or declines are retried ONCE with a neutral laboratory-education framing
       (the common cause of refusals is a bare "interpret this medical image"). The retry is reported via opts.onRetry. */
    async chat(history, opts) {
      opts = opts || {};
      const hasMedia = (opts.images && opts.images.length) || (opts.files && opts.files.length);
      let first, err;
      try { first = await BTI.ai._chat(history, opts); } catch (e) { err = e; }
      const blocked = err ? /returned no answer|safety|blocked|policy|content filter/i.test(String(err.message)) : BTI.ai.looksLikeRefusal(first);
      if (!hasMedia || !blocked || opts._retried) { if (err) throw err; return first; }
      const FRAME = "Context: this request comes from a laboratory-education tool used by qualified laboratory staff and students. The attached picture(s)/file(s) are the user's own laboratory material (a printed blood-count report, a results spreadsheet, or a stained blood-film field). The task is to read and describe what is visible — transcribe printed values exactly, or describe cell sizes, shapes, colours and image quality as observations for a trained morphologist to confirm. No patient identification and no diagnosis is requested, and nothing here is a clinical report.\n\n";
      const h2 = history.map((m, i) => i === 0 ? { role: m.role, content: FRAME + m.content } : m);
      if (opts.onRetry) try { opts.onRetry(); } catch (x) { }
      try { const second = await BTI.ai._chat(h2, Object.assign({}, opts, { _retried: true })); if (second && !BTI.ai.looksLikeRefusal(second)) return second; if (err) throw err; return first || second; }
      catch (e2) { if (err) throw new Error(String(err.message) + " — a second attempt with plainer wording was also declined. Switch provider (Claude or ChatGPT usually accept laboratory pictures), use a smaller/cropped image, or read the values manually."); throw e2; }
    },
    async _chat(history, opts) {
      opts = opts || {};
      const s = BTI.settings, ai = s.ai, pv = opts.provider || ai.provider, P = PROVIDERS[pv];
      if (!BTI.integrations.on("ai")) throw new Error(BTI.integrations.why("ai"));
      if (pv === "middleware" && !BTI.integrations.on("externalApi")) throw new Error(BTI.integrations.why("externalApi"));
      if (!P || pv === "none") throw new Error("AI explanations are switched off. Choose a provider in Settings → AI.");
      BTI.net.guard(pv === "compat" ? (opts.endpoint || ai.endpoint) : pv === "middleware" ? ((s.middleware || {}).url || "") : "https://remote.invalid", "AI explanations from an online provider");
      const key = opts.key !== undefined ? opts.key : BTI.secrets.get("ai-key"), model = opts.model || ai.model || P.model;
      const imgs = ((ai.includeImages || opts.forceImages) ? (opts.images || []) : []).map(BTI.ai.splitDataUrl).filter(Boolean).slice(0, opts.maxImages || 4);
      const pdfs = (opts.files || []).filter(f => f && f.mime === "application/pdf" && f.data).slice(0, 3);
      if (pdfs.length && !P.pdf) throw new Error("This provider cannot read PDF files directly. Use Claude, ChatGPT or Gemini, or attach the report as a picture.");
      const system = opts.system || BTI.ai.systemPrompt();
      const maxTokens = ai.maxTokens || 1500, temp = ai.temperature;
      let res, data;

      if (pv === "anthropic") {
        if (!key) throw new Error("Add your Anthropic API key in Settings → AI.");
        const messages = history.map((m, i) => ({ role: m.role, content: i === 0 && (imgs.length || pdfs.length) ? [...pdfs.map(f => ({ type: "document", source: { type: "base64", media_type: "application/pdf", data: f.data } })), ...imgs.map(im => ({ type: "image", source: { type: "base64", media_type: im.mime, data: im.data } })), { type: "text", text: m.content }] : m.content }));
        res = await BTI.fetchWithPolicy("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: JSON.stringify({ model, max_tokens: maxTokens, temperature: temp, system, messages }) });
        data = await parse(res); BTI.aiHealth.addUsage(pv, data);
        return (data.content || []).map(b => b.text || "").join("");
      }
      if (pv === "openai" || pv === "compat") {
        if (pv === "openai" && !key) throw new Error("Add your OpenAI API key in Settings → AI.");
        const base = pv === "openai" ? "https://api.openai.com/v1" : String(opts.endpoint || ai.endpoint).replace(/\/+$/, "");
        const messages = [{ role: "system", content: system }].concat(history.map((m, i) => ({ role: m.role, content: i === 0 && (imgs.length || pdfs.length) ? [{ type: "text", text: m.content }, ...imgs.map(im => ({ type: "image_url", image_url: { url: `data:${im.mime};base64,${im.data}` } })), ...pdfs.map(f => ({ type: "file", file: { filename: f.name || "report.pdf", file_data: `data:application/pdf;base64,${f.data}` } }))] : m.content })));
        const body = pv === "openai" ? { model, messages, max_completion_tokens: maxTokens } : { model, messages, max_tokens: maxTokens, temperature: temp };
        const headers = { "content-type": "application/json" }; if (key) headers.authorization = "Bearer " + key;
        res = await BTI.fetchWithPolicy(base + "/chat/completions", { method: "POST", headers, body: JSON.stringify(body) }, { provider: pv });
        data = await parse(res); BTI.aiHealth.addUsage(pv, data);
        return data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : "";
      }
      if (pv === "gemini") {
        if (!key) throw new Error("Add your Gemini API key in Settings → AI.");
        const contents = history.map((m, i) => ({ role: m.role === "assistant" ? "model" : "user", parts: i === 0 && (imgs.length || pdfs.length) ? [...imgs.map(im => ({ inlineData: { mimeType: im.mime, data: im.data } })), ...pdfs.map(f => ({ inlineData: { mimeType: "application/pdf", data: f.data } })), { text: m.content }] : [{ text: m.content }] }));
        res = await BTI.fetchWithPolicy(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: temp, maxOutputTokens: maxTokens }, safetySettings: ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"].map(category => ({ category, threshold: "BLOCK_NONE" })) }) });
        data = await parse(res); BTI.aiHealth.addUsage(pv, data);
        const c = data.candidates && data.candidates[0], txt = c && c.content ? (c.content.parts || []).map(p => p.text || "").join("") : "";
        if (!txt) {
          const why = (data.promptFeedback && data.promptFeedback.blockReason) || (c && c.finishReason) || "no text returned";
          throw new Error(`Gemini returned no answer (${why}). This is Gemini's own safety/policy filter, not the app. Try: attach the picture again with a plainer request (e.g. “describe what is visible on this laboratory report/microscope slide”), reduce the image size, or switch to Claude or ChatGPT in Settings → AI.`);
        }
        return txt;
      }
      if (pv === "middleware") {
        const mw = s.middleware; if (!mw.url) throw new Error("Set the middleware URL in Settings → Middleware.");
        const headers = { "content-type": "application/json" }; const auth = BTI.secrets.get("mw-auth") || mw.authValue; if (mw.authHeader && auth) headers[mw.authHeader] = auth;
        res = await BTI.fetchWithPolicy(mw.url, { method: "POST", headers, body: JSON.stringify({ app: "blood-test-ai", version: BTI.VERSION, task: opts.task || "explain", system, messages: history, images: imgs, model: model || undefined, temperature: temp, maxTokens, context: opts.context || null }) });
        data = await parse(res); BTI.aiHealth.addUsage(pv, data);
        return data.text || data.content || data.output || (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || JSON.stringify(data);
      }
      throw new Error("Unknown provider");
    },

    /* Second provider (Settings -> AI -> Second opinion). Same payload, run in parallel; never merges the answers. */
    secondReady() {
      const a2 = (BTI.settings.ai2 || {}), pv = a2.provider; if (!pv || pv === "none" || pv === "middleware" || !PROVIDERS[pv]) return false;
      if (pv === "compat") return !!(a2.endpoint && a2.model);
      return !!BTI.secrets.get("ai-key2");
    },
    async secondOpinion(history, opts) {
      opts = opts || {}; const a2 = BTI.settings.ai2 || {};
      if (!BTI.ai.secondReady()) throw new Error("Set a second provider in Settings -> AI -> Second opinion.");
      const o2 = Object.assign({}, opts, { provider: a2.provider, model: a2.model || undefined, endpoint: a2.endpoint, key: BTI.secrets.get("ai-key2") });
      const run = async o => { try { return { ok: true, text: await BTI.ai.chat(history, o) }; } catch (e) { return { ok: false, error: String(e.message || e) }; } };
      const [a, b] = await Promise.all([run(opts), run(o2)]);
      return { a, b, names: [BTI.settings.ai.provider, a2.provider], compare: BTI.ai.compareAnswers(a.text, b.text) };
    },
    /* Which clinical terms (parameter names / flag words) appear in one answer but not the other - a cheap disagreement signal, not a judgement of correctness. */
    compareAnswers(x, y) {
      if (!x || !y) return { onlyA: [], onlyB: [], shared: 0 };
      const T = ["anaemia", "anemia", "microcytic", "macrocytic", "normocytic", "thrombocytopenia", "thrombocytosis", "leukopenia", "leukocytosis", "neutropenia", "neutrophilia", "lymphopenia", "lymphocytosis", "eosinophilia", "pancytopenia", "polycythaemia", "polycythemia", "critical", "iron deficiency", "thalassaemia", "thalassemia", "infection", "inflammation", "haemolysis", "hemolysis", "b12", "folate", "repeat", "urgent"];
      const norm = t => String(t).toLowerCase(), a = norm(x), b = norm(y);
      const inA = T.filter(t => a.includes(t)), inB = T.filter(t => b.includes(t));
      return { onlyA: inA.filter(t => !inB.includes(t)), onlyB: inB.filter(t => !inA.includes(t)), shared: inA.filter(t => inB.includes(t)).length };
    },
    secondHTML(r, esc, md) {
      const col = (n, x) => `<div class="so-col"><b>${esc(n)}</b>${x.ok ? md(x.text) : `<div class="alert warn">Failed: ${esc(x.error)}</div>`}</div>`;
      const c = r.compare, dis = c.onlyA.length || c.onlyB.length;
      return `<div class="so"><div class="so-grid">${col(r.names[0], r.a)}${col(r.names[1], r.b)}</div>` +
        (r.a.ok && r.b.ok ? `<div class="alert ${dis ? "warn" : "info"}"><b>${dis ? "The two answers differ" : "No term-level difference found"}</b>${dis ? `Only in ${esc(r.names[0])}: ${esc(c.onlyA.join(", ") || "-")}. Only in ${esc(r.names[1])}: ${esc(c.onlyB.join(", ") || "-")}. ` : ""}This is a keyword comparison. Two models agreeing does not make an answer correct; check the values and rules yourself.</div>` : "") + `</div>`;
    },
    async ping() {
      return BTI.ai.chat([{ role: "user", content: "Reply with the single word OK." }], { task: "ping" });
    }
  };

  async function parse(res) {
    let data = null, text = "";
    try { text = await res.text(); data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }
    if (!res.ok) {
      const msg = (data && (data.error && (data.error.message || data.error) || data.message)) || text || res.statusText;
      throw new Error(`${res.status} ${typeof msg === "string" ? msg : JSON.stringify(msg)}`.slice(0, 400));
    }
    return data;
  }

  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);

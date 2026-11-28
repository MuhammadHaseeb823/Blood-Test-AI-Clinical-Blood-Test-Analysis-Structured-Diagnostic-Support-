/* node tests/build-single.js → writes blood-test-insight-single.html (CSS + all scripts inlined) */
const fs = require("fs"), path = require("path"), R = path.join(__dirname, "..");
let h = fs.readFileSync(path.join(R, "index.html"), "utf8");
h = h.replace(/<link rel="manifest"[^>]*>\n?/g, "");
h = h.replace(/<link[^>]+href="(assets\/css\/[^"]+)"[^>]*>/g, (m, f) => "<style>\n" + fs.readFileSync(path.join(R, f), "utf8") + "\n</style>");
h = h.replace(/<script src="(assets\/js\/[^"]+)"><\/script>/g, (m, f) => "<script>\n" + fs.readFileSync(path.join(R, f), "utf8").replace(/<\/script/gi, "<\\/script") + "\n</script>");
fs.writeFileSync(path.join(R, "blood-test-insight-single.html"), h);
console.log("written", (h.length / 1024).toFixed(0) + " KB", "external refs left:", (h.match(/(?:src|href)="assets\//g) || []).length);

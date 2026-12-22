// Local server: node server.js
const http = require("http"), fs = require("fs"), path = require("path");
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath))
  for (const l of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = l.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/);
    if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
const api = require("./api/game.js");
const root = path.join(__dirname, "public");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };
http.createServer(async (req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/api/game") {
    let raw = "";
    for await (const c of req) raw += c;
    res.status = (c) => ((res.statusCode = c), res);
    res.json = (o) => { res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(o)); };
    try { req.body = JSON.parse(raw); } catch { req.body = {}; }
    return api(req, res).catch((e) => { console.error(e); res.status(500).json({ error: "server" }); });
  }
  const file = path.join(root, url === "/" ? "index.html" : url);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end("Not found");
  res.setHeader("Content-Type", (types[path.extname(file)] || "text/plain") + "; charset=utf-8");
  fs.createReadStream(file).pipe(res);
}).listen(3000, () => console.log("Open http://localhost:3000"));

// scripts/cv-policy.mjs
function parseCV(v) {
  function check(x) {
    if (!x) throw Error("Check the timeline dates and titles · 请检查时间线日期和标题");
  }
  function text(x, n) {
    check(typeof x === "string" && x.length <= n);
    return x.trim();
  }
  function pair(x, n) {
    return { en: text(x?.en, n), zh: text(x?.zh, n) };
  }
  const research = pair(v?.research, 2e3);
  check(Array.isArray(v?.timeline) && v.timeline.length <= 40);
  const date = /^(19|20)\d\d-(0[1-9]|1[0-2])$/;
  const timeline = v.timeline.map((x) => {
    const start = text(x.start, 7), end = text(x.end, 7), title = pair(x.title, 200), place = pair(x.place, 240), kind = x.kind;
    check((title.en || title.zh) && date.test(start) && (!end || date.test(end) && end >= start) && ["education", "research", "milestone"].includes(kind));
    return { start, end, title, place, kind };
  });
  return { timeline, research };
}

// src/photo-text.js
var studioId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
var staticId = /^[a-f0-9]{24}\.(webp|png|jpg)$/;
function token(a) {
  return "[[photo:" + a.layout + "|" + a.photos.map((p) => p.id + ":" + encodeURIComponent(p.caption.replace(/[\uD800-\uDFFF]/gu, "�"))).join("|") + "]]";
}
function splitPhotos(value) {
  const text = [], albums = [];
  let from = 0;
  for (const m of value.matchAll(/\[\[photo:(single|pair|grid|strip)\|([^\[\]\s]{1,18000})\]\]/g)) {
    const fields = m[2].split("|");
    if (fields.length > 9) continue;
    const photos = [];
    for (const field of fields) {
      const [id, encoded, extra] = field.split(":");
      if (!(studioId.test(id) || staticId.test(id)) || extra !== void 0 || encoded === void 0) break;
      try {
        const caption = decodeURIComponent(encoded);
        if (caption.length > 160 || /[\r\n\0]/.test(caption)) break;
        photos.push({ id, caption });
      } catch {
        break;
      }
    }
    if (!photos.length || photos.length !== fields.length) continue;
    text.push(value.slice(from, m.index));
    from = m.index + m[0].length;
    albums.push({ layout: m[1], photos });
  }
  text.push(value.slice(from));
  return { text, albums };
}
function joinPhotos(text, albums) {
  return text.map((s, i) => s + (albums[i] ? token(albums[i]) : "")).join("");
}
function photoIds(s) {
  return splitPhotos(s).albums.flatMap((a) => a.photos.map((p) => p.id));
}

// scripts/homepage-policy.mjs
var topics = ["研究", "舞蹈", "音乐", "阅读", "思考"];
var types = ["paper", "book", "film", "record", "artist"];
function blankHomepage() {
  return { lately: topics.map(() => ({ zh: "", en: "" })), featured: null, shelf: { paper: null, book: null, film: null, record: null, artist: null } };
}
function need(check) {
  if (!check) throw Error("首页设置格式有误，请检查内容和长度。");
}
function clean(v, n) {
  need(typeof v === "string" && v.length <= n);
  return v.trim();
}
function line(v, n) {
  return { zh: clean(v?.zh, n), en: clean(v?.en, n) };
}
function shelfItems(h) {
  return types.flatMap((k) => h.shelf[k] || []);
}
var coverPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function parseHomepage(v, local = false) {
  need(v && Array.isArray(v.lately) && v.lately.length === 5 && v.shelf);
  const out = blankHomepage();
  out.lately = v.lately.map((x) => line(x, 360));
  if (v.featured !== null) {
    need(Array.isArray(v.featured) && v.featured.length <= 3 && new Set(v.featured).size === v.featured.length);
    out.featured = v.featured.map((id) => {
      need(typeof id === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(id));
      return id;
    });
  }
  for (const kind of types) {
    const list = v.shelf[kind];
    if (list === null || (kind === "paper" || kind === "artist") && list === void 0) continue;
    need(Array.isArray(list) && list.length <= 60);
    out.shelf[kind] = list.map((i) => {
      const title = clean(i?.title, 140);
      if (!title) throw Error("请填写每一条收藏的标题，或移除空白条目。");
      const item = { title, creator: clean(i.creator, 140), note: line(i.note, 800) };
      if (i.rating != null) {
        need(Number.isInteger(i.rating) && i.rating >= 0 && i.rating <= 5);
        if (i.rating) item.rating = i.rating;
      }
      if (i.cover) {
        need(typeof i.cover === "string" && (local ? /^\/assets\/published\/[a-f0-9]{24}\.(jpg|webp|png)$/.test(i.cover) : coverPattern.test(i.cover)));
        item.cover = i.cover;
      }
      if (i.workId) {
        need(typeof i.workId === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(i.workId));
        item.workId = i.workId;
      }
      if (kind === "paper") {
        if (i.journal) item.journal = clean(i.journal, 140);
        if (i.year) {
          item.year = clean(i.year, 4);
          need(/^\d{4}$/.test(item.year));
        }
        if (i.doi) {
          item.doi = clean(i.doi, 300).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
          if (!/^10\.\d{4,9}\/[^\s]+$/i.test(item.doi)) throw Error("请检查 DOI · Check the DOI");
        }
      }
      if (i.review) item.review = clean(i.review, 2e4);
      return item;
    });
  }
  return out;
}

// scripts/sync-policy.mjs
var plainObject = (value) => value && typeof value === "object" && !Array.isArray(value);
function copyText(value, max = 1e6) {
  if (typeof value !== "string" || value.length > max) throw new Error("公开数据文字格式不正确");
  return value;
}
var bilingual = (value) => {
  if (!plainObject(value)) throw new Error("公开双语文字格式不正确");
  return { zh: copyText(value.zh, 1e4), en: copyText(value.en, 1e4) };
};
function isPublicWork(entry) {
  return plainObject(entry) && entry.space === "works" && entry.status === "published" && entry.visibility === "public" && !entry.deletedAt && !entry.deleted_at && entry.category !== "年度总结";
}
function publicEntries(data) {
  if (!plainObject(data) || !Array.isArray(data.entries) || !Array.isArray(data.attachments)) throw new Error("匿名作品接口格式不正确");
  if (data.entries.some((entry) => !isPublicWork(entry))) throw new Error("匿名响应包含私人、草稿或已删除内容，已停止同步");
  const entries = data.entries.map((entry) => ({ id: copyText(entry.id, 120), title: copyText(entry.title, 500), body: copyText(entry.body), category: copyText(entry.category, 40), subcategory: copyText(entry.subcategory || "", 40), tags: (entry.tags || []).map((tag) => copyText(tag, 100)), createdAt: copyText(entry.createdAt, 60), updatedAt: copyText(entry.updatedAt, 60), space: "works", status: "published", visibility: "public" }));
  const ids = new Set(entries.map((entry) => entry.id));
  const attachments = data.attachments.filter((file) => ids.has(file.entryId)).map((file) => {
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(file.id)) throw new Error("公开附件标识不正确");
    return { id: file.id, entryId: copyText(file.entryId, 120), name: copyText(file.name, 500), mime: copyText(file.mime, 100), size: file.size };
  });
  return { entries, attachments };
}
function publicSettings(data, assets) {
  if (!plainObject(data) || data.isOwner !== false || !plainObject(data.settings) || !Array.isArray(data.settings.categories)) throw new Error("网站设置不是匿名公开响应，已停止同步");
  const s = data.settings;
  return { displayName: copyText(s.displayName, 24), tagline: bilingual(s.tagline), bioTitle: bilingual(s.bioTitle), bio: bilingual(s.bio), footer: bilingual(s.footer), categories: s.categories.filter((c) => c.key !== "年度总结").map((c) => ({ key: copyText(c.key, 40), name: bilingual(c.name), description: bilingual(c.description), coverUrl: assets.get(c.coverId)?.url || "", showOnHome: c.showOnHome === true, subcategories: (c.subcategories || []).map((child) => ({ key: copyText(child.key, 40), name: bilingual(child.name) })) })) };
}
var fileTypes = /* @__PURE__ */ new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
  ["application/pdf", "pdf"],
  ["text/plain", "txt"],
  ["audio/mpeg", "mp3"],
  ["audio/mp4", "m4a"],
  ["audio/wav", "wav"],
  ["video/mp4", "mp4"],
  ["video/webm", "webm"]
]);

// scripts/snapshot-policy.mjs
function shelfAssets(site, publication) {
  const items = site.settings.homepage ? shelfItems(site.settings.homepage) : [];
  const fields = [...items.map((i) => i.review || ""), ...(publication?.entries || []).map((e) => e.body)];
  const inline = fields.flatMap(photoIds).map((id) => {
    if (!staticId.test(id)) throw Error("Invalid static photo");
    return localPublishedAsset("/assets/published/" + id, true);
  });
  return [...items.flatMap((i) => i.cover ? [localPublishedAsset(i.cover, true)] : []), ...inline];
}
var object = (value) => value && typeof value === "object" && !Array.isArray(value);
function keys(value, allowed, label) {
  if (!object(value)) throw new Error(`${label}格式不正确`);
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw new Error(`${label}包含未获准公开的字段：${key}`);
}
function localPublishedAsset(value, imageOnly = false) {
  if (typeof value !== "string" || !/^\/assets\/published\/[a-f0-9]{24}\.(png|jpg|webp|gif|pdf|txt|mp3|m4a|wav|mp4|webm)$/.test(value)) throw new Error("公开资源路径不在白名单内");
  if (imageOnly && !/\.(png|jpg|webp|gif)$/.test(value)) throw new Error("头像和封面必须是图片");
  return value;
}
function sanitizeSnapshot(site, publication) {
  keys(site, ["schemaVersion", "generatedAt", "settings", "portraitUrl", "privateWorkspaceUrl"], "网站快照");
  keys(publication, ["schemaVersion", "entries", "attachments"], "作品快照");
  if (site.schemaVersion !== 1 || publication.schemaVersion !== 1) throw new Error("公开快照版本不正确");
  keys(site.settings, ["displayName", "tagline", "bioTitle", "bio", "footer", "categories", "homepage", "cv"], "公开网站设置");
  for (const field of ["tagline", "bioTitle", "bio", "footer"]) keys(site.settings[field], ["zh", "en"], "双语文字");
  if (!Array.isArray(site.settings.categories) || site.settings.categories.length !== 4) throw new Error("公开站需保留四个作品栏目");
  for (const c of site.settings.categories) {
    keys(c, ["key", "name", "description", "coverUrl", "showOnHome", "subcategories"], "公开分类");
    keys(c.name, ["zh", "en"], "分类名称");
    keys(c.description, ["zh", "en"], "分类说明");
    if (c.coverUrl) localPublishedAsset(c.coverUrl, true);
    if (!Array.isArray(c.subcategories)) throw new Error("二级分类格式不正确");
    for (const child of c.subcategories) {
      keys(child, ["key", "name"], "公开二级分类");
      keys(child.name, ["zh", "en"], "二级分类名称");
    }
  }
  if (!Array.isArray(publication.entries) || !Array.isArray(publication.attachments)) throw new Error("作品快照格式不正确");
  for (const e of publication.entries) keys(e, ["id", "title", "body", "category", "subcategory", "tags", "createdAt", "updatedAt", "space", "status", "visibility"], "公开作品");
  for (const a of publication.attachments) {
    keys(a, ["id", "entryId", "name", "mime", "size", "url"], "公开附件");
    localPublishedAsset(a.url);
    if (!fileTypes.has(a.mime)) throw new Error("公开附件类型未获准");
  }
  const clean2 = publicEntries(publication), assets = new Map(publication.attachments.map((a) => [a.id, a]));
  if (clean2.attachments.length !== publication.attachments.length) throw new Error("附件不属于公开作品");
  const config = publicSettings({ isOwner: false, settings: { ...site.settings, categories: site.settings.categories.map((c) => ({ ...c, coverId: "" })) } }, /* @__PURE__ */ new Map());
  if (site.settings.cv) config.cv = parseCV(site.settings.cv);
  if (site.settings.homepage) {
    const home = parseHomepage(site.settings.homepage, true);
    for (const i of shelfItems(home)) if (i.workId && !clean2.entries.some((e) => e.id === i.workId)) delete i.workId;
    if (home.featured) home.featured = home.featured.filter((id) => clean2.entries.some((e) => e.id === id));
    config.homepage = home;
  }
  const categoryKeys = new Set(config.categories.map((c) => c.key));
  if (categoryKeys.size !== 4 || [...categoryKeys].some((k) => !["学术", "灵光一刻", "感知与沉淀", "热爱"].includes(k))) throw new Error("主分类标识不正确");
  for (const e of clean2.entries) if (!categoryKeys.has(e.category)) throw new Error("公开作品的主分类不存在");
  config.categories.forEach((c, i) => {
    c.coverUrl = site.settings.categories[i].coverUrl || "";
  });
  const privateUrl = new URL(site.privateWorkspaceUrl);
  if (privateUrl.origin !== "https://between-lab-and-life.bushy-aspen-3881.chatgpt.site" || privateUrl.pathname !== "/signin-with-chatgpt" || privateUrl.username || privateUrl.password) throw new Error("私人工作台链接不正确");
  return {
    site: { schemaVersion: 1, generatedAt: copyText(site.generatedAt, 60), settings: config, portraitUrl: localPublishedAsset(site.portraitUrl, true), privateWorkspaceUrl: privateUrl.href },
    publication: { schemaVersion: 1, entries: clean2.entries, attachments: clean2.attachments.map((a) => ({ ...a, url: localPublishedAsset(assets.get(a.id).url) })) }
  };
}

// scripts/render-cloud.mjs
import fs2 from "node:fs/promises";
import { createHash as createHash2 } from "node:crypto";
import { tmpdir } from "node:os";
import path2 from "node:path";

// scripts/sync-public.mjs
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

// scripts/asset-policy.mjs
var mimeType = (value) => typeof value === "string" ? value.split(";")[0].trim().toLowerCase() : "";
var starts = (bytes, signature) => signature.every((value, index) => bytes[index] === value);
var ascii = (bytes, start, end) => bytes.subarray(start, end).toString("latin1");
var mpegFrame = (bytes, offset) => bytes.length >= offset + 4 && bytes[offset] === 255 && (bytes[offset + 1] & 224) === 224 && (bytes[offset + 1] & 24) !== 8 && (bytes[offset + 1] & 6) !== 0 && (bytes[offset + 2] & 240) !== 0 && (bytes[offset + 2] & 240) !== 240 && (bytes[offset + 2] & 12) !== 12;
function mp3(bytes) {
  if (mpegFrame(bytes, 0)) return true;
  if (bytes.length < 14 || ascii(bytes, 0, 3) !== "ID3" || bytes.subarray(6, 10).some((value) => value & 128)) return false;
  const offset = 10 + (bytes[6] << 21 | bytes[7] << 14 | bytes[8] << 7 | bytes[9]);
  return mpegFrame(bytes, offset) || (bytes[5] & 16) !== 0 && mpegFrame(bytes, offset + 10);
}
function mp4(bytes) {
  if (bytes.length < 16 || ascii(bytes, 4, 8) !== "ftyp") return false;
  const size = bytes.readUInt32BE(0);
  if (size < 16 || size > bytes.length || size > 4096) return false;
  const brands = [ascii(bytes, 8, 12)];
  for (let offset = 16; offset + 4 <= size; offset += 4) brands.push(ascii(bytes, offset, offset + 4));
  return brands.some((brand) => /^(?:isom|iso[2-9]|mp4[12]|avc1|dash|M4[ABPV] |3gp[0-9]|MSNV)$/.test(brand));
}
function plainText(bytes) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return false;
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) return false;
  if (/<\/?(?:html|head|body|script|svg|iframe|object|embed|link|meta|style)\b|<!doctype|<\?xml/i.test(text)) return false;
  const beginning = text.replace(/^\uFEFF/, "").replace(/^(?:\s|\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)+/, "");
  return !/^(?:(?:export|import|const|let|var|function|class|async)\b|(?:window|document|globalThis)\s*[.[]|(?:alert|eval|Function|fetch|setTimeout|setInterval)\s*\(|[(!]\s*(?:function|\([^)]*\)\s*=>))/.test(beginning);
}
function hasAssetSignature(bytes, mime) {
  const data = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  switch (mime) {
    case "image/png":
      return data.length >= 8 && starts(data, [137, 80, 78, 71, 13, 10, 26, 10]);
    case "image/jpeg":
      return data.length >= 3 && starts(data, [255, 216, 255]);
    case "image/gif":
      return data.length >= 10 && /^GIF8[79]a$/.test(ascii(data, 0, 6));
    case "image/webp":
      return data.length >= 16 && ascii(data, 0, 4) === "RIFF" && ascii(data, 8, 12) === "WEBP" && /^VP8[ LX]$/.test(ascii(data, 12, 16));
    case "application/pdf": {
      if (!/^%PDF-[12]\.\d/.test(ascii(data, 0, 8)) || !ascii(data, Math.max(0, data.length - 1024), data.length).includes("%%EOF")) return false;
      return !/\/\s*(?:JavaScript|JS|Launch|RichMedia|EmbeddedFile|OpenAction|AA)\b/i.test(data.toString("latin1"));
    }
    case "audio/mpeg":
      return mp3(data);
    case "audio/mp4":
    case "video/mp4":
      return mp4(data);
    case "audio/wav":
      return data.length >= 12 && ascii(data, 0, 4) === "RIFF" && ascii(data, 8, 12) === "WAVE";
    case "video/webm":
      return data.length >= 8 && starts(data, [26, 69, 223, 163]) && data.subarray(0, 4096).includes(Buffer.from("webm"));
    case "text/plain":
      return plainText(data);
    default:
      return false;
  }
}
function validatePublicAsset(bytes, { declaredMime, responseMime, imageOnly = false } = {}) {
  const declared = mimeType(declaredMime), response = mimeType(responseMime);
  const mime = declared || response;
  if (!fileTypes.has(mime) || imageOnly && !mime.startsWith("image/")) throw new Error("附件类型不在公开发布白名单");
  if (response !== mime && !(declared && response === "application/octet-stream")) throw new Error("附件响应格式与匿名元数据不一致");
  if (!bytes?.length || !hasAssetSignature(bytes, mime)) throw new Error("附件真实内容与安全格式不匹配");
  return { mime, extension: fileTypes.get(mime) };
}

// scripts/sync-public.mjs
var defaultRoot = fileURLToPath(new URL("../", import.meta.url));
var origin = "https://between-lab-and-life.bushy-aspen-3881.chatgpt.site";
var hash = (value) => createHash("sha256").update(value).digest("hex");
var SYNC_MARKER = ".migration-sync-in-progress";
async function exists(file, fileSystem = fs) {
  try {
    await fileSystem.lstat(file);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}
async function directory(file, fileSystem = fs) {
  await fileSystem.mkdir(file, { recursive: true });
  const stat = await fileSystem.lstat(file);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("同步目录必须是本地真实目录");
}
async function replaceSnapshot({ root, stage, fileSystem = fs }) {
  if (!await exists(path.join(root, SYNC_MARKER), fileSystem)) throw new Error("缺少同步事务标记，拒绝替换快照");
  await directory(path.join(root, "public"), fileSystem);
  await directory(path.join(root, "public/assets"), fileSystem);
  const changes = [
    { target: path.join(root, "public/assets/published"), next: path.join(stage, "published"), backup: path.join(stage, "previous-published") },
    { target: path.join(root, "public/content"), next: path.join(stage, "content"), backup: path.join(stage, "previous-content") }
  ];
  try {
    for (const change of changes) {
      if (await exists(change.target, fileSystem)) {
        const stat = await fileSystem.lstat(change.target);
        if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("现有快照不是本地真实目录");
        await fileSystem.rename(change.target, change.backup);
        change.backedUp = true;
      }
      await fileSystem.rename(change.next, change.target);
      change.installed = true;
    }
  } catch (error) {
    const recoveryErrors = [];
    for (const change of changes.slice().reverse()) {
      try {
        if (change.installed) await fileSystem.rm(change.target, { recursive: true, force: true });
        if (change.backedUp) await fileSystem.rename(change.backup, change.target);
      } catch (recoveryError) {
        recoveryErrors.push(recoveryError);
      }
    }
    if (recoveryErrors.length) {
      const failure = new AggregateError([error, ...recoveryErrors], "同步提交与回滚未完成；已保留事务标记和备份，请先恢复再构建");
      failure.recoveryRequired = true;
      throw failure;
    }
    throw error;
  }
}
async function syncPublicSite({ rootDir = defaultRoot, fetchImpl = globalThis.fetch, log = console.log, fileSystem = fs } = {}) {
  const marker = path.join(rootDir, SYNC_MARKER);
  let stage, lock, ownedLock = false, preserveRecovery = false;
  try {
    try {
      lock = await fileSystem.open(marker, "wx", 384);
      ownedLock = true;
    } catch (error) {
      if (error.code === "EEXIST") throw new Error("已有同步任务或未恢复事务；请先检查 .migration-sync-in-progress，未覆盖现有快照");
      throw error;
    }
    stage = await fileSystem.mkdtemp(path.join(rootDir, ".migration-sync-stage-"));
    await lock.writeFile(JSON.stringify({ schemaVersion: 1, pid: process.pid, startedAt: (/* @__PURE__ */ new Date()).toISOString(), stage: path.basename(stage) }) + "\n");
    await lock.sync();
    await lock.close();
    lock = null;
    await fileSystem.mkdir(path.join(stage, "published"));
    await fileSystem.mkdir(path.join(stage, "content"));
    async function response(endpoint) {
      const result = await fetchImpl(new URL(endpoint, origin), {
        redirect: "error",
        credentials: "omit",
        signal: AbortSignal.timeout(6e4),
        headers: { Accept: endpoint.startsWith("/api/inline/") || endpoint.startsWith("/api/shelf-cover/") || endpoint.startsWith("/api/files/") || endpoint === "/api/home-portrait" ? "*/*" : "application/json" }
      });
      if (!result.ok) throw new Error(`公开接口请求失败：${endpoint}（${result.status}）`);
      return result;
    }
    async function snapshot() {
      const results = await Promise.all(["/api/settings", "/api/entries"].map(async (endpoint) => (await response(endpoint)).json()));
      publicEntries(results[1]);
      publicSettings(results[0], /* @__PURE__ */ new Map());
      return results;
    }
    async function download(endpoint, declaredMime, imageOnly = false) {
      const result = await response(endpoint), limit = 25 * 1024 * 1024;
      if (!result.body) throw new Error("公开附件没有内容");
      const reader = result.body.getReader(), parts = [];
      let length = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > limit) {
          await reader.cancel();
          throw new Error("公开附件超过部署限制");
        }
        parts.push(value);
      }
      const bytes = Buffer.concat(parts);
      const { mime, extension } = validatePublicAsset(bytes, { declaredMime, responseMime: result.headers.get("content-type"), imageOnly });
      const name = `${hash(bytes).slice(0, 24)}.${extension}`;
      await fileSystem.writeFile(path.join(stage, "published", name), bytes);
      return { url: `/assets/published/${name}`, mime, size: bytes.length };
    }
    const [configuration, content] = await snapshot();
    const { entries, attachments } = publicEntries(content), assets = /* @__PURE__ */ new Map();
    for (const file of attachments) {
      if (!fileTypes.has(file.mime)) throw new Error(`作品包含尚未支持的公开附件格式：${file.mime}。请先处理附件后再发布。`);
      const endpoint = `/api/files/${encodeURIComponent(file.id)}${file.mime.startsWith("image/") ? "?inline=1" : ""}`;
      assets.set(file.id, { ...file, ...await download(endpoint, file.mime) });
    }
    const portrait = await download("/api/home-portrait", void 0, true);
    const home = configuration.homepage && parseHomepage(configuration.homepage);
    const images = /* @__PURE__ */ new Map();
    async function inline(value) {
      const { text, albums } = splitPhotos(value);
      for (const a of albums) for (const photo of a.photos) {
        const id = photo.id;
        if (!studioId.test(id)) throw Error("Invalid inline image identifier");
        if (!images.has(id)) {
          const asset = await download("/api/inline/" + id, void 0, true);
          images.set(id, asset.url.split("/").pop());
        }
        photo.id = images.get(id);
      }
      return joinPhotos(text, albums);
    }
    for (const e of entries) e.body = await inline(e.body);
    const covers = /* @__PURE__ */ new Map();
    if (home) for (const item of shelfItems(home)) {
      if (item.workId && !entries.some((e) => e.id === item.workId)) delete item.workId;
      if (item.review) item.review = await inline(item.review);
      if (!item.cover) continue;
      if (!covers.has(item.cover)) covers.set(item.cover, (await download("/api/shelf-cover/" + item.cover, void 0, true)).url);
      item.cover = covers.get(item.cover);
    }
    const check = await snapshot();
    if (hash(JSON.stringify(check)) !== hash(JSON.stringify([configuration, content]))) throw new Error("下载期间公开内容发生改变，未覆盖现有快照；请重新同步");
    const generatedAt = (/* @__PURE__ */ new Date()).toISOString();
    const site = { schemaVersion: 1, generatedAt, settings: publicSettings(configuration, assets), portraitUrl: portrait.url, privateWorkspaceUrl: origin + "/signin-with-chatgpt?return_to=/" };
    if (home) site.settings.homepage = home;
    if (configuration.cv) site.settings.cv = parseCV(configuration.cv);
    const exported = { schemaVersion: 1, entries, attachments: [...assets.values()] };
    await fileSystem.writeFile(path.join(stage, "content/site.json"), JSON.stringify(site, null, 2) + "\n");
    await fileSystem.writeFile(path.join(stage, "content/entries.json"), JSON.stringify(exported, null, 2) + "\n");
    try {
      await replaceSnapshot({ root: rootDir, stage, fileSystem });
    } catch (error) {
      preserveRecovery = !!error.recoveryRequired;
      throw error;
    }
    await fileSystem.rm(stage, { recursive: true, force: true });
    stage = null;
    await fileSystem.unlink(marker);
    ownedLock = false;
    log(JSON.stringify({ syncedAt: generatedAt, publicWorks: entries.length, publicAttachments: assets.size, portrait: portrait.url, privateMaterialExported: false }));
  } finally {
    await lock?.close();
    if (ownedLock && !preserveRecovery) {
      if (stage) await fileSystem.rm(stage, { recursive: true, force: true });
      await fileSystem.unlink(marker);
    }
  }
}

// scripts/render-cloud.mjs
var digest = (data) => createHash2("sha256").update(data).digest("hex");
var esc = (str) => str.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
var json = (obj) => JSON.stringify(obj).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e").replaceAll("&", "\\u0026");
async function renderCloud(root, fetchImpl = fetch) {
  const temp = await fs2.mkdtemp(path2.join(tmpdir(), "mirror-"));
  const output = path2.join(root, "_site");
  try {
    await syncPublicSite({ rootDir: temp, fetchImpl, log: () => {
    } });
    const read = async (file) => JSON.parse(await fs2.readFile(path2.join(temp, "public/content", file + ".json"), "utf8"));
    const { site, publication } = sanitizeSnapshot(await read("site"), await read("entries"));
    delete site.generatedAt;
    delete site.privateWorkspaceUrl;
    const s = site.settings;
    const version = createHash2("sha256");
    await fs2.mkdir(output);
    const put = async (name, bytes) => {
      await fs2.writeFile(path2.join(output, name), bytes, { flag: "wx" });
      version.update(name + "|" + digest(bytes) + "\n");
    };
    const files = ["favicon.svg", "teko.ttf", "OFL-Teko.txt", "brain-lux3d-standard.glb", "heart-lux3d-standard.glb", "star-lux3d-standard.glb", "infinite.js", "infinite.css", "start.js", "chunk-ACAOK46L.js", "PaperPortrait-5ALSPC2Z.js"];
    for (const name of files) {
      const file = path2.join(root, name);
      if (!(await fs2.lstat(file)).isFile()) throw Error("Missing public application file");
      await put(name, await fs2.readFile(file));
    }
    const refs = /* @__PURE__ */ new Set([site.portraitUrl, ...shelfAssets(site, publication), ...s.categories.map((c) => c.coverUrl).filter(Boolean), ...publication.attachments.map((a) => a.url)]);
    for (const ref of [...refs].sort()) {
      const file = path2.basename(ref), bytes = await fs2.readFile(path2.join(temp, "public/assets/published", file));
      if (!file.startsWith(digest(bytes).slice(0, 24) + ".")) throw Error("Bad asset hash");
      await put(file, bytes);
    }
    const template = await fs2.readFile(path2.join(root, "index.html"), "utf8");
    const before = template.slice(0, template.indexOf("<title>"));
    if (!before.startsWith("<!doctype html>") || !before.includes("Content-Security-Policy")) throw Error("Invalid shell");
    const head = before.replace('<html lang="zh-CN">', '<html lang="en">').replace(/<meta name="description" content="[^"]*">/, () => '<meta name="description" content="' + esc(s.tagline.en || s.tagline.zh) + '">');
    const links = s.categories.map((c) => '<a href="?collection=' + encodeURIComponent(c.key) + '">' + esc(c.name.en) + " · " + esc(c.name.zh) + "</a>").join("");
    const h = version.copy().digest("hex").slice(0, 12);
    const html = head + "<title>" + esc(s.displayName) + '</title><link rel="icon" href="./favicon.svg"><link rel="stylesheet" href="./infinite.css?v=' + h + '"></head><body><div id="root"><main class="boot-home"><h1>' + esc(s.displayName) + "</h1><p>" + esc(s.tagline.en) + "<br>" + esc(s.tagline.zh) + '</p><img src="./' + path2.basename(site.portraitUrl) + '" alt=""><nav>' + links + '</nav><small id="boot-status" role="status">Opening my space… / 正在打开我的空间</small><a href="?view=lite">Lightweight home / 轻量首页</a></main></div><script type="application/json" id="site-data">' + json(site) + '</script><script type="application/json" id="entries-data">' + json(publication) + '</script><script type="module" src="./infinite.js?v=' + h + '"></script></body></html>';
    await put("index.html", html);
    const stamp = version.digest("hex");
    await fs2.writeFile(path2.join(output, "version.txt"), stamp);
    return stamp;
  } finally {
    await fs2.rm(temp, { recursive: true, force: true });
  }
}

// scripts/cloud-run.mjs
import { appendFile } from "node:fs/promises";
var phase = "anonymous sync";
try {
  const stamp = await renderCloud(process.cwd(), async (url, options) => {
    const res = await fetch(url, options);
    if (!res.ok) console.error("Anonymous public request HTTP " + res.status);
    return res;
  });
  let previous = "";
  if (process.env.GITHUB_EVENT_NAME === "schedule") {
    try {
      const check = await fetch("https://chenzoey202-cmyk.github.io/version.txt?run=" + Date.now(), { credentials: "omit", redirect: "error", signal: AbortSignal.timeout(15e3) });
      if (check.ok) previous = (await check.text()).trim();
    } catch {
    }
  }
  phase = "output";
  const changed = previous !== stamp;
  console.log("Public-only snapshot verified. " + (changed ? "Publish ready." : "Already current."));
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, "changed=" + changed + "\n");
} catch (e) {
  console.error("Stopped at " + phase + "; previous deployment retained. " + (e.cause?.code || e.name));
  process.exitCode = 1;
}

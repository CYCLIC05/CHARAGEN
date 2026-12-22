"use strict";
const $ = (id) => document.getElementById(id);
let current = null;       // selected workspace id
let detail = null;        // workspace detail payload
const CHECKS = ["face_features","proportions","outfit","palette","line_shading","medium"];
const CHECK_LABELS = {face_features:"Face features (mustache/hair/glasses)",
  proportions:"Proportions", outfit:"Outfit", palette:"Palette",
  line_shading:"Line / shading", medium:"Medium (no conversion)"};

function log(lines) {
  $("log").textContent = Array.isArray(lines) ? lines.join("\n") : String(lines);
  $("log").scrollTop = $("log").scrollHeight;
}
async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
  return data;
}
function fileUrl(rel) {
  return "/api/workspaces/" + encodeURIComponent(current) +
         "/file?path=" + encodeURIComponent(rel);
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g,
    (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

async function pollJob(jobId) {
  for (;;) {
    const job = await api("/api/jobs/" + jobId);
    log(job.log);
    if (job.status === "done") return job.result;
    if (job.status === "error") throw new Error(job.error || "job failed");
    await new Promise((r) => setTimeout(r, 700));
  }
}

async function refreshWorkspaces(selectId) {
  const {workspaces} = await api("/api/workspaces");
  $("workspaces").innerHTML = workspaces.length ? "" :
    '<p class="hint">No workspaces yet.</p>';
  for (const ws of workspaces) {
    const btn = document.createElement("button");
    btn.className = "ws" + (ws.video_id === current ? " active" : "");
    const v = ws.verification;
    btn.innerHTML = "<b>" + esc(ws.title || ws.video_id) + "</b><small>" +
      esc(ws.video_id) + " · " + ws.keyframes + " keyframes · " +
      ws.clusters + " locations" +
      (v ? " · ✓" + v.pass + " ✗" + (v.fail + (v.not_exact || 0)) +
           " …" + v.pending : "") + "</small>";
    btn.onclick = () => selectWorkspace(ws.video_id);
    $("workspaces").appendChild(btn);
  }
  if (selectId) await selectWorkspace(selectId);
}

async function selectWorkspace(videoId) {
  current = videoId;
  detail = await api("/api/workspaces/" + encodeURIComponent(videoId));
  $("empty").hidden = true;
  $("detail").hidden = false;
  const ingest = detail.ingest || {};
  $("detail-title").textContent = ingest.title || videoId;
  $("report-link").href = fileUrl("report.html");
  $("zip-link").href = "/api/workspaces/" + encodeURIComponent(videoId) + "/zip";
  renderPalette(ingest.dominant_hex_palette || []);
  renderClusters(ingest);
  renderSheets();
  renderPanels();
  $("spec").value = detail.spec ? JSON.stringify(detail.spec, null, 2) : "";
  $("spec-msg").textContent = detail.spec ? "" : "No spec yet.";
  renderPrompts();
  $("agent-task").textContent = detail.agent_task || "(none yet)";
  renderVerify();
  await refreshWorkspaces();
}

function renderPalette(palette) {
  $("palette").innerHTML = palette.map((hex) =>
    '<span class="sw" style="background:' + esc(hex) + '"></span><code>' +
    esc(hex) + "</code> ").join("");
}

function imgCard(rel, caption) {
  return '<div class="card"><img src="' + fileUrl(rel) + '" alt="' +
    esc(caption) + '"><div class="cap">' + esc(caption) + "</div></div>";
}

function renderClusters(ingest) {
  const clusters = ingest.clusters || [];
  if (!clusters.length) {
    $("clusters").innerHTML = '<div class="grid">' +
      detail.keyframes.map((k) => imgCard(k, k)).join("") + "</div>";
    return;
  }
  $("clusters").innerHTML = clusters.map((cluster) =>
    "<h3>" + esc(cluster.label) + " (" + cluster.keyframes.length +
    " keyframes)</h3><div class=\"grid\">" +
    cluster.keyframes.map((k) => {
      const rel = "01_raw_frames/" + k.split("/").pop();
      return imgCard(rel, rel);
    }).join("") + "</div>").join("");
}

function renderSheets() {
  $("sheets").innerHTML = detail.sheets.length ?
    detail.sheets.map((s) => imgCard(s, s)).join("") :
    '<p class="hint">No stitched sheets yet — upload panels below, ' +
    "then Stitch / refresh.</p>";
}

function sourceFor(sheet, panel) {
  const names = (panel.source_keyframes && panel.source_keyframes.length) ?
    panel.source_keyframes : (sheet.source_keyframes || []);
  if (names.length) return "01_raw_frames/" + names[0].split("/").pop();
  return detail.keyframes[0] || null;
}

function renderPanels() {
  const manifest = detail.manifest;
  if (!manifest) {
    $("panels").innerHTML = '<p class="hint">No sheet manifest yet — ' +
      "save a valid spec first.</p>";
    return;
  }
  const logByKey = {};
  for (const entry of (detail.verification?.panels || [])) {
    logByKey[entry.sheet_id + "/" + entry.panel_id] = entry;
  }
  $("panels").innerHTML = "";
  for (const sheet of manifest.sheets) {
    const head = document.createElement("h3");
    head.textContent = sheet.title;
    $("panels").appendChild(head);
    for (const panel of sheet.panels) {
      const entry = logByKey[sheet.sheet_id + "/" + panel.panel_id] || {};
      const status = entry.status || "pending";
      const source = sourceFor(sheet, panel);
      const row = document.createElement("div");
      row.className = "panel-row";
      row.innerHTML =
        "<b>" + esc(panel.label) + "</b> <span class=\"" + esc(status) +
        "\">" + esc(status.replace("_", " ").toUpperCase()) + "</span>" +
        (entry.score_average != null ?
          " · avg score " + entry.score_average + "/5" : "") +
        '<div class="compare">' +
        "<div>" + (source ? '<img src="' + fileUrl(source) + '">' : "") +
        '<div class="cap">SOURCE ' + esc(source || "") + "</div></div>" +
        "<div>" + '<img src="' + fileUrl(panel.expected_image) +
        '" onerror="this.style.opacity=.25">' +
        '<div class="cap">GENERATED ' + esc(panel.expected_image) +
        "</div></div></div>" +
        '<div class="row"><label class="upload" style="flex:1">Upload panel' +
        '<input type="file" accept="image/*" data-upload></label></div>' +
        '<div class="scores">' + CHECKS.map((check) =>
          "<label>" + esc(CHECK_LABELS[check]) +
          ' <select data-score="' + check + '">' +
          [5,4,3,2,1,0].map((n) => '<option value="' + n + '"' +
            ((entry.scores?.[check] ?? 5) === n ? " selected" : "") +
            ">" + n + "</option>").join("") +
          "</select></label>").join("") + "</div>" +
        '<label>Correction note (name the exact drift on fail)' +
        '<input type="text" data-correction value="' +
        esc(entry.correction_note || "") +
        '" placeholder="e.g. mustache missing, cap badge simplified"></label>' +
        '<div class="row"><button data-pass class="primary">Pass (all ≥ 4)</button>' +
        "<button data-fail>Fail — regenerate this panel</button></div>";
      row.querySelector("[data-upload]").onchange = async (ev) => {
        const file = ev.target.files[0];
        if (!file) return;
        try {
          log("Uploading panel " + panel.panel_id + " …");
          await api("/api/workspaces/" + encodeURIComponent(current) +
            "/panels/" + encodeURIComponent(sheet.sheet_id) + "/" +
            encodeURIComponent(panel.panel_id) + "?name=" +
            encodeURIComponent(file.name),
            {method: "POST", body: file});
          await selectWorkspace(current);
          log("Panel saved and sheets re-stitched. Compare it with the " +
              "source, then score it.");
        } catch (err) { log("ERROR: " + err.message); }
      };
      const record = async (statusWanted) => {
        const scores = {};
        row.querySelectorAll("[data-score]").forEach((sel) => {
          scores[sel.dataset.score] = Number(sel.value);
        });
        try {
          const result = await api(
            "/api/workspaces/" + encodeURIComponent(current) + "/verify",
            {method: "POST", headers: {"Content-Type": "application/json"},
             body: JSON.stringify({sheet: sheet.sheet_id,
               panel: panel.panel_id, status: statusWanted, scores,
               correction: row.querySelector("[data-correction]").value})});
          log("Verification: " + JSON.stringify(result.summary));
          await selectWorkspace(current);
        } catch (err) { log("ERROR: " + err.message); }
      };
      row.querySelector("[data-pass]").onclick = () => record("pass");
      row.querySelector("[data-fail]").onclick = () => record("fail");
      $("panels").appendChild(row);
    }
  }
}

function renderPrompts() {
  const names = Object.keys(detail.prompts || {});
  $("prompt-select").innerHTML = names.map((n) =>
    '<option value="' + esc(n) + '">' + esc(n) + "</option>").join("");
  const show = () => {
    $("prompt-text").value = detail.prompts[$("prompt-select").value] || "";
  };
  $("prompt-select").onchange = show;
  show();
}

function renderVerify() {
  const logData = detail.verification;
  if (!logData) {
    $("verify-summary").textContent = "No verification log yet.";
    $("verify-list").textContent = "";
    return;
  }
  const s = logData.summary || {};
  $("verify-summary").textContent =
    s.pass + " pass · " + s.fail + " fail · " + (s.not_exact || 0) +
    " NOT EXACT · " + s.pending + " pending of " + s.total + " panels";
  $("verify-list").innerHTML = (logData.panels || []).map((entry) =>
    '<div><span class="' + esc(entry.status) + '">' +
    esc(entry.status.toUpperCase()) + "</span> " +
    esc(entry.sheet_id + "/" + entry.panel_id) +
    (entry.score_average != null ? " · avg " + entry.score_average : "") +
    (entry.correction_note ? " — " + esc(entry.correction_note) : "") +
    "</div>").join("");
}

$("run-btn").onclick = async () => {
  const input = $("yt-input").value.trim();
  if (!input) return log("Paste a YouTube URL, @handle, or channel name first.");
  try {
    log("Resolving " + input + " …");
    const {job_id} = await api("/api/run", {method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({input, count: Number($("yt-count").value || 1),
                            tab: $("yt-tab").value})});
    const result = await pollJob(job_id);
    await refreshWorkspaces(result.video_id);
    log("Ingested. Next: the agent fills the spec from the keyframes " +
        "(agent_task.md), or edit it on the right. Then generate panels, " +
        "upload them, and score each against the source.");
  } catch (err) { log("ERROR: " + err.message); }
};

$("list-btn").onclick = async () => {
  const input = $("yt-input").value.trim();
  if (!input) return log("Paste a YouTube URL, @handle, or channel name first.");
  try {
    log("Resolving (metadata only, no download) …");
    const resolved = await api("/api/youtube/resolve", {method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({input, count: Number($("yt-count").value || 1),
                            tab: $("yt-tab").value})});
    const lines = [];
    if (resolved.channel?.channel) {
      lines.push("Channel: " + resolved.channel.channel + " " +
                 (resolved.channel.channel_url || ""));
    }
    for (const cand of (resolved.channel?.candidates || []).slice(0, 5)) {
      lines.push("  candidate: " + cand.channel + " " + (cand.handle || ""));
    }
    for (const video of resolved.videos) {
      lines.push("- " + (video.title || video.video_id) + "  " + video.url);
    }
    log(lines.join("\n") || "No videos found.");
  } catch (err) { log("ERROR: " + err.message); }
};

$("file-input").onchange = async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  try {
    log("Uploading " + file.name + " …");
    const {job_id} = await api("/api/upload?name=" +
      encodeURIComponent(file.name), {method: "POST", body: file});
    const result = await pollJob(job_id);
    await refreshWorkspaces(result.video_id);
  } catch (err) { log("ERROR: " + err.message); }
};

$("save-spec").onclick = async () => {
  if (!current) return;
  try {
    const spec = JSON.parse($("spec").value);
    const result = await api("/api/workspaces/" +
      encodeURIComponent(current) + "/spec",
      {method: "POST", headers: {"Content-Type": "application/json"},
       body: JSON.stringify({spec})});
    $("spec-msg").textContent = "Valid. Sheets: " + result.sheets.join(", ") +
      (result.hybrid ? " (hybrid — preserve the contrast)" : "");
    await selectWorkspace(current);
  } catch (err) {
    $("spec-msg").textContent = "ERROR: " + err.message;
  }
};

$("generate-btn").onclick = async () => {
  if (!current) return;
  try {
    await api("/api/workspaces/" + encodeURIComponent(current) + "/generate",
              {method: "POST"});
    await selectWorkspace(current);
    log("Sheets re-stitched from uploaded panels; report rebuilt.");
  } catch (err) { log("ERROR: " + err.message); }
};

$("copy-prompt").onclick = async () => {
  await navigator.clipboard.writeText($("prompt-text").value);
  log("Prompt copied. Paste it with the source keyframe into your image " +
      "tool / Antigravity agent.");
};

refreshWorkspaces().catch((err) => log("ERROR: " + err.message));
